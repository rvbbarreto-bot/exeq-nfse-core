#!/usr/bin/env node
/**
 * Preflight producao — gateway Receita DAS/DARF (HTTP).
 * Uso: RECEITA_GATEWAY_PROVIDER=http RECEITA_DAS_CAPTURE_URL=https://... npm run prod:das:receita-preflight
 */
import { homologConfig } from "./homolog-utils.mjs";

const captureUrl = process.env.RECEITA_DAS_CAPTURE_URL;
const provider = process.env.RECEITA_GATEWAY_PROVIDER ?? "mock";
const apiBase = process.env.API_URL ?? homologConfig.apiBase;

async function main() {
  console.log("=== Preflight DAS — gateway Receita (producao) ===\n");
  console.log(`Provider: ${provider}`);
  console.log(`Capture URL: ${captureUrl ?? "(nao definido)"}`);
  console.log(`API: ${apiBase}\n`);

  const checks = [];

  checks.push(["RECEITA_GATEWAY_PROVIDER=http", provider === "http"]);
  checks.push(["RECEITA_DAS_MOCK=false", process.env.RECEITA_DAS_MOCK !== "true"]);
  checks.push(["RECEITA_DAS_CAPTURE_URL definido", Boolean(captureUrl)]);

  if (captureUrl) {
    try {
      const health = await fetch(`${captureUrl.replace(/\/$/, "")}/health`, {
        signal: AbortSignal.timeout(8000),
      });
      const json = await health.json().catch(() => ({}));
      checks.push(["Gateway /health OK", health.ok]);
      checks.push(["Gateway service identificado", Boolean(json.service)]);
      console.log(`Gateway health: ${health.status} service=${json.service ?? "?"}`);
    } catch (err) {
      checks.push(["Gateway /health OK", false]);
      console.error("Gateway inacessivel:", err);
    }
  }

  try {
    const res = await fetch(`${apiBase}/health`, { signal: AbortSignal.timeout(8000) });
    const json = await res.json();
    checks.push(["API /health OK", res.ok && json.status === "ok"]);
    checks.push(["API receita_das.enabled", json.receita_das?.enabled === true]);
    if (json.receita_das) {
      console.log(`API receita_das: provider=${json.receita_das.provider} reachable=${json.receita_das.reachable}`);
    }
  } catch (err) {
    checks.push(["API /health OK", false]);
    console.error("API inacessivel:", err);
  }

  console.log("\nChecklist:");
  let ok = true;
  for (const [label, pass] of checks) {
    console.log(`  ${pass ? "OK" : "FALTA"} — ${label}`);
    if (!pass) ok = false;
  }

  if (!ok) process.exit(1);
  console.log("\nPreflight DAS Receita — VERDE");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
