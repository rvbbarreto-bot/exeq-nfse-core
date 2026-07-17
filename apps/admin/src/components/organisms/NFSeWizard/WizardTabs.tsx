import { cn } from "../../../lib/cn.js";
import {
  WIZARD_TAB_IDS,
  WIZARD_TAB_LABELS,
  type WizardTabId,
  type WizardTabVisualState,
} from "../../../lib/wizard-navigation.js";

export type WizardTabConfig = {
  id: WizardTabId;
  label: string;
  state: WizardTabVisualState;
  disabled: boolean;
  errorCount?: number;
};

export type WizardTabsProps = {
  tabs: WizardTabConfig[];
  activeId: WizardTabId;
  onTabChange: (id: WizardTabId) => void;
};

function stateClass(state: WizardTabVisualState): string {
  switch (state) {
    case "active":
      return "exeq-wizard-step--active";
    case "done":
      return "exeq-wizard-step--done";
    case "error":
      return "exeq-wizard-step--error";
    default:
      return "";
  }
}

export function buildWizardTabConfigs(
  visualStates: Record<WizardTabId, WizardTabVisualState>,
  formComplete: {
    pessoas: boolean;
    servico: boolean;
    valores: boolean;
  },
  amountCents: number,
): WizardTabConfig[] {
  return WIZARD_TAB_IDS.map((id) => {
    const idx = WIZARD_TAB_IDS.indexOf(id);
    let disabled = false;
    if (idx >= 1 && !formComplete.pessoas) disabled = true;
    if (idx >= 2 && !formComplete.servico) disabled = true;
    if (idx >= 3 && (!formComplete.pessoas || !formComplete.servico || amountCents <= 0)) {
      disabled = true;
    }

    let errorCount = 0;
    if (id === "pessoas" && !formComplete.pessoas) errorCount = 1;
    if (id === "servico" && formComplete.pessoas && !formComplete.servico) errorCount = 1;
    if (id === "valores" && formComplete.servico && amountCents <= 0) errorCount = 1;

    return {
      id,
      label: WIZARD_TAB_LABELS[id],
      state: visualStates[id],
      disabled,
      errorCount: errorCount > 0 ? errorCount : undefined,
    };
  });
}

export function WizardTabs({ tabs, activeId, onTabChange }: WizardTabsProps) {
  return (
    <nav aria-label="Etapas da emissao NFS-e">
      <ol className="flex flex-wrap gap-2 border-b border-border pb-4 sm:gap-4" role="tablist">
        {tabs.map((tab, idx) => (
          <li key={tab.id} role="presentation">
            <button
              type="button"
              role="tab"
              id={`wizard-tab-trigger-${tab.id}`}
              aria-selected={tab.id === activeId}
              aria-controls={`wizard-panel-${tab.id}`}
              disabled={tab.disabled}
              data-testid={`wizard-tab-${tab.id}`}
              className={cn(
                "exeq-wizard-step rounded-exeq px-2 py-1 transition-colors",
                "hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50",
                stateClass(tab.state),
              )}
              onClick={() => {
                if (!tab.disabled) onTabChange(tab.id);
              }}
            >
              <span className="font-mono text-xs">{idx + 1}.</span>
              <span>{tab.label}</span>
              {tab.errorCount != null && tab.errorCount > 0 && (
                <span
                  className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-error px-1 text-xs text-white"
                  aria-label={`${tab.errorCount} pendencia(s)`}
                >
                  {tab.errorCount}
                </span>
              )}
              {tab.state === "done" && tab.errorCount == null && (
                <span className="text-success" aria-hidden>
                  ✓
                </span>
              )}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
