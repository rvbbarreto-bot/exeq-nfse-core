import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PessoasTab, type PessoasTabProps } from "../src/components/molecules/PessoasTab/PessoasTab.js";
import {
  defaultIntermediarioFields,
  defaultTomadorPersonFields,
} from "../src/lib/pessoas-form.js";
import { defaultTomadorFields } from "../src/lib/tomador-form.js";

function makeProps(overrides?: Partial<PessoasTabProps>): PessoasTabProps {
  return {
    providerOptions: [{ value: "p1", label: "Prestador 1" }],
    customerOptions: [{ value: "c1", label: "Cliente 1" }],
    selectedProvider: undefined,
    providerId: "",
    customerId: "",
    ibgeCode: "3504107",
    municipioLabel: "Atibaia",
    tomadorAddress: defaultTomadorFields(),
    tomadorPerson: defaultTomadorPersonFields(),
    intermediario: defaultIntermediarioFields(),
    onSelectProvider: vi.fn(),
    onSelectCustomer: vi.fn(),
    onPatchTomadorAddress: vi.fn(),
    onPatchTomadorPerson: vi.fn(),
    onPatchIntermediario: vi.fn(),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
});

describe("PessoasTab", () => {
  it("renderiza emitente e tomador sem campo Servico", () => {
    render(<PessoasTab {...makeProps()} />);
    expect(screen.getByTestId("pessoas-tab")).toBeTruthy();
    expect(screen.getByTestId("wizard-provider")).toBeTruthy();
    expect(screen.getByTestId("wizard-customer")).toBeTruthy();
    expect(screen.queryByTestId("wizard-service")).toBeNull();
    expect(screen.getByTestId("wizard-tomador-location-nao_informado")).toBeTruthy();
  });

  it("nao mostra campos avulsos com tomador nao informado", () => {
    render(<PessoasTab {...makeProps()} />);
    expect(screen.queryByTestId("wizard-tomador-avulso")).toBeNull();
  });

  it("mostra campos avulsos ao selecionar Brasil", () => {
    const onPatchTomadorPerson = vi.fn();
    render(<PessoasTab {...makeProps({ onPatchTomadorPerson })} />);
    fireEvent.click(screen.getByTestId("wizard-tomador-location-brasil"));
    expect(onPatchTomadorPerson).toHaveBeenCalledWith({ tomador_location: "brasil" });
  });

  it("renderiza campos avulsos quando location brasil", () => {
    const props = makeProps({
      tomadorPerson: { ...defaultTomadorPersonFields(), tomador_location: "brasil" },
    });
    render(<PessoasTab {...props} />);
    expect(screen.getByTestId("wizard-tomador-avulso")).toBeTruthy();
    expect(screen.getByTestId("wizard-tomador-document")).toBeTruthy();
    expect(screen.getByTestId("wizard-tomador-name")).toBeTruthy();
  });
});
