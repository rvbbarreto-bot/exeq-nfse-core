#!/usr/bin/env node
/**
 * Homolog QA — zera estado conversacional do WhatsApp para um telefone.
 * Evita falso negativo por sessão/draft antigo, "mesmos dados" ou debounce pendente.
 *
 * Uso:
 *   npm run homolog:channel:reset-qa -- +5511999006600
 *   CHANNEL_QA_PHONE=+5511999006600 npm run homolog:channel:reset-qa
 *
 * Opções:
 *   --clear-messages   apaga channel_message_log do contato (histórico LLM/debounce)
 *   --dry-run          só lista o que seria alterado
 */
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import Redis from "ioredis";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
config({ path: path.join(root, ".env") });
config({ path: path.join(root, ".env.local"), override: true });
config({ path: path.join(root, ".env.channel"), override: true });

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith("--")));
const dryRun = flags.has("--dry-run");
const clearMessages = flags.has("--clear-messages");

function normalizePhoneE164(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("55") && digits.length >= 12) return `+${digits}`;
  if (digits.length === 10 || digits.length === 11) return `+55${digits}`;
  return `+${digits}`;
}

function debounceKeys(tenantId, phoneE164) {
  const digits = phoneE164.replace(/\D/g, "") || "sem_numero";
  const prefix = `exeq:channel:debounce:${tenantId}:${digits}`;
  return { buffer: `${prefix}:buffer`, lastTs: `${prefix}:last_ts` };
}

const phone =
  normalizePhoneE164(args[0] ?? process.env.CHANNEL_QA_PHONE ?? process.env.CHANNEL_E2E_PHONE) ??
  null;

if (!phone) {
  console.error(
    "Informe o telefone WhatsApp do teste:\n" +
      "  npm run homolog:channel:reset-qa -- +5511999006600\n" +
      "  CHANNEL_QA_PHONE=+5511999006600 npm run homolog:channel:reset-qa\n",
  );
  process.exit(1);
}

const dbUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!dbUrl) {
  console.error("DATABASE_URL ou MIGRATION_DATABASE_URL é obrigatório.");
  process.exit(1);
}

const tenantSlug = process.env.EXEQ_TENANT_SLUG ?? "piloto-sp";
const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";

const sql = postgres(dbUrl, { max: 1 });
const redis = new Redis(redisUrl, { maxRetriesPerRequest: 1 });

console.log("=== Reset QA canal WhatsApp ===\n");
console.log(`Tenant: ${tenantSlug}`);
console.log(`Telefone: ${phone}`);
if (dryRun) console.log("Modo: dry-run (sem alterações)\n");
else console.log("");

const summary = {
  sessionsCancelled: 0,
  notificationsAcked: 0,
  contactReset: false,
  messagesDeleted: 0,
  debounceCleared: false,
};

try {
  const [tenant] = await sql`
    SELECT id, slug FROM exeq_core.tenants WHERE slug = ${tenantSlug} LIMIT 1
  `;
  if (!tenant) {
    console.error(`Tenant não encontrado: ${tenantSlug}`);
    process.exit(1);
  }

  const activeSessions = await sql`
    SELECT id, status::text AS status
    FROM exeq_core.channel_session
    WHERE tenant_id = ${tenant.id}
      AND phone_e164 = ${phone}
      AND status IN ('collecting', 'ready_to_confirm', 'pending_review', 'emitting')
    ORDER BY updated_at DESC
  `;

  console.log(`Sessões ativas: ${activeSessions.length}`);
  for (const s of activeSessions) {
    console.log(`  - ${s.id} (${s.status})`);
  }

  if (!dryRun && activeSessions.length > 0) {
    const cancelled = await sql`
      UPDATE exeq_core.channel_session
      SET status = 'cancelled', draft_payload = '{}'::jsonb, updated_at = now()
      WHERE tenant_id = ${tenant.id}
        AND phone_e164 = ${phone}
        AND status IN ('collecting', 'ready_to_confirm', 'pending_review', 'emitting')
      RETURNING id
    `;
    summary.sessionsCancelled = cancelled.length;
  } else {
    summary.sessionsCancelled = activeSessions.length;
  }

  const [contact] = await sql`
    SELECT id, total_emissions, last_nf_issue_id
    FROM exeq_core.channel_contact
    WHERE tenant_id = ${tenant.id} AND phone_e164 = ${phone}
  `;

  if (contact) {
    console.log(
      `\nContato: ${contact.id} | emissões=${contact.total_emissions} | last_issue=${contact.last_nf_issue_id ?? "—"}`,
    );
    if (!dryRun) {
      await sql`
        UPDATE exeq_core.channel_contact
        SET last_successful_draft = NULL, updated_at = now()
        WHERE id = ${contact.id}
      `;
      summary.contactReset = true;

      if (clearMessages) {
        const deleted = await sql`
          WITH del AS (
            DELETE FROM exeq_core.channel_message_log
            WHERE tenant_id = ${tenant.id} AND contact_id = ${contact.id}
            RETURNING 1
          )
          SELECT COUNT(*)::int AS count FROM del
        `;
        summary.messagesDeleted = deleted[0]?.count ?? 0;
      }
    } else {
      summary.contactReset = true;
    }
  } else {
    console.log("\nContato: (nenhum registro ainda)");
  }

  const pending = await sql`
    SELECT id, event_type
    FROM exeq_core.channel_notification
    WHERE tenant_id = ${tenant.id}
      AND phone_e164 = ${phone}
      AND status = 'pending'
  `;

  console.log(`\nNotificações pending: ${pending.length}`);
  if (!dryRun && pending.length > 0) {
    const acked = await sql`
      UPDATE exeq_core.channel_notification
      SET status = 'sent', sent_at = now()
      WHERE tenant_id = ${tenant.id}
        AND phone_e164 = ${phone}
        AND status = 'pending'
      RETURNING id
    `;
    summary.notificationsAcked = acked.length;
  } else {
    summary.notificationsAcked = pending.length;
  }

  const keys = debounceKeys(tenant.id, phone);
  const hadDebounce = (await redis.exists(keys.buffer, keys.lastTs)) > 0;
  console.log(`\nDebounce Redis: ${hadDebounce ? "pendente" : "vazio"}`);
  if (!dryRun && hadDebounce) {
    await redis.del(keys.buffer, keys.lastTs);
    summary.debounceCleared = true;
  } else if (hadDebounce) {
    summary.debounceCleared = true;
  }

  console.log("\n--- Resumo ---");
  console.log(`  Sessões canceladas: ${summary.sessionsCancelled}`);
  console.log(`  Draft "última nota" limpo: ${summary.contactReset ? "sim" : "não"}`);
  console.log(`  Notificações ack: ${summary.notificationsAcked}`);
  console.log(`  Debounce limpo: ${summary.debounceCleared ? "sim" : "não"}`);
  if (clearMessages) {
    console.log(`  Mensagens apagadas: ${summary.messagesDeleted}`);
  }

  console.log(
    "\nPróximo teste: envie 'ola' → 'quero emitir uma nota' como conversa nova.\n" +
      "Nota: NFS-e já emitidas permanecem no admin (/issues) — isso não afeta o parser.\n",
  );

  if (dryRun) {
    console.log("(dry-run — nenhuma alteração persistida)\n");
  }
} finally {
  await sql.end({ timeout: 5 });
  redis.disconnect();
}
