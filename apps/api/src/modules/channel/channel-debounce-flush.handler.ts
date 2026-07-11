import { randomUUID } from "node:crypto";

import type { Redis } from "ioredis";

import { withTenant } from "../../db/client.js";

import { getRedisConnection } from "../../workers/queues.js";

import {

  buildDebounceKeys,

  consolidateBufferedMessages,

  readAndClearDebounceBuffer,

  registerChannelDebounceFlushHandler,

} from "./channel-inbound-debounce.service.js";

import { sendChannelEvolutionText } from "./channel-evolution-outbound.service.js";

import { processChannelInbound } from "./process-channel-inbound.use-case.js";

import { buildChannelFlushReply } from "./channel-flush-reply.js";



export async function flushChannelDebounceBatch(

  redis: Redis,

  tenantId: string,

  phoneE164: string,

  executionTs: string,

): Promise<void> {

  const keys = buildDebounceKeys(tenantId, phoneE164);

  const currentTs = await redis.get(keys.lastTs);

  if (currentTs !== executionTs) return;



  const items = await readAndClearDebounceBuffer(redis, keys);

  if (items.length === 0) return;



  const batch = consolidateBufferedMessages(phoneE164, items);

  batch.skip_inbound_log = true;

  const correlationId = randomUUID();



  let reply = "";

  let processError: unknown = null;

  let result: Awaited<ReturnType<typeof processChannelInbound>> | null = null;



  try {

    result = await withTenant(tenantId, (db) =>

      processChannelInbound(db, tenantId, batch, correlationId),

    );

  } catch (err) {

    processError = err;

    console.error(`[channel-debounce] process failed phone=${phoneE164}:`, err);

  }



  const flushReply = buildChannelFlushReply(result, processError);

  if (flushReply.skipEvolution) {
    return;
  }

  reply = flushReply.text;

  if (!reply.trim()) {
    console.error(`[channel-debounce] empty reply_text phone=${phoneE164} lines=${items.length}`);
    return;
  }

  const sent = await sendChannelEvolutionText({

    phone_e164: phoneE164,

    text: reply,

  });



  if (!sent.ok) {

    console.error(

      `[channel-debounce] Evolution send failed phone=${phoneE164} reason=${sent.reason}`,

    );

  }

}



export function startChannelDebounceFlushHandler(): void {

  registerChannelDebounceFlushHandler(async ({ tenantId, phoneE164, executionTs }) => {

    await flushChannelDebounceBatch(getRedisConnection(), tenantId, phoneE164, executionTs);

  });

}


