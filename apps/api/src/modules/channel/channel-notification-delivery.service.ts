import type { Sql } from "../../db/client.js";
import { isChannelPhoneAllowed } from "./channel-phone-guard.js";
import { ackChannelNotification } from "./channel.service.js";
import { recordChannelMessage } from "./channel-contact.service.js";
import {
  sendChannelEvolutionDocument,
  sendChannelEvolutionText,
} from "./channel-evolution-outbound.service.js";
import { readNfArtifactContent, type NfArtifactKind } from "../issuance/nf-artifact.service.js";

export type ChannelNotificationDeliveryResult =
  | { delivered: true }
  | { delivered: false; reason: string };

async function sendAuthorizedArtifacts(
  db: Sql,
  tenantId: string,
  issueId: string,
  phoneE164: string,
): Promise<void> {
  const kinds: NfArtifactKind[] = ["pdf", "xml"];
  for (const kind of kinds) {
    try {
      const { content } = await readNfArtifactContent(db, tenantId, issueId, kind);
      const sent = await sendChannelEvolutionDocument({
        phone_e164: phoneE164,
        fileName:
          kind === "pdf" ? `nfse-${issueId.slice(0, 8)}.pdf` : `nfse-${issueId.slice(0, 8)}.xml`,
        mimetype: kind === "pdf" ? "application/pdf" : "application/xml",
        content,
        caption: kind === "pdf" ? "DANFSe (PDF)" : "XML da NFS-e",
      });
      if (!sent.ok) {
        console.warn(
          `[channel-notify] Evolution ${kind} failed issue=${issueId} reason=${sent.reason}`,
        );
      }
    } catch {
      /* artefato ausente — mensagem texto já informa */
    }
  }
}

/** Envia notificação pendente via Evolution (não depende do poll n8n). */
export async function deliverPendingChannelNotification(
  db: Sql,
  tenantId: string,
  notificationId: string,
): Promise<ChannelNotificationDeliveryResult> {
  const [row] = await db<
    {
      id: string;
      session_id: string | null;
      phone_e164: string;
      message_body: string;
      status: string;
      event_type: string;
      nf_issue_id: string;
    }[]
  >`
    SELECT id, session_id, phone_e164, message_body, status::text AS status,
           event_type::text AS event_type, nf_issue_id
    FROM exeq_core.channel_notification
    WHERE tenant_id = ${tenantId}::uuid AND id = ${notificationId}::uuid
  `;

  if (!row) return { delivered: false, reason: "notification_not_found" };
  if (row.status !== "pending") return { delivered: false, reason: "not_pending" };
  if (!isChannelPhoneAllowed(row.phone_e164)) {
    return { delivered: false, reason: "phone_not_allowed" };
  }

  const sent = await sendChannelEvolutionText({
    phone_e164: row.phone_e164,
    text: row.message_body,
  });

  if (!sent.ok) {
    console.warn(
      `[channel-notify] Evolution delivery failed notification=${notificationId} reason=${sent.reason}`,
    );
    return { delivered: false, reason: sent.reason };
  }

  if (row.event_type === "nf.authorized") {
    await sendAuthorizedArtifacts(db, tenantId, row.nf_issue_id, row.phone_e164);
  }

  await ackChannelNotification(db, tenantId, notificationId);
  await recordChannelMessage(db, tenantId, {
    session_id: row.session_id ?? undefined,
    direction: "outbound",
    message_body: row.message_body.slice(0, 4000),
  });

  return { delivered: true };
}

/** Entrega notificações pendentes de uma emissão (worker assíncrono / fallback). */
export async function deliverPendingNotificationsForIssue(
  db: Sql,
  tenantId: string,
  issueId: string,
): Promise<void> {
  const rows = await db<{ id: string }[]>`
    SELECT id FROM exeq_core.channel_notification
    WHERE tenant_id = ${tenantId}::uuid
      AND nf_issue_id = ${issueId}::uuid
      AND status = 'pending'::exeq_core.channel_notification_status
    ORDER BY created_at ASC
  `;
  for (const row of rows) {
    await deliverPendingChannelNotification(db, tenantId, row.id);
  }
}
