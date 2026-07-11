import type { NfIssueStatus } from "@exeq/shared";
import { isTerminalNfIssueStatus } from "@exeq/shared";
import type { Sql } from "../../db/client.js";
import { fetchAndStoreNfArtifacts } from "../issuance/fetch-nf-artifacts.use-case.js";
import { listNfArtifacts } from "../issuance/nf-artifact.service.js";
import { deliverPendingNotificationsForIssue } from "./channel-notification-delivery.service.js";
import { getNfIssueEmissionDetails } from "./channel-emission-details.service.js";
import { maybeEnqueueChannelNotification } from "./confirm-channel-session.use-case.js";

/** Pós-transição terminal: notificação canal + entrega Evolution (fase 2 autossuficiente). */
export async function onNfIssueTerminalForChannel(
  db: Sql,
  tenantId: string,
  issueId: string,
  toStatus: NfIssueStatus,
): Promise<void> {
  if (!isTerminalNfIssueStatus(toStatus)) return;

  if (toStatus === "authorized") {
    try {
      await fetchAndStoreNfArtifacts(db, tenantId, issueId);
    } catch (err) {
      console.warn(
        `[channel-post-terminal] artifact fetch issue=${issueId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  const notificationId = await maybeEnqueueChannelNotification(db, tenantId, issueId, toStatus);
  if (!notificationId) return;

  if (toStatus === "authorized") {
    const details = await getNfIssueEmissionDetails(db, tenantId, issueId);
    const artifacts = await listNfArtifacts(db, tenantId, issueId);
    const { buildChannelStatusMessage } = await import("@exeq/shared");
    const [issue] = await db<
      { focus_ref: string | null; nfse_provider_kind: string | null }[]
    >`
      SELECT focus_ref, nfse_provider_kind::text AS nfse_provider_kind
      FROM exeq_core.nf_issue
      WHERE tenant_id = ${tenantId}::uuid AND id = ${issueId}::uuid
    `;
    if (issue) {
      const messageBody = buildChannelStatusMessage("nf.authorized", {
        issue_id: issueId,
        focus_ref: issue.focus_ref,
        nfse_provider_kind: issue.nfse_provider_kind,
        numero_nfse: details.numero_nfse,
        chave_acesso: details.chave_acesso,
        has_pdf: artifacts.some((a) => a.kind === "pdf") || details.has_pdf,
        has_xml: artifacts.some((a) => a.kind === "xml") || details.has_xml,
      });
      await db`
        UPDATE exeq_core.channel_notification
        SET message_body = ${messageBody}
        WHERE tenant_id = ${tenantId}::uuid AND id = ${notificationId}::uuid
      `;
    }
  }

  await deliverPendingNotificationsForIssue(db, tenantId, issueId);
}
