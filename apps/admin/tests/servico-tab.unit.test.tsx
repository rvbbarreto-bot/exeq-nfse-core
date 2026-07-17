import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  ServicoTab,
  type ServicoTabProps,
} from "../src/components/molecules/ServicoTab/ServicoTab.js";
import { defaultServicoFormFields } from "../src/lib/servico-form.js";

function makeProps(overrides?: Partial<ServicoTabProps>): ServicoTabProps {
  return {
    municipioOptions: [
      { value: "3504107", label: "Atibaia" },
      { value: "3547809", label: "Santo André" },
    ],
    ibgeCode: "3504107",
    competenceDate: "2026-07-01",
    description: "",
    selectedServiceLabel: "1.01 — Analise e desenvolvimento",
    fields: defaultServicoFormFields(),
    onPatchCore: vi.fn(),
    onPatchDetails: vi.fn(),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
});

describe("ServicoTab", () => {
  it("renderiza local, descricao e complementares", () => {
    render(<ServicoTab {...makeProps()} />);
    expect(screen.getByTestId("servico-tab")).toBeTruthy();
    expect(screen.getByTestId("wizard-ibge")).toBeTruthy();
    expect(screen.getByTestId("wizard-competence")).toBeTruthy();
    expect(screen.getByTestId("wizard-description")).toBeTruthy();
    expect(screen.getByTestId("wizard-nbs")).toBeTruthy();
    expect(screen.getByTestId("wizard-service-readonly")).toBeTruthy();
  });

  it("alerta quando servico nao selecionado na aba Pessoas", () => {
    render(<ServicoTab {...makeProps({ selectedServiceLabel: undefined })} />);
    expect(screen.getByTestId("wizard-service-missing")).toBeTruthy();
  });

  it("mostra aviso ao selecionar prestacao no exterior", () => {
    const onPatchDetails = vi.fn();
    render(<ServicoTab {...makeProps({ onPatchDetails })} />);
    fireEvent.change(screen.getByTestId("wizard-prestacao-country"), {
      target: { value: "EX" },
    });
    expect(onPatchDetails).toHaveBeenCalledWith({ prestacao_country: "EX" });
  });

  it("exibe warning visual quando country EX", () => {
    render(
      <ServicoTab
        {...makeProps({
          fields: { ...defaultServicoFormFields(), prestacao_country: "EX" },
        })}
      />,
    );
    expect(screen.getByTestId("wizard-prestacao-exterior-warning")).toBeTruthy();
  });

  it("exibe campo incidencia quando override ligado", () => {
    render(
      <ServicoTab
        {...makeProps({
          fields: { ...defaultServicoFormFields(), incidence_ibge_override: true },
        })}
      />,
    );
    expect(screen.getByTestId("wizard-incidence-ibge")).toBeTruthy();
  });

  it("nao exibe campo incidencia quando override desligado", () => {
    render(<ServicoTab {...makeProps()} />);
    expect(screen.queryByTestId("wizard-incidence-ibge")).toBeNull();
    expect(screen.getByTestId("wizard-incidence-default")).toBeTruthy();
  });

  it("normaliza IBGE de incidencia para digitos", () => {
    const onPatchDetails = vi.fn();
    render(
      <ServicoTab
        {...makeProps({
          fields: { ...defaultServicoFormFields(), incidence_ibge_override: true },
          onPatchDetails,
        })}
      />,
    );
    fireEvent.change(screen.getByTestId("wizard-incidence-ibge"), {
      target: { value: "35.041-07x" },
    });
    expect(onPatchDetails).toHaveBeenCalledWith({ incidence_ibge_code: "3504107" });
  });

  it("marca imunidade/exportacao Sim", () => {
    const onPatchDetails = vi.fn();
    render(<ServicoTab {...makeProps({ onPatchDetails })} />);
    fireEvent.click(screen.getByTestId("wizard-tax-exception-sim"));
    expect(onPatchDetails).toHaveBeenCalledWith({ service_tax_exception: true });
  });

  it("propaga descricao via onPatchCore", () => {
    const onPatchCore = vi.fn();
    render(<ServicoTab {...makeProps({ onPatchCore })} />);
    fireEvent.change(screen.getByTestId("wizard-description"), {
      target: { value: "Servico de consultoria" },
    });
    expect(onPatchCore).toHaveBeenCalledWith({
      description: "Servico de consultoria",
    });
  });
});
