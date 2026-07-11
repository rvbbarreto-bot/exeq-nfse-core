#!/usr/bin/env node
/**
 * Gate homolog — emissão DAS via gateway Receita HTTP (mock :19443).
 * Uso: npm run receita:mock:gateway (terminal 1) + npm run homolog:das:receita-gate
 */
import { homologConfig } from "./homolog-utils.mjs";

const gatewayBase = process.env.RECEITA_DAS_CAPTURE_URL ?? "http://127.0.0.1:19443";
const apiBase = process.env.API_URL ?? homologConfig.apiBase;

async function main() {
  console.log("=== Homolog DAS — gateway Receita HTTP ===\n");

  const health = await fetch(`${gatewayBase}/health`, { signal: AbortSignal.timeout(5000) });
  const healthJson = await health.json().catch(() => ({}));
  if (!health.ok || healthJson.service !== "receita-fiscal-mock") {
    console.error("FALHA — suba o mock: npm run receita:mock:gateway");
    process.exit(1);
  }
  console.log(`OK — gateway ${gatewayBase}`);

  const login = await fetch(`${apiBase}/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: homologConfig.email,
      password: homologConfig.password,
    }),
  });
  if (!login.ok) {
    console.error("FALHA login API", login.status);
    process.exit(1);
  }
  const { access_token: token, tenant_id: tenantId } = await login.json();

  const [providerRes] = await Promise.all([
    fetch(`${apiBase}/v1/providers`, { headers: { authorization: `Bearer ${token}` } }),
  ]);
  const providers = await providerRes.json();
  const providerId = providers.items?.[0]?.id;
  if (!providerId) {
    console.error("FALHA — nenhum prestador cadastrado");
    process.exit(1);
  }

  const competencia = new Date().toISOString().slice(0, 7);
  const emit = await fetch(`${apiBase}/v1/das/emitir`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      provider_id: providerId,
      tipo_guia: "DAS",
      competencia,
      idempotency_key: `homolog-receita-${Date.now()}`,
    }),
  });
  const emitBody = await emit.json();
  if (![200, 201].includes(emit.status) || !emitBody.guia?.id) {
    console.error("FALHA emissao DAS", emit.status, JSON.stringify(emitBody));
    process.exit(1);
  }
  console.log(`OK — guia ${emitBody.guia.id} status=${emitBody.guia.status}`);

  const pdf = await fetch(`${apiBase}/v1/das/guias/${emitBody.guia.id}/pdf/download`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!pdf.ok || !pdf.headers.get("content-type")?.includes("pdf")) {
    console.error("FALHA download PDF", pdf.status);
    process.exit(1);
  }
  console.log(`OK — PDF (${pdf.headers.get("content-length") ?? "?"} bytes)`);

  console.log(`\nTenant: ${tenantId}`);
  console.log("Gate DAS Receita HTTP — VERDE");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
