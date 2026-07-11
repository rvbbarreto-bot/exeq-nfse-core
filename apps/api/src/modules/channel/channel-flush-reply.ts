import {
  buildBusinessErrorMessage,
  CHANNEL_FLUSH_EMPTY_REPLY_MESSAGE,
  CHANNEL_FLUSH_SYSTEM_ERROR_MESSAGE,
  extractBusinessError,
} from "@exeq/shared";
import type { ProcessChannelInboundResult } from "./process-channel-inbound.use-case.js";

/**
 * Monta texto de resposta do flush debounce a partir do resultado ou exceção.
 * Garante nunca retornar string vazia (ERRO 1 + ERRO 9).
 */
export function buildChannelFlushReply(
  result: ProcessChannelInboundResult | null,
  err: unknown,
): { text: string; skipEvolution: boolean } {
  if (err) {
    const business = extractBusinessError(err);
    if (business) {
      return { text: buildBusinessErrorMessage(business), skipEvolution: false };
    }
    return { text: CHANNEL_FLUSH_SYSTEM_ERROR_MESSAGE, skipEvolution: false };
  }

  if (result?.skip_evolution_reply) {
    return { text: "", skipEvolution: true };
  }

  const reply = (result?.reply_text ?? "").trim();
  if (reply) return { text: reply, skipEvolution: false };

  return { text: CHANNEL_FLUSH_EMPTY_REPLY_MESSAGE, skipEvolution: false };
}
