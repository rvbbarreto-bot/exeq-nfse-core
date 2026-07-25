/**
 * Seed idempotente do catálogo nacional (Código de Tributação Nacional + NBS).
 * Uso: npm run seed:national-catalog -w @exeq/api
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { closeDb, getMigrationDb } from "../src/db/client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../src/data/national-service-catalog");

const nationalServiceItemSchema = z.object({
  codigo: z.string().min(1).max(8),
  grupo: z.string().min(1),
  subgrupo: z.string().min(1),
  descricao: z.string().min(1),
  busca_rapida: z.string().min(1),
});

const nbsItemSchema = z.object({
  codigo: z.string().min(1).max(16),
  descricao: z.string().min(1),
  busca_rapida: z.string().min(1),
});

async function loadJson<T>(fileName: string, schema: z.ZodType<T>): Promise<T[]> {
  const raw = await readFile(path.join(dataDir, fileName), "utf-8");
  const parsed = JSON.parse(raw) as unknown;
  return z.array(schema).parse(parsed);
}

async function main(): Promise<void> {
  const services = await loadJson(
    "servicos-tributacao-nacional.json",
    nationalServiceItemSchema,
  );
  const nbs = await loadJson("servicos-nbs.json", nbsItemSchema);

  const db = getMigrationDb();

  let servicesUpserted = 0;
  for (const item of services) {
    await db`
      INSERT INTO exeq_core.national_service_catalog (
        codigo, grupo, subgrupo, descricao, busca_rapida
      ) VALUES (
        ${item.codigo},
        ${item.grupo},
        ${item.subgrupo},
        ${item.descricao},
        ${item.busca_rapida}
      )
      ON CONFLICT (codigo) DO UPDATE SET
        grupo = EXCLUDED.grupo,
        subgrupo = EXCLUDED.subgrupo,
        descricao = EXCLUDED.descricao,
        busca_rapida = EXCLUDED.busca_rapida
    `;
    servicesUpserted += 1;
  }

  let nbsUpserted = 0;
  for (const item of nbs) {
    await db`
      INSERT INTO exeq_core.national_nbs_catalog (
        codigo, descricao, busca_rapida
      ) VALUES (
        ${item.codigo},
        ${item.descricao},
        ${item.busca_rapida}
      )
      ON CONFLICT (codigo) DO UPDATE SET
        descricao = EXCLUDED.descricao,
        busca_rapida = EXCLUDED.busca_rapida
    `;
    nbsUpserted += 1;
  }

  const [svcCount] = await db<{ count: string }[]>`
    SELECT count(*)::text AS count FROM exeq_core.national_service_catalog
  `;
  const [nbsCount] = await db<{ count: string }[]>`
    SELECT count(*)::text AS count FROM exeq_core.national_nbs_catalog
  `;

  console.log(`national_service_catalog: upserted=${servicesUpserted} count=${svcCount?.count}`);
  console.log(`national_nbs_catalog: upserted=${nbsUpserted} count=${nbsCount?.count}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
