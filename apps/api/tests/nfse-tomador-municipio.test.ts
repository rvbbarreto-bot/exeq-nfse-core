import { config } from "dotenv";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { assertFocusPrevalidate } from "@exeq/shared";
import { mapExeqNfseV1ToFocusNfsen } from "../src/modules/integration/focus/focus-nfsen.adapter.js";
import * as taxResolveService from "../src/modules/fiscal/tax-resolve.service.js";
import { closeDb, getDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";
import { emitNfse } from "../src/modules/issuance/emit-nf.use-case.js";
import { getProvider, updateProvider } from "../src/modules/master-data/master-data.service.js";
import { resolveProviderIbgeCode } from "@exeq/shared";

process.env.FOCUS_MOCK = "true";

config({ path: path.resolve(process.cwd(), "../../.env") });
config({ path: path.resolve(process.cwd(), ".env") });

describe("NFS-e — emissão para qualquer município do tomador", () => {
  it("pre-validador aceita tomador sem endereco", () => {
    expect(() =>
      assertFocusPrevalidate({
        schema_version: "exeq.nfse.v1",
        prestador: {
          cnpj: "11222333000181",
          razao_social: "Prestador LTDA",
          regime_tributario: "simples_nacional",
        },
        tomador: { documento: "11444777000161", nome: "Tomador Minimo" },
        servico: {
          codigo: "1.01",
          descricao: "Analise de sistemas",
          ibge_prestacao: "3504107",
          valor_servico_cents: 50000,
          competence_date: "2026-06-01",
        },
        tributacao: {
          iss_aliquota: 0.02,
          iss_retido: false,
          irrf_aliquota: 0,
          pis_aliquota: 0,
          cofins_aliquota: 0,
          csll_aliquota: 0,
          simples_codigo_tributacao: 3,
        },
      }),
    ).not.toThrow();
  });

  it("mapper Focus omite endereco quando tomador nao informa", () => {
    const payload = mapExeqNfseV1ToFocusNfsen({
      schema_version: "exeq.nfse.v1",
      prestador: {
        cnpj: "11222333000181",
        razao_social: "Prestador LTDA",
        regime_tributario: "simples_nacional",
      },
      tomador: { documento: "11444777000161", nome: "Tomador SP" },
      servico: {
        codigo: "1.01",
        descricao: "Analise de sistemas",
        ibge_prestacao: "3504107",
        valor_servico_cents: 50000,
        competence_date: "2026-06-01",
      },
      tributacao: {
        iss_aliquota: 0.02,
        iss_retido: false,
        irrf_aliquota: 0,
        pis_aliquota: 0,
        cofins_aliquota: 0,
        csll_aliquota: 0,
        simples_codigo_tributacao: 3,
      },
    });
    expect(payload.cep_tomador).toBeUndefined();
    expect(payload.codigo_municipio_tomador).toBeUndefined();
  });
});

describe("NFS-e — tax resolve usa IBGE do prestador", () => {
  let tenantId: string;
  let providerId: string;
  let customerId: string;
  let serviceId: string;

  beforeAll(async () => {
    await runMigrations();
    await runSeed();

    const db = getDb();
    const tenants = await db<{ id: string }[]>`
      SELECT id FROM exeq_core.tenants WHERE slug = 'piloto-sp' LIMIT 1
    `;
    tenantId = tenants[0]!.id;
    await restoreSeedPublishedCatalog();

    await withTenant(tenantId, async (tx) => {
      const providers = await tx<{ id: string }[]>`
        SELECT id FROM exeq_core.providers WHERE tenant_id = ${tenantId}::uuid LIMIT 1
      `;
      providerId = providers[0]!.id;
      await updateProvider(tx, tenantId, providerId, {
        address: { ibge_code: "3504107", city: "Atibaia", uf: "SP" },
      });
      const provider = await getProvider(tx, tenantId, providerId);
      expect(resolveProviderIbgeCode(provider.address)).toBe("3504107");

      const customers = await tx<{ id: string }[]>`
        SELECT id FROM exeq_core.customers WHERE tenant_id = ${tenantId}::uuid LIMIT 1
      `;
      customerId = customers[0]!.id;
      const services = await tx<{ id: string }[]>`
        SELECT id FROM exeq_core.service_catalog_items WHERE tenant_id = ${tenantId}::uuid LIMIT 1
      `;
      serviceId = services[0]!.id;
    });
  }, 60_000);

  afterAll(async () => {
    await closeDb();
  });

  it("tax resolve usa ibge_code do PRESTADOR, nao do body", async () => {
    const spy = vi.spyOn(taxResolveService, "resolveTaxParams");

    await withTenant(tenantId, (db) =>
      emitNfse(
        db,
        tenantId,
        {
          idempotency_key: `tomador-municipio-${Date.now()}`,
          provider_id: providerId,
          customer_id: customerId,
          service_id: serviceId,
          ibge_code: "3550308",
          competence_date: "2026-06-01",
          amount_cents: 150000,
          description: "Servico teste tomador SP",
          tomador: {
            document: "11444777000161",
            name: "Tomador Sao Paulo",
          },
        },
        randomUUID(),
      ),
    );

    const providerIbgeCalls = spy.mock.calls.map((c) => c[2]?.ibge_code);
    expect(providerIbgeCalls.some((code) => code === "3550308")).toBe(false);
    expect(providerIbgeCalls.some((code) => code === "3504107")).toBe(true);

    spy.mockRestore();
  });
});
