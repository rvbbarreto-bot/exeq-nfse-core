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
    expect(tabs.find((t) => t.id === "pessoas")?.errorCount).toBe(1);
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
  });
});

describe("WizardTabs", () => {
  afterEach(() => {
    cleanup();
  });

  const tabs: WizardTabConfig[] = [
    { id: "pessoas", label: "Pessoas", state: "active", disabled: false },
    { id: "servico", label: "Serviço", state: "pending", disabled: true },
    { id: "valores", label: "Valores", state: "pending", disabled: true },
    { id: "emitir", label: "Emitir NFS-e", state: "pending", disabled: true },
  ];

  it("renderiza 4 abas com data-testid", () => {
    render(<WizardTabs tabs={tabs} activeId="pessoas" onTabChange={() => {}} />);
    expect(screen.getByTestId("wizard-tab-pessoas")).toBeTruthy();
    expect(screen.getByTestId("wizard-tab-servico")).toBeTruthy();
    expect(screen.getByTestId("wizard-tab-valores")).toBeTruthy();
    expect(screen.getByTestId("wizard-tab-emitir")).toBeTruthy();
  });

  it("chama onTabChange ao clicar aba habilitada", () => {
    const onTabChange = vi.fn();
    const enabledTabs: WizardTabConfig[] = [
      { id: "pessoas", label: "Pessoas", state: "done", disabled: false },
      { id: "servico", label: "Serviço", state: "active", disabled: false },
      { id: "valores", label: "Valores", state: "pending", disabled: true },
      { id: "emitir", label: "Emitir NFS-e", state: "pending", disabled: true },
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
