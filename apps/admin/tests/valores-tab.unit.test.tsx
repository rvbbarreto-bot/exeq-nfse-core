import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  ValoresTab,
  type ValoresTabProps,
} from "../src/components/molecules/ValoresTab/ValoresTab.js";
import { defaultValoresFormFields } from "../src/lib/valores-form.js";
import type { FiscalPreviewResponse } from "@exeq/shared";

const previewStub = {
  ready_to_emit: true,
  engine: "iss_legacy",
  nfse_provider_kind: "focus_nacional",
  tax: {
    rule_id: "11111111-1111-4111-8111-111111111111",
    catalog_version: 1,
    ibge_code: "3504107",
    service_code: "1.01",
    tax_regime: "simples_nacional",
    resolved: {
      iss_rate: 0.02,
      iss_retained: false,
      irrf_rate: 0,
      pis_rate: 0,
      cofins_rate: 0,
      csll_rate: 0,
    },
  },
  tax_breakdown: {
    iss_rate: 0.02,
    iss_amount_cents: 300,
    iss_retained: false,
    irrf_rate: 0,
    pis_rate: 0,
    cofins_rate: 0,
    csll_rate: 0,
  },
  validation: { valid: true, issues: [] },
  provider_preview: { provider_kind: "focus_nacional", adapter_ok: true },
  operators: [],
} as FiscalPreviewResponse;

function makeProps(overrides?: Partial<ValoresTabProps>): ValoresTabProps {
  return {
    amountDisplay: "150,00",
    fiscalProfileName: "",
    fields: defaultValoresFormFields(),
    amountCents: 15000,
    preview: null,
    previewLoading: false,
    previewError: null,
    onPatchAmount: vi.fn(),
    onPatchFiscalProfile: vi.fn(),
    onPatchFields: vi.fn(),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
});

describe("ValoresTab", () => {
  it("renderiza blocos de valores, municipal, federal e aproximados", () => {
    render(<ValoresTab {...makeProps()} />);
    expect(screen.getByTestId("valores-tab")).toBeTruthy();
    expect(screen.getByTestId("wizard-amount")).toBeTruthy();
    expect(screen.getByTestId("wizard-issqn-operation")).toBeTruthy();
    expect(screen.getByTestId("wizard-pis-cofins-situation")).toBeTruthy();
    expect(screen.getByTestId("wizard-approx-per_invoice_amount")).toBeTruthy();
    expect(screen.getByTestId("wizard-base-reduction-blocked")).toBeTruthy();
  });

  it("exibe campo aliquota Simples quando estrategia selecionada", () => {
    render(
      <ValoresTab
        {...makeProps({
          fields: {
            ...defaultValoresFormFields(),
            approx_tax_strategy: "simples_nacional_rate",
          },
        })}
      />,
    );
    expect(screen.getByTestId("wizard-simples-rate")).toBeTruthy();
  });

  it("esconde aliquota Simples quando estrategia e per_invoice", () => {
    render(<ValoresTab {...makeProps()} />);
    expect(screen.queryByTestId("wizard-simples-rate")).toBeNull();
  });

  it("propaga mudanca de valor e desconto", () => {
    const onPatchAmount = vi.fn();
    const onPatchFields = vi.fn();
    render(<ValoresTab {...makeProps({ onPatchAmount, onPatchFields })} />);
    fireEvent.change(screen.getByTestId("wizard-amount"), {
      target: { value: "200,00" },
    });
    expect(onPatchAmount).toHaveBeenCalledWith("200,00");
    fireEvent.change(screen.getByTestId("wizard-discount-unconditioned"), {
      target: { value: "10,00" },
    });
    expect(onPatchFields).toHaveBeenCalledWith({
      unconditioned_discount_display: "10,00",
    });
  });

  it("marca retencao ISSQN Sim", () => {
    const onPatchFields = vi.fn();
    render(<ValoresTab {...makeProps({ onPatchFields })} />);
    fireEvent.click(screen.getByTestId("wizard-issqn-withheld-sim"));
    expect(onPatchFields).toHaveBeenCalledWith({ issqn_withheld: true });
  });

  it("exibe previa ISSQN quando preview disponivel", () => {
    render(<ValoresTab {...makeProps({ preview: previewStub })} />);
    expect(screen.getByTestId("wizard-issqn-preview")).toBeTruthy();
    expect(screen.getByText("2.00%")).toBeTruthy();
  });

  it("exibe erro de previa", () => {
    render(
      <ValoresTab {...makeProps({ previewError: "Catalogo nao publicado" })} />,
    );
    expect(screen.getByTestId("wizard-valores-preview-error").textContent).toMatch(
      /Catalogo/,
    );
  });

  it("mostra estimativa de valor liquido", () => {
    render(
      <ValoresTab
        {...makeProps({
          amountCents: 10000,
          fields: {
            ...defaultValoresFormFields(),
            unconditioned_discount_display: "10,00",
          },
        })}
      />,
    );
    expect(screen.getByTestId("wizard-net-estimate").textContent).toMatch(/R\$\s*90/);
  });
});
