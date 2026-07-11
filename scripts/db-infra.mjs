#!/usr/bin/env node
/**
 * Sobe Postgres + Redis (Docker) e aguarda healthcheck.
 * Uso PO/DevOps: npm run db:infra
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, shell: true, stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))));
  });
}

async function waitPostgres(maxAttempts = 30) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch("http://localhost:55432", { signal: AbortSignal.timeout(500) });
      void res;
    } catch {
      // porta TCP aberta ≠ pg pronto; usar docker health
    }
    try {
      await run("docker", ["compose", "exec", "-T", "postgres", "pg_isready", "-U", "exeq", "-d", "exeq_nfse"]);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error("Postgres não ficou pronto a tempo (55432)");
}

async function main() {
  console.log("[db:infra] Subindo Postgres + Redis...");
  await run("docker", ["compose", "up", "-d", "postgres", "redis"]);
  await waitPostgres();
  console.log("[db:infra] Postgres exeq/exeq_dev @ localhost:55432 — pronto");
  console.log("[db:infra] Redis @ localhost:6382 — pronto");
  console.log("[db:infra] Próximo: npm run db:setup");
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
