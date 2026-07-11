import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { fiscalP0FixtureSchema } from "@exeq/shared";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { validateNfsePayload, previewNfsePayload } from "../src/modules/integration/nfse/nfse-provider.validation.js";
import { buildExeqNfseV1 } from "../src/modules/issuance/build-nfse-v1.js";
import { resolveTaxParams } from "../src/modules/fiscal/tax-resolve.service.js";
import { getDb, withTenant, closeDb } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe("nfse-provider.validation", () => {
  let tenantId: string;
  let payload: ReturnType<typeof buildExeqNfseV1>;

  beforeAll(async () => {
    await runMigrations();
    await runSeed();
    await restoreSeedPublishedCatalog();
    const db = getDb();
    const tenants = await db<{ id: string }[]>`
      SELECT id FROM exeq_core.tenants WHERE slug = 'piloto-sp' LIMIT 1
    `;
    tenantId = tenants[0]!.id;

    const fixtureRaw = await readFile(
      path.join(__dirname, "../fixtures/fiscal-p0/matrix/ibge_3504107_atibaia_101_simples.json"),
      "utf-8",
    );
    const fixture = fiscalP0FixtureSchema.parse(JSON.parse(fixtureRaw));

    const tax = await withTenant(tenantId, (tx) =>
      resolveTaxParams(tx, tenantId, {
        ibge_code: fixture.input.ibge_code,
        service_code: fixture.input.service_code,
        tax_regime: fixture.input.tax_regime,
        competence_date: fixture.input.competence_date,
        fiscal_profile_name: fixture.input.fiscal_profile_name,
      }),
    );

    payload = buildExeqNfseV1({
      provider: {
        document: "37229907000137",
        legal_name: "EXEQ TEST",
        municipal_registration: "12345",
        tax_regime: "simples_nacional",
        address: {
          logradouro: "Rua Teste",
          numero: "1",
          bairro: "Centro",
          codigo_municipio: "3504107",
          uf: "SP",
          cep: "12940000",
        },
      },
      customer: {
        document: "11444777000161",
        name: "Tomador Test",
        email: "t@test.com",
        address: {
          street: "Rua Plinio da Silva Reis",
          number: "377",
          district: "Centro",
          zip_code: "14680000",
          ibge_code: "3525102",
          uf: "SP",
        },
      },
      service: { service_code: "1.01", description: "Dev software" },
      ibge_code: fixture.input.ibge_code,
      competence_date: fixture.input.competence_date,
      amount_cents: 15000,
      tax,
    });
  });

  afterAll(async () => {
    await closeDb();
  });

  it("validate retorna valid=true para payload P0 Atibaia", () => {
    const result = validateNfsePayload(payload, "focus_nacional");
    expect(result.valid).toBe(true);
    expect(result.adapter_ok).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it("preview inclui focus_payload_sample", () => {
    const result = previewNfsePayload(payload, "focus_nacional");
    expect(result.adapter_ok).toBe(true);
    expect(result.focus_payload_sample?.codigo_municipio_prestacao).toBe(3504107);
  });

  it("validate aceita municipio fora do piloto operacional (Focus roteia pelo prestador)", () => {
    const extended = {
      ...payload,
      servico: { ...payload.servico, ibge_prestacao: "3550308" },
    };
    const result = validateNfsePayload(extended, "focus_nacional");
    expect(result.valid).toBe(true);
    expect(result.issues.some((i) => i.code === "MUNICIPIO_NAO_HOMOLOGADO")).toBe(false);
  });
});
