import {
  buildChannelStatusMessage,
  draftToEmitRequest,
  isTerminalNfIssueStatus,
  resolveChannelEmitSyncPollOptions,
  type ChannelNotificationEvent,
  type NfIssueStatus,
} from "@exeq/shared";
import type { Sql } from "../../db/client.js";
import { env } from "../../config/env.js";
import { isChannelPhoneAllowed } from "./channel-phone-guard.js";
import { emitNfse } from "../issuance/emit-nf.use-case.js";
import { DuplicateIdempotencyError } from "../issuance/nf-issue.service.js";
import {
  createChannelNotification,
  findChannelSessionByIdempotency,
  getChannelSession,
  markChannelSessionEmitted,
  ChannelSessionNotReadyError,
} from "./channel.service.js";

const channelEmitSyncPoll = resolveChannelEmitSyncPollOptions({
  nodeEnv: env.NODE_ENV,
  focusMock: env.FOCUS_MOCK,
  focusBaseUrl: env.FOCUS_BASE_URL,
  exeqFocusProfile: process.env.EXEQ_FOCUS_PROFILE,
});

export async function confirmChannelSession(
  db: Sql,
  tenantId: string,
  sessionId: string,
  correlationId: string,
) {
  const session = await getChannelSession(db, tenantId, sessionId);

  if (session.status === "emitted" && session.nf_issue_id) {
    const [issue] = await db<{ id: string; status: string }[]>`
      SELECT id, status FROM exeq_core.nf_issue
      WHERE tenant_id = ${tenantId}::uuid AND id = ${session.nf_issue_id}::uuid
    `;
    return {
      session_id: sessionId,
      issue_id: issue!.id,
      status: issue!.status,
      duplicate: true,
    };
  }

  if (session.status !== "ready_to_confirm") {
    throw new ChannelSessionNotReadyError(session.missing_fields);
  }

  const fresh = await getChannelSession(db, tenantId, sessionId);
  const emitRequest = draftToEmitRequest(fresh.draft_payload, fresh.idempotency_key);

  console.info(
    `[channel-confirm] emit snapshot session=${sessionId} amount_cents=${emitRequest.amount_cents} tomador=${emitRequest.tomador?.document} ibge=${emitRequest.ibge_code}`,
  );

  let issue;
  try {
    issue = await emitNfse(db, tenantId, emitRequest, correlationId, {
      forceSync: true,
      syncMaxPolls: channelEmitSyncPoll.maxPolls,
      syncPollDelayMs: channelEmitSyncPoll.delayMs,
    });
  } catch (err) {
    if (err instanceof DuplicateIdempotencyError) {
      await markChannelSessionEmitted(db, tenantId, sessionId, err.issueId);
      const [existing] = await db<{ status: string }[]>`
        SELECT status FROM exeq_core.nf_issue
        WHERE tenant_id = ${tenantId}::uuid AND id = ${err.issueId}::uuid
      `;
      return {
        session_id: sessionId,
        issue_id: err.issueId,
        status: existing!.status,
        duplicate: true,
      };
    }
    throw err;
  }

  await markChannelSessionEmitted(db, tenantId, sessionId, issue.id);

  return {
    session_id: sessionId,
    issue_id: issue.id,
    status: issue.status,
    focus_ref: issue.focus_ref ?? null,
    nfse_provider_kind: issue.nfse_provider_kind ?? null,
    duplicate: false,
  };
}

export async function maybeEnqueueChannelNotification(
  db: Sql,
  tenantId: string,
  issueId: string,
  toStatus: NfIssueStatus,
): Promise<string | undefined> {
  if (!isTerminalNfIssueStatus(toStatus)) return undefined;

  const eventMap: Partial<Record<NfIssueStatus, ChannelNotificationEvent>> = {
    authorized: "nf.authorized",
    rejected: "nf.rejected",
    cancelled: "nf.cancelled",
    failed: "nf.failed",
  };
  const eventType = eventMap[toStatus];
  if (!eventType) return undefined;

  const [issue] = await db<{
    idempotency_key: string;
    focus_ref: string | null;
    nfse_provider_kind: string | null;
  }[]>`
    SELECT idempotency_key, focus_ref, nfse_provider_kind::text AS nfse_provider_kind
    FROM exeq_core.nf_issue
    WHERE tenant_id = ${tenantId}::uuid AND id = ${issueId}::uuid
  `;
  if (!issue) return undefined;

  const session = await findChannelSessionByIdempotency(db, tenantId, issue.idempotency_key);
  if (!session) return undefined;
  if (!isChannelPhoneAllowed(session.phone_e164)) return undefined;

  const [existing] = await db<{ id: string }[]>`
    SELECT id FROM exeq_core.channel_notification
    WHERE tenant_id = ${tenantId}::uuid
      AND nf_issue_id = ${issueId}::uuid
      AND event_type = ${eventType}
    LIMIT 1
  `;
  if (existing) return undefined;

  const messageBody = buildChannelStatusMessage(eventType, {
    issue_id: issueId,
    focus_ref: issue.focus_ref,
    nfse_provider_kind: issue.nfse_provider_kind,
  });

  const notification = await createChannelNotification(db, tenantId, {
    session_id: session.id,
    nf_issue_id: issueId,
    phone_e164: session.phone_e164,
    event_type: eventType,
    message_body: messageBody,
  });

  return notification.id;
}
