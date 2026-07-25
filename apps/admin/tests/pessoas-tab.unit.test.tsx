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
    serviceOptions: [{ value: "s1", label: "1.01 — Servico" }],
    selectedProvider: undefined,
    providerId: "",
    customerId: "",
    serviceId: "",
    ibgeCode: "3504107",
    municipioLabel: "Atibaia",
    tomadorAddress: defaultTomadorFields(),
    tomadorPerson: defaultTomadorPersonFields(),
    intermediario: defaultIntermediarioFields(),
    onSelectProvider: vi.fn(),
    onSelectCustomer: vi.fn(),
    onSelectService: vi.fn(),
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
  it("renderiza blocos emitente, tomador e intermediario", () => {
    render(<PessoasTab {...makeProps()} />);
    expect(screen.getByTestId("pessoas-tab")).toBeTruthy();
    expect(screen.getByTestId("wizard-provider")).toBeTruthy();
    expect(screen.getByTestId("wizard-customer")).toBeTruthy();
    expect(screen.getByTestId("wizard-service")).toBeTruthy();
    expect(screen.getByTestId("wizard-tomador-location-nao_informado")).toBeTruthy();
    expect(screen.getByTestId("wizard-intermediario-location-nao_informado")).toBeTruthy();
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
    expect(screen.getByTestId("wizard-tomador-phone")).toBeTruthy();
    expect(screen.queryByTestId("wizard-tomador-exterior")).toBeNull();
  });

  it("renderiza campos de pais quando location exterior", () => {
    const props = makeProps({
      tomadorPerson: { ...defaultTomadorPersonFields(), tomador_location: "exterior" },
    });
    render(<PessoasTab {...props} />);
    expect(screen.getByTestId("wizard-tomador-exterior")).toBeTruthy();
    expect(screen.getByTestId("wizard-tomador-country")).toBeTruthy();
  });

  it("aplica mascara de documento no tomador avulso", () => {
    const onPatchTomadorPerson = vi.fn();
    const props = makeProps({
      tomadorPerson: { ...defaultTomadorPersonFields(), tomador_location: "brasil" },
      onPatchTomadorPerson,
    });
    render(<PessoasTab {...props} />);
    fireEvent.change(screen.getByTestId("wizard-tomador-document"), {
      target: { value: "11444777000161" },
    });
    expect(onPatchTomadorPerson).toHaveBeenCalledWith({
      tomador_document: "11.444.777/0001-61",
    });
  });

  it("renderiza campos do intermediario quando location brasil", () => {
    const props = makeProps({
      intermediario: {
        ...defaultIntermediarioFields(),
        intermediario_location: "brasil",
      },
    });
    render(<PessoasTab {...props} />);
    expect(screen.getByTestId("wizard-intermediario-fields")).toBeTruthy();
    expect(screen.getByTestId("wizard-intermediario-document")).toBeTruthy();
    expect(screen.queryByTestId("wizard-intermediario-country")).toBeNull();
  });

  it("intermediario exterior exibe campo pais", () => {
    const props = makeProps({
      intermediario: {
        ...defaultIntermediarioFields(),
        intermediario_location: "exterior",
      },
    });
    render(<PessoasTab {...props} />);
    expect(screen.getByTestId("wizard-intermediario-country")).toBeTruthy();
  });

  it("exibe info do prestador selecionado", () => {
    const props = makeProps({
      providerId: "p1",
      selectedProvider: {
        id: "p1",
        document: "37229907000137",
        legal_name: "Prestador 1",
        tax_regime: "simples_nacional",
        municipal_registration: "12345",
        is_active: true,
      },
    });
    render(<PessoasTab {...props} />);
    expect(screen.getByTestId("wizard-provider-info")).toBeTruthy();
    expect(screen.getByText("simples_nacional")).toBeTruthy();
  });
});
