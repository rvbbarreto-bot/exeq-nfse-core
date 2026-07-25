import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  buildWizardTabConfigs,
  WizardTabs,
  type WizardTabConfig,
} from "../src/components/organisms/NFSeWizard/WizardTabs.js";

describe("buildWizardTabConfigs", () => {
  it("desabilita abas posteriores quando pessoas incompleta", () => {
    const tabs = buildWizardTabConfigs(
      {
        pessoas: "active",
        servico: "pending",
        valores: "pending",
        emitir: "pending",
      },
      { pessoas: false, servico: false, valores: false },
      0,
    );
    expect(tabs.find((t) => t.id === "servico")?.disabled).toBe(true);
    expect(tabs.find((t) => t.id === "pessoas")?.state).toBe("active");
    expect(tabs.find((t) => t.id === "pessoas")?.hint).toMatch(/tomador/i);
  });

  it("habilita servico quando pessoas completa", () => {
    const tabs = buildWizardTabConfigs(
      {
        pessoas: "done",
        servico: "active",
        valores: "pending",
        emitir: "pending",
      },
      { pessoas: true, servico: false, valores: false },
      0,
    );
    expect(tabs.find((t) => t.id === "servico")?.disabled).toBe(false);
    expect(tabs.find((t) => t.id === "pessoas")?.state).toBe("done");
  });
});

describe("WizardTabs", () => {
  afterEach(() => {
    cleanup();
  });

  const tabs: WizardTabConfig[] = [
    {
      id: "pessoas",
      label: "Pessoas",
      hint: "Emitente e tomador",
      state: "active",
      disabled: false,
      stepNumber: 1,
    },
    {
      id: "servico",
      label: "Serviço",
      hint: "Local e tributação",
      state: "pending",
      disabled: true,
      stepNumber: 2,
    },
    {
      id: "valores",
      label: "Valores",
      hint: "Valor e impostos",
      state: "pending",
      disabled: true,
      stepNumber: 3,
    },
    {
      id: "emitir",
      label: "Emitir",
      hint: "Revisar e enviar",
      state: "pending",
      disabled: true,
      stepNumber: 4,
    },
  ];

  it("renderiza stepper com 4 etapas e progresso", () => {
    render(<WizardTabs tabs={tabs} activeId="pessoas" onTabChange={() => {}} />);
    expect(screen.getByTestId("wizard-stepper")).toBeTruthy();
    expect(screen.getByTestId("wizard-tab-pessoas")).toBeTruthy();
    expect(screen.getByTestId("wizard-tab-servico")).toBeTruthy();
    expect(screen.getByTestId("wizard-tab-valores")).toBeTruthy();
    expect(screen.getByTestId("wizard-tab-emitir")).toBeTruthy();
    expect(screen.getByTestId("wizard-stepper-progress")).toBeTruthy();
  });

  it("sinaliza etapa concluida com status legivel", () => {
    const doneTabs: WizardTabConfig[] = [
      {
        id: "pessoas",
        label: "Pessoas",
        hint: "Emitente e tomador",
        state: "done",
        disabled: false,
        stepNumber: 1,
      },
      {
        id: "servico",
        label: "Serviço",
        hint: "Local e tributação",
        state: "active",
        disabled: false,
        stepNumber: 2,
      },
      tabs[2]!,
      tabs[3]!,
    ];
    render(<WizardTabs tabs={doneTabs} activeId="servico" onTabChange={() => {}} />);
    expect(screen.getByTestId("wizard-tab-status-pessoas").textContent).toMatch(/conclu/i);
    expect(screen.getByTestId("wizard-tab-status-servico").textContent).toMatch(/andamento/i);
    expect(screen.getByTestId("wizard-tab-pessoas").getAttribute("data-state")).toBe("done");
    expect(screen.getByText("Pessoas")).toBeTruthy();
  });

  it("chama onTabChange ao clicar aba habilitada", () => {
    const onTabChange = vi.fn();
    const enabledTabs: WizardTabConfig[] = [
      {
        id: "pessoas",
        label: "Pessoas",
        hint: "Emitente e tomador",
        state: "done",
        disabled: false,
        stepNumber: 1,
      },
      {
        id: "servico",
        label: "Serviço",
        hint: "Local e tributação",
        state: "active",
        disabled: false,
        stepNumber: 2,
      },
      tabs[2]!,
      tabs[3]!,
    ];
    render(<WizardTabs tabs={enabledTabs} activeId="servico" onTabChange={onTabChange} />);
    fireEvent.click(screen.getByTestId("wizard-tab-pessoas"));
    expect(onTabChange).toHaveBeenCalledWith("pessoas");
  });

  it("nao dispara onTabChange em aba desabilitada", () => {
    const onTabChange = vi.fn();
    render(<WizardTabs tabs={tabs} activeId="pessoas" onTabChange={onTabChange} />);
    fireEvent.click(screen.getByTestId("wizard-tab-servico"));
    expect(onTabChange).not.toHaveBeenCalled();
  });
});
