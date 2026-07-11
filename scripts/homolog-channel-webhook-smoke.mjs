#!/usr/bin/env node
/**
 * S1-04 — Smoke inbound n8n (simula Evolution MESSAGES_UPSERT → webhook produção).
 * Valida: webhook responde + sessão criada no Core (ops).
 *
 * Uso: npm run homolog:channel:webhook-smoke
 */
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { homologConfig } from "./homolog-utils.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
config({ path: path.join(root, ".env") });
config({ path: path.join(root, ".env.local"), override: true });
config({ path: path.join(root, ".env.channel"), override: true });

const n8nWebhookBase = (process.env.N8N_WEBHOOK_URL ?? "http://localhost:5680").replace(/\/$/, "");
const n8nWebhook = n8nWebhookBase.includes("/webhook/")
  ? n8nWebhookBase
  : `${n8nWebhookBase}/webhook/exeq-nfse-whatsapp`;
const apiBase = homologConfig.apiBase;
const email = homologConfig.email;
const password = homologConfig.password;
const messageId = `smoke-s1-04-${Date.now()}`;
/** Remetente simulado (cliente beta) — não usar CHANNEL_PAIRED_PHONE (linha Evolution). */
const phone =
  process.env.CHANNEL_E2E_PHONE ??
  process.env.CHANNEL_TEST_PHONE ??
  "+5511973857162";
const phoneDigits = phone.replace(/\D/g, "");

const evolutionPayload = {
  event: "messages.upsert",
  instance: "exeq-nfse-core",
  data: {
    key: {
      remoteJid: `${phoneDigits}@s.whatsapp.net`,
      fromMe: false,
      id: messageId,
    },
    message: { conversation: "S1-04 smoke inbound" },
  },
};

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  console.log("=== S1-04 smoke — Evolution → n8n webhook ===\n");
  console.log(`Webhook: ${n8nWebhook}\n`);

  const hookRes = await fetch(n8nWebhook, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(evolutionPayload),
  });
  console.log(`POST webhook: ${hookRes.status}`);
  if (hookRes.status === 404) {
    console.error("FALHA — webhook 404 (workflow V13 inativo no n8n?)");
    process.exit(1);
  }
  if (hookRes.status >= 500) {
    const text = await hookRes.text().catch(() => "");
    console.error("FALHA — webhook 5xx:", text.slice(0, 300));
    process.exit(1);
  }

  let hookBody = {};
  try {
    hookBody = await hookRes.json();
  } catch {
    hookBody = {};
  }
  const debounceSec =
    Number(hookBody.debounce_seconds) ||
    Number(process.env.CHANNEL_DEBOUNCE_SECONDS) ||
    (hookBody.buffered === true ? 40 : 3);
  console.log(
    `   n8n/core: ok=${hookBody.ok ?? "?"} status=${hookBody.status ?? "?"} debounce=${debounceSec}s`,
  );

  await sleep((debounceSec + 6) * 1000);

  const login = await fetch(`${apiBase}/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const loginBody = await login.json();
  if (!loginBody.access_token) {
    console.error("FALHA login admin");
    process.exit(1);
  }
  const adminH = { authorization: `Bearer ${loginBody.access_token}` };

  let match = null;
  for (let attempt = 1; attempt <= 8; attempt++) {
    const sessions = await (
      await fetch(`${apiBase}/v1/ops/channel/sessions?limit=30`, { headers: adminH })
    ).json();

    const now = Date.now();
    const recentByPhone = sessions.items?.find((s) => {
      if (s.phone_e164 !== phone) return false;
      const created = Date.parse(s.created_at);
      const updated = Date.parse(s.updated_at ?? s.created_at);
      const ts = Math.max(
        Number.isFinite(created) ? created : 0,
        Number.isFinite(updated) ? updated : 0,
      );
      return ts > 0 && now - ts < 180_000;
    });
    match =
      recentByPhone ??
      sessions.items?.find((s) => s.idempotency_key === `wa-${messageId}`) ??
      sessions.items?.find((s) => s.phone_e164 === phone);

    if (match?.id) break;
    if (attempt < 8) await sleep(2000);
  }

  if (!match?.id) {
    console.error("FALHA — sessão não encontrada em /v1/ops/channel/sessions");
    console.error(`  phone: ${phone} (V15 inbound usa idempotency wa-<digits>-<ts>, não wa-${messageId})`);
    process.exit(1);
  }

  console.log("\nOK — Inbound n8n validado (P1 parcial automatizado)");
  console.log(`  session_id: ${match.id}`);
  console.log(`  status:     ${match.status}`);
  console.log(`  phone:      ${match.phone_e164}`);
  console.log("\nPróximo PO: mensagem real WhatsApp (P1) + emissão (P2) + retorno WA (P3)\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
