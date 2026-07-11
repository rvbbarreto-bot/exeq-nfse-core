import { getRedisConnection } from "../../workers/queues.js";
import { env } from "../../config/env.js";

/** Tópicos v1 — RFC-0020 §5 Event Storming (marco 2028). */
export type FiscalEventTopic =
  | "fiscal.nf.authorized"
  | "fiscal.catalog.published"
  | "fiscal.catalog.rolled_back"
  | "fiscal.tax.preview_failed"
  | "fiscal.settlement.registered"
  | "fiscal.tenant.migrated_hybrid";

export const FISCAL_DOMAIN_EVENTS_STREAM = "exeq:fiscal:domain-events";

const STREAM_MAX_LEN = 10_000;

export type FiscalEventEnvelope = {
  topic: FiscalEventTopic;
  payload: Record<string, unknown>;
  message_id: string;
};

/**
 * Publica evento de domínio fiscal no Redis Stream (event bus v1).
 * Falhas de Redis não interrompem transações de negócio.
 */
export async function publishFiscalEvent(
  topic: FiscalEventTopic,
  payload: Record<string, unknown>,
): Promise<string | null> {
  if (!env.FISCAL_EVENT_BUS_ENABLED) return null;

  const envelope = {
    ...payload,
    topic,
    emitted_at: new Date().toISOString(),
  };

  try {
    const redis = getRedisConnection();
    const messageId = await redis.xadd(
      FISCAL_DOMAIN_EVENTS_STREAM,
      "MAXLEN",
      "~",
      String(STREAM_MAX_LEN),
      "*",
      "topic",
      topic,
      "payload",
      JSON.stringify(envelope),
    );
    return messageId;
  } catch (err) {
    if (process.env.NODE_ENV !== "test") {
      console.warn(
        JSON.stringify({
          warn: "fiscal_event_bus_publish_failed",
          topic,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    }
    return null;
  }
}

/** Leitura reversa — útil em testes de integração e diagnóstico. */
export async function readRecentFiscalEvents(
  count = 20,
): Promise<FiscalEventEnvelope[]> {
  const redis = getRedisConnection();
  const rows = await redis.xrevrange(FISCAL_DOMAIN_EVENTS_STREAM, "+", "-", "COUNT", count);
  return rows.map(([messageId, fields]) => {
    const map = new Map<string, string>();
    for (let i = 0; i < fields.length; i += 2) {
      map.set(fields[i]!, fields[i + 1]!);
    }
    const topic = map.get("topic") as FiscalEventTopic;
    const raw = map.get("payload") ?? "{}";
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      payload = { raw };
    }
    return { topic, payload, message_id: messageId };
  });
}

export async function findFiscalEvent(
  topic: FiscalEventTopic,
  predicate: (payload: Record<string, unknown>) => boolean,
  scanCount = 50,
): Promise<FiscalEventEnvelope | null> {
  const events = await readRecentFiscalEvents(scanCount);
  return events.find((e) => e.topic === topic && predicate(e.payload)) ?? null;
}
