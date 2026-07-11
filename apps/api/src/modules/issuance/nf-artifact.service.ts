import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Sql } from "../../db/client.js";
import { env } from "../../config/env.js";
import { sha256HexBuffer } from "../../lib/hash.js";
import { NotFoundError } from "../master-data/master-data.service.js";

export type NfArtifactKind = "xml" | "pdf";

export type NfArtifactRow = {
  id: string;
  kind: NfArtifactKind;
  storage_path: string;
  checksum_sha256: string;
  created_at: string;
};

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");

function artifactStorageRoot(): string {
  return path.isAbsolute(env.NF_ARTIFACT_STORAGE_DIR)
    ? env.NF_ARTIFACT_STORAGE_DIR
    : path.join(rootDir, env.NF_ARTIFACT_STORAGE_DIR);
}

function artifactRelativePath(tenantId: string, issueId: string, kind: NfArtifactKind): string {
  const ext = kind === "pdf" ? "pdf" : "xml";
  return path.posix.join(tenantId, issueId, `${kind}.${ext}`);
}

function artifactAbsolutePath(relativePath: string): string {
  return path.join(artifactStorageRoot(), relativePath);
}

export async function listNfArtifacts(
  db: Sql,
  tenantId: string,
  issueId: string,
): Promise<NfArtifactRow[]> {
  return db<NfArtifactRow[]>`
    SELECT id, kind, storage_path, checksum_sha256, created_at::text AS created_at
    FROM exeq_core.nf_artifact
    WHERE tenant_id = ${tenantId}::uuid AND nf_issue_id = ${issueId}::uuid
    ORDER BY kind ASC
  `;
}

export async function upsertNfArtifact(
  db: Sql,
  tenantId: string,
  issueId: string,
  kind: NfArtifactKind,
  content: Buffer,
): Promise<NfArtifactRow> {
  const relativePath = artifactRelativePath(tenantId, issueId, kind);
  const absolutePath = artifactAbsolutePath(relativePath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, content);

  const checksum = sha256HexBuffer(content);
  const [row] = await db<NfArtifactRow[]>`
    INSERT INTO exeq_core.nf_artifact (
      tenant_id, nf_issue_id, kind, storage_path, checksum_sha256
    ) VALUES (
      ${tenantId}::uuid, ${issueId}::uuid, ${kind}, ${relativePath}, ${checksum}
    )
    ON CONFLICT (nf_issue_id, kind) DO UPDATE SET
      storage_path = EXCLUDED.storage_path,
      checksum_sha256 = EXCLUDED.checksum_sha256
    RETURNING id, kind, storage_path, checksum_sha256, created_at::text AS created_at
  `;
  return row!;
}

export async function readNfArtifactContent(
  db: Sql,
  tenantId: string,
  issueId: string,
  kind: NfArtifactKind,
): Promise<{ content: Buffer; artifact: NfArtifactRow }> {
  const [artifact] = await db<NfArtifactRow[]>`
    SELECT id, kind, storage_path, checksum_sha256, created_at::text AS created_at
    FROM exeq_core.nf_artifact
    WHERE tenant_id = ${tenantId}::uuid
      AND nf_issue_id = ${issueId}::uuid
      AND kind = ${kind}
  `;
  if (!artifact) throw new NotFoundError("NF_ARTIFACT");

  const absolutePath = artifactAbsolutePath(artifact.storage_path);
  const content = await readFile(absolutePath);
  return { content, artifact };
}
