#!/usr/bin/env node
/**
 * Seed smoke — cria notification pending sem emitir NFS-e (fábrica / outbound smoke).
 *
 * Uso: node scripts/homolog-channel-seed-pending-smoke.mjs
 */
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { homologConfig } from "./homolog-utils.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
config({ path: path.join(root, ".env") });
config({ path: path.join(root, ".env.local"), override: true });
config({ path: path.join(root, ".env.channel"), override: true });

const dbUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!dbUrl) {
  console.error("DATABASE_URL ou MIGRATION_DATABASE_URL é obrigatório.");
  process.exit(1);
}

const tenantSlug = process.env.EXEQ_TENANT_SLUG ?? "piloto-sp";
const phone =
  process.env.CHANNEL_E2E_PHONE ??
  process.env.CHANNEL_TEST_PHONE ??
  "+5511973857162";

const sql = postgres(dbUrl, { max: 1 });

try {
  const [tenant] = await sql`
    SELECT id FROM exeq_core.tenants WHERE slug = ${tenantSlug} LIMIT 1
  `;
  if (!tenant) {
    console.error(`Tenant não encontrado: ${tenantSlug}`);
    process.exit(1);
  }

  const messageBody =
    "[smoke] Notificação de teste — outbound homolog (sem emissão de NFS-e).";

  const [row] = await sql`
    INSERT INTO exeq_core.channel_notification (
      tenant_id, nf_issue_id, phone_e164, event_type, message_body, status
    ) VALUES (
      ${tenant.id}::uuid,
      NULL,
      ${phone},
      'smoke.outbound',
      ${messageBody},
      'pending'::exeq_core.channel_notification_status
    )
    RETURNING id
  `;

  console.log(`OK — pending smoke notification id=${row.id}`);
  console.log(`   phone=${phone}`);
} finally {
  await sql.end();
}
