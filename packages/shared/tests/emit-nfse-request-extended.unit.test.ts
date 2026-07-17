import { describe, expect, it } from "vitest";
import { emitNfseRequestSchema } from "../src/nf-issue.js";
import { emitTomadorSchema } from "../src/emit-tomador.js";

const basePayload = {
  idempotency_key: "idem-test-12345678",
  provider_id: "11111111-1111-4111-8111-111111111111",
  customer_id: "22222222-2222-4222-8222-222222222222",
  service_id: "33333333-3333-4333-8333-333333333333",
  ibge_code: "3504107",
  competence_date: "2026-07-01",
  amount_cents: 15000,
};

describe("emitTomadorSchema — phone", () => {
  it("aceita phone opcional", () => {
    const parsed = emitTomadorSchema.safeParse({
      document: "11444777000161",
      name: "Tomador",
      phone: "11987654321",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejeita phone muito curto", () => {
    expect(emitTomadorSchema.safeParse({ phone: "123" }).success).toBe(false);
  });
});

describe("emitNfseRequestSchema — blocos aditivos v1", () => {
  it("payload mínimo legado continua válido (retrocompatibilidade)", () => {
    const parsed = emitNfseRequestSchema.safeParse(basePayload);
    expect(parsed.success).toBe(true);
  });

  it("payload com todos os blocos novos preenchidos", () => {
    const parsed = emitNfseRequestSchema.safeParse({
      ...basePayload,
      description: "Consultoria",
      tomador: {
        document: "11444777000161",
        name: "Tomador Avulso",
        email: "t@test.com",
        phone: "11999998888",
        address: {
          street: "Rua X",
          number: "1",
          district: "Centro",
          zip_code: "12942440",
          ibge_code: "3504107",
          country_code: "BR",
          country_name: "Brasil",
        },
      },
      tomador_location: "brasil",
      intermediary: {
        location: "brasil",
        document: "52998224725",
        name: "Intermediario PF",
      },
      service_details: {
        service_tax_exception: false,
        incidence_ibge_code: "3504107",
        nbs_code: "115013000",
        codigo_tributacao_nacional: "01.07.01",
      },
      values_details: {
        unconditioned_discount_cents: 0,
        conditioned_discount_cents: 0,
      },
      municipal_tax_details: {
        issqn_operation: "tributavel",
        special_tax_regime: "nenhum",
        exigibility_suspended: false,
        issqn_withheld: false,
        municipal_benefit: false,
      },
      federal_tax_details: {
        pis_cofins_situation: "01",
        irrf_cents: 0,
      },
      approx_tax_strategy: "simples_nacional_rate",
      simples_nacional_rate: 6.0,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejeita blocos com campos inválidos sem afetar o mínimo", () => {
    const bad = emitNfseRequestSchema.safeParse({
      ...basePayload,
      municipal_tax_details: { issqn_operation: "invalido" },
    });
    expect(bad.success).toBe(false);

    const ok = emitNfseRequestSchema.safeParse(basePayload);
    expect(ok.success).toBe(true);
  });
});
