import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { FiscalPreviewResponse } from "@exeq/shared";
import {
  EmitirTab,
  type EmitirTabProps,
} from "../src/components/molecules/EmitirTab/EmitirTab.js";
import type { NFSeWizardForm } from "../src/lib/nfse-wizard-form.js";
import {
  defaultIntermediarioFields,
  defaultTomadorPersonFields,
} from "../src/lib/pessoas-form.js";
import { defaultServicoFormFields } from "../src/lib/servico-form.js";
import { defaultTomadorFields } from "../src/lib/tomador-form.js";
import { defaultValoresFormFields } from "../src/lib/valores-form.js";

const previewReady = {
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

const previewBlocked: FiscalPreviewResponse = {
  ...previewReady,
  ready_to_emit: false,
  validation: {
    valid: false,
    issues: [{ field: "amount_cents", code: "CAP", message: "Valor acima do teto" }],
  },
};

function baseForm(): NFSeWizardForm {
  return {
    provider_id: "p1",
    customer_id: "c1",
    service_id: "s1",
    ibge_code: "3504107",
    competence_date: "2026-07-01",
    amount_display: "150,00",
    description: "Consultoria",
    fiscal_profile_name: "",
    tomador: defaultTomadorFields(),
    tomador_person: defaultTomadorPersonFields(),
    intermediario: defaultIntermediarioFields(),
    servico: defaultServicoFormFields(),
    valores: defaultValoresFormFields(),
  };
}

function makeProps(overrides?: Partial<EmitirTabProps>): EmitirTabProps {
  return {
    form: baseForm(),
    amountCents: 15000,
    labels: {
      providerLabel: "Prestador Homolog",
      customerLabel: "Cliente Homolog",
      serviceLabel: "1.01 — Analise",
      municipioLabel: "Atibaia",
    },
    preview: previewReady,
    phase: "idle",
    error: null,
    onEditTab: vi.fn(),
    onEmit: vi.fn(),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
});

describe("EmitirTab", () => {
  it("sem preview mostra CTA para Valores", () => {
    render(<EmitirTab {...makeProps({ preview: null })} />);
    expect(screen.getByTestId("wizard-panel-emitir")).toBeTruthy();
    expect(screen.getByTestId("wizard-emitir-goto-valores")).toBeTruthy();
    expect(screen.queryByTestId("wizard-confirm-emit")).toBeNull();
  });

  it("com preview renderiza 3 cards e previa final", () => {
    render(<EmitirTab {...makeProps()} />);
    expect(screen.getByTestId("wizard-preview")).toBeTruthy();
    expect(screen.getByTestId("wizard-emitir-pessoas")).toBeTruthy();
    expect(screen.getByTestId("wizard-emitir-servico")).toBeTruthy();
    expect(screen.getByTestId("wizard-emitir-valores")).toBeTruthy();
    expect(screen.getByTestId("wizard-emitir-previa")).toBeTruthy();
    expect(screen.getByTestId("wizard-emitir-liquido").textContent).toMatch(/150/);
  });

  it("Editar Pessoas chama onEditTab(pessoas)", () => {
    const onEditTab = vi.fn();
    render(<EmitirTab {...makeProps({ onEditTab })} />);
    fireEvent.click(screen.getByTestId("wizard-emitir-pessoas-edit"));
    expect(onEditTab).toHaveBeenCalledWith("pessoas");
  });

  it("Editar Servico e Valores navegam para abas corretas", () => {
    const onEditTab = vi.fn();
    render(<EmitirTab {...makeProps({ onEditTab })} />);
    fireEvent.click(screen.getByTestId("wizard-emitir-servico-edit"));
    fireEvent.click(screen.getByTestId("wizard-emitir-valores-edit"));
    expect(onEditTab).toHaveBeenCalledWith("servico");
    expect(onEditTab).toHaveBeenCalledWith("valores");
  });

  it("Emitir NFS-e chama onEmit quando ready_to_emit", () => {
    const onEmit = vi.fn();
    render(<EmitirTab {...makeProps({ onEmit })} />);
    fireEvent.click(screen.getByTestId("wizard-confirm-emit"));
    expect(onEmit).toHaveBeenCalled();
  });

  it("excecao QA — ready_to_emit false desabilita botao e mostra aviso", () => {
    render(<EmitirTab {...makeProps({ preview: previewBlocked })} />);
    expect(screen.getByTestId("wizard-emitir-blocked")).toBeTruthy();
    expect(screen.getByTestId("wizard-emitir-issues").textContent).toMatch(/teto/i);
    expect((screen.getByTestId("wizard-confirm-emit") as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("exibe erro de emissao quando phase=error", () => {
    render(
      <EmitirTab {...makeProps({ phase: "error", error: "FOCUS_HTTP_401" })} />,
    );
    expect(screen.getByTestId("wizard-emitir-error").textContent).toMatch(/401/);
  });

  it("Ir para Valores no estado vazio chama onEditTab", () => {
    const onEditTab = vi.fn();
    render(<EmitirTab {...makeProps({ preview: null, onEditTab })} />);
    fireEvent.click(screen.getByTestId("wizard-emitir-goto-valores"));
    expect(onEditTab).toHaveBeenCalledWith("valores");
  });
});
