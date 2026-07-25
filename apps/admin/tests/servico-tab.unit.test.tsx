import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  ServicoTab,
  type ServicoTabProps,
} from "../src/components/molecules/ServicoTab/ServicoTab.js";
import { defaultServicoFormFields } from "../src/lib/servico-form.js";

vi.mock("../src/lib/auth.js", () => ({
  getToken: () => "test-token",
}));

vi.mock("../src/api/client.js", () => ({
  api: {
    searchNationalServices: vi.fn(async () => ({
      items: [
        {
          codigo: "01.07.01",
          grupo: "Servicos de Informatica",
          subgrupo: "Suporte tecnico",
          descricao: "Suporte tecnico em informatica.",
        },
      ],
    })),
    searchNbs: vi.fn(async () => ({
      items: [{ codigo: "1.0101.11.00", descricao: "Construcao residencial" }],
    })),
  },
}));

function makeProps(overrides?: Partial<ServicoTabProps>): ServicoTabProps {
  return {
    municipioOptions: [
      { value: "3504107", label: "Atibaia" },
      { value: "3547809", label: "Santo André" },
    ],
    ibgeCode: "3504107",
    competenceDate: "2026-07-01",
    description: "",
    tenantServices: [
      { id: "svc-107", service_code: "1.07" },
      { id: "svc-101", service_code: "1.01" },
    ],
    fields: defaultServicoFormFields(),
    onPatchCore: vi.fn(),
    onPatchDetails: vi.fn(),
    onResolvedServiceId: vi.fn(),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
});

describe("ServicoTab", () => {
  it("renderiza CTN e NBS sem bloco de servico do tenant", () => {
    render(<ServicoTab {...makeProps()} />);
    expect(screen.getByTestId("servico-tab")).toBeTruthy();
    expect(screen.getByTestId("wizard-national-tax-code")).toBeTruthy();
    expect(screen.getByTestId("wizard-nbs")).toBeTruthy();
    expect(screen.queryByTestId("wizard-service-readonly")).toBeNull();
    expect(screen.queryByTestId("wizard-service-missing")).toBeNull();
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

  it("seleciona CTN e resolve service_id do tenant", async () => {
    const onPatchDetails = vi.fn();
    const onResolvedServiceId = vi.fn();
    render(<ServicoTab {...makeProps({ onPatchDetails, onResolvedServiceId })} />);
    fireEvent.focus(screen.getByTestId("wizard-national-tax-code"));
    fireEvent.change(screen.getByTestId("wizard-national-tax-code"), {
      target: { value: "01.07" },
    });
    await waitFor(() => expect(screen.getByTestId("wizard-national-tax-code-list")).toBeTruthy(), {
      timeout: 2000,
    });
    fireEvent.click(screen.getByTestId("wizard-national-tax-code-option-01.07.01"));
    expect(onPatchDetails).toHaveBeenCalledWith(
      expect.objectContaining({
        codigo_tributacao_nacional: "01.07.01",
      }),
    );
    expect(onResolvedServiceId).toHaveBeenCalledWith("svc-107");
  });

  it("alerta quando CTN nao mapeia servico do tenant", () => {
    render(
      <ServicoTab
        {...makeProps({
          tenantServices: [{ id: "svc-101", service_code: "1.01" }],
          fields: {
            ...defaultServicoFormFields(),
            codigo_tributacao_nacional: "01.07.01",
            codigo_tributacao_nacional_descricao: "Suporte",
            codigo_tributacao_nacional_grupo: "TI",
            codigo_tributacao_nacional_subgrupo: "Suporte",
          },
        })}
      />,
    );
    expect(screen.getByTestId("wizard-national-service-unmapped")).toBeTruthy();
  });
});
