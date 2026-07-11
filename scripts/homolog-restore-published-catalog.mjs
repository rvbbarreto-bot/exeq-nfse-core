#!/usr/bin/env node
/**
 * Restaura catálogo seed publicado (4 municípios piloto) — idempotente.
 * Corrige TAX_RULE_NOT_FOUND no preview fiscal / emissão homolog.
 *
 * Uso: npm run homolog:catalog:restore-published
 */
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
config({ path: path.join(root, ".env") });
config({ path: path.join(root, ".env.local"), override: true });

const { restoreSeedPublishedCatalog } = await import(
  "../apps/api/tests/helpers/restore-seed-catalog.ts"
);
const { closeDb } = await import("../apps/api/src/db/client.ts");

await restoreSeedPublishedCatalog();
await closeDb();
console.log("OK — catálogo seed publicado restaurado (piloto-sp v1)");
