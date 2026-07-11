import type { NfseProviderKind } from "@exeq/shared";
import { canAccessNfArtifacts, type NfIssueStatus } from "@exeq/shared";
import type { Sql } from "../../db/client.js";
import { getFocusClient } from "../integration/focus/focus-client.js";
import { resolveNfseCredentials } from "../integration/nfse/nfse-credentials.service.js";
import { resolveNfseProviderKind } from "../integration/nfse/nfse-provider.resolver.js";
import { appendAuditLog } from "./nf-issue.service.js";
import { isValidNfArtifactContent } from "./nf-artifact-content.js";
import {
  listNfArtifacts,
  readNfArtifactContent,
  upsertNfArtifact,
  type NfArtifactKind,
} from "./nf-artifact.service.js";

export class NfArtifactFetchNotAllowedError extends Error {
  constructor() {
    super("NF_ARTIFACT_FETCH_NOT_ALLOWED");
    this.name = "NfArtifactFetchNotAllowedError";
  }
}

const ARTIFACT_KINDS: NfArtifactKind[] = ["pdf", "xml"];

export async function fetchAndStoreNfArtifacts(
  db: Sql,
  tenantId: string,
  issueId: string,
): Promise<{ stored: NfArtifactKind[]; skipped: NfArtifactKind[] }> {
  const [issue] = await db<
    {
      status: string;
      focus_ref: string | null;
      nfse_provider_kind: string | null;
      ibge_code: string;
    }[]
  >`
    SELECT status, focus_ref, nfse_provider_kind::text AS nfse_provider_kind, ibge_code
    FROM exeq_core.nf_issue
    WHERE tenant_id = ${tenantId}::uuid AND id = ${issueId}::uuid
  `;
  if (!issue) throw new NfArtifactFetchNotAllowedError();
  if (!canAccessNfArtifacts(issue.status as NfIssueStatus, issue.focus_ref)) {
    throw new NfArtifactFetchNotAllowedError();
  }

  const existing = await listNfArtifacts(db, tenantId, issueId);
  const missing: NfArtifactKind[] = [];
  const skipped: NfArtifactKind[] = [];

  for (const kind of ARTIFACT_KINDS) {
    const row = existing.find((a) => a.kind === kind);
    if (!row) {
      missing.push(kind);
      continue;
    }
    try {
      const { content } = await readNfArtifactContent(db, tenantId, issueId, kind);
      if (isValidNfArtifactContent(kind, content)) {
        skipped.push(kind);
      } else {
        missing.push(kind);
      }
    } catch {
      missing.push(kind);
    }
  }

  if (missing.length === 0) {
    return { stored: [], skipped };
  }

  const providerKind: NfseProviderKind =
    (issue.nfse_provider_kind as NfseProviderKind) ??
    (await resolveNfseProviderKind(db, issue.ibge_code));

  if (providerKind !== "focus_nacional") {
    throw new NfArtifactFetchNotAllowedError();
  }

  const credentials = await resolveNfseCredentials(db, tenantId, providerKind, issue.ibge_code);
  if (credentials.kind !== "focus_nacional" || !credentials.token) {
    throw new Error("FOCUS_TOKEN_MISSING");
  }

  const focus = getFocusClient();
  const stored: NfArtifactKind[] = [];

  for (const kind of missing) {
    try {
      const focusRef = issue.focus_ref!;
      const content = await focus.downloadNfsenArtifact(
        credentials.token,
        focusRef,
        kind,
      );
      if (!isValidNfArtifactContent(kind, content)) {
        await appendAuditLog(db, tenantId, "nf_issue", issueId, "nfse_artifact_fetch_failed", null, {
          kind,
          error: "invalid_content",
        });
        continue;
      }
      await upsertNfArtifact(db, tenantId, issueId, kind, content);
      stored.push(kind);
    } catch (err) {
      await appendAuditLog(db, tenantId, "nf_issue", issueId, "nfse_artifact_fetch_failed", null, {
        kind,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (stored.length > 0) {
    await appendAuditLog(db, tenantId, "nf_issue", issueId, "nfse_artifacts_stored", null, {
      stored,
      focus_ref: issue.focus_ref,
    });
  }

  return { stored, skipped };
}
