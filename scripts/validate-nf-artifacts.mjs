#!/usr/bin/env node
/**
 * Valida downloads PDF/XML de emissões (autorizada ou cancelada).
 * Uso: node scripts/validate-nf-artifacts.mjs [issue_id ...]
 */
import { homologConfig } from "./homolog-utils.mjs";

const issueIds = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["5004f3e7-3f03-48fb-b638-d86d8047f03f", "bbd3f4af-b671-40b0-bb28-20a5859085d1"];

const base = homologConfig.apiBase;

const login = await fetch(`${base}/v1/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: homologConfig.email, password: homologConfig.password }),
});
if (!login.ok) {
  console.error("FALHA login", login.status);
  process.exit(1);
}
const { access_token: token } = await login.json();
const auth = { authorization: `Bearer ${token}` };

let failed = 0;

for (const issueId of issueIds) {
  console.log(`\n=== ${issueId} ===`);
  const detail = await (await fetch(`${base}/v1/nf/issues/${issueId}`, { headers: auth })).json();
  console.log(`status: ${detail.status} focus_ref: ${detail.focus_ref ?? "(n/a)"}`);

  const sync = await fetch(`${base}/v1/nf/issues/${issueId}/artifacts/sync`, {
    method: "POST",
    headers: auth,
  });
  const syncBody = await sync.json().catch(() => ({}));
  console.log(`sync: ${sync.status}`, syncBody);

  for (const kind of ["pdf", "xml"]) {
    const res = await fetch(`${base}/v1/nf/issues/${issueId}/artifacts/${kind}/download`, {
      headers: auth,
    });
    const buf = Buffer.from(await res.arrayBuffer());
    const okPdf = kind === "pdf" && buf.slice(0, 4).toString() === "%PDF";
    const okXml =
      kind === "xml" &&
      (buf.slice(0, 5).toString() === "<?xml" || buf.slice(0, 1).toString() === "<");
    const ok = res.ok && buf.length > 100 && (kind === "pdf" ? okPdf : okXml);
    console.log(
      `${kind}: HTTP ${res.status} len=${buf.length} ctype=${res.headers.get("content-type")} valid=${ok}`,
    );
    if (!ok) {
      console.log("  head:", buf.slice(0, 60).toString("utf8").replace(/\n/g, " "));
      failed++;
    }
  }
}

if (failed > 0) {
  console.error(`\nFALHA — ${failed} download(s) inválido(s)`);
  process.exit(1);
}
console.log("\nOK — todos os downloads válidos");
