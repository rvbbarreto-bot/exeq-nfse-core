import { cn } from "../../../lib/cn.js";
import {
  WIZARD_TAB_HINTS,
  WIZARD_TAB_IDS,
  WIZARD_TAB_LABELS,
  type WizardTabId,
  type WizardTabVisualState,
} from "../../../lib/wizard-navigation.js";

export type WizardTabConfig = {
  id: WizardTabId;
  label: string;
  hint: string;
  state: WizardTabVisualState;
  disabled: boolean;
  stepNumber: number;
};

export type WizardTabsProps = {
  tabs: WizardTabConfig[];
  activeId: WizardTabId;
  onTabChange: (id: WizardTabId) => void;
};

function statusLabel(state: WizardTabVisualState): string {
  switch (state) {
    case "active":
      return "Em andamento";
    case "done":
      return "Concluída";
    case "error":
      return "Atenção";
    default:
      return "Pendente";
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
  return WIZARD_TAB_IDS.map((id, idx) => {
    let disabled = false;
    if (idx >= 1 && !formComplete.pessoas) disabled = true;
    if (idx >= 2 && !formComplete.servico) disabled = true;
    if (idx >= 3 && (!formComplete.pessoas || !formComplete.servico || amountCents <= 0)) {
      disabled = true;
    }

    return {
      id,
      label: WIZARD_TAB_LABELS[id],
      hint: WIZARD_TAB_HINTS[id],
      state: visualStates[id],
      disabled,
      stepNumber: idx + 1,
    };
  });
}

export function WizardTabs({ tabs, activeId, onTabChange }: WizardTabsProps) {
  const completedCount = tabs.filter((t) => t.state === "done").length;
  const progressPct = Math.round((completedCount / Math.max(tabs.length - 1, 1)) * 100);

  return (
    <nav aria-label="Etapas da emissão NFS-e" className="space-y-3" data-testid="wizard-stepper">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-text-secondary">
          Etapa{" "}
          <span className="font-semibold text-text-primary">
            {(tabs.findIndex((t) => t.id === activeId) + 1) || 1}
          </span>{" "}
          de {tabs.length}
        </p>
        <p className="text-xs text-text-secondary" data-testid="wizard-stepper-progress-label">
          {completedCount === 0
            ? "Nenhuma etapa concluída"
            : completedCount === 1
              ? "1 etapa concluída"
              : `${completedCount} etapas concluídas`}
        </p>
      </div>

      <div
        className="h-1.5 overflow-hidden rounded-full bg-surface-secondary"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPct}
        aria-label="Progresso do preenchimento"
        data-testid="wizard-stepper-progress"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3" role="tablist">
        {tabs.map((tab) => {
          const isActive = tab.id === activeId;
          const isDone = tab.state === "done";
          const isError = tab.state === "error";

          return (
            <li key={tab.id} role="presentation" className="min-w-0">
              <button
                type="button"
                role="tab"
                id={`wizard-tab-trigger-${tab.id}`}
                aria-selected={isActive}
                aria-controls={`wizard-panel-${tab.id}`}
                aria-current={isActive ? "step" : undefined}
                disabled={tab.disabled}
                data-testid={`wizard-tab-${tab.id}`}
                data-state={tab.state}
                className={cn(
                  "exeq-wizard-step group relative flex w-full min-w-0 flex-col items-start gap-1 rounded-exeq border px-3 py-2.5 text-left transition-all",
                  "focus-visible:outline-none focus-visible:shadow-focus",
                  "disabled:cursor-not-allowed disabled:opacity-55",
                  isActive && "exeq-wizard-step--active border-primary bg-primary/5 shadow-sm",
                  isDone && !isActive && "exeq-wizard-step--done border-success/40 bg-success-surface",
                  isError && "exeq-wizard-step--error border-error bg-error-surface",
                  !isActive &&
                    !isDone &&
                    !isError &&
                    "border-border bg-surface hover:border-primary/40 hover:bg-surface-hover",
                )}
                onClick={() => {
                  if (!tab.disabled) onTabChange(tab.id);
                }}
              >
                <span className="flex w-full items-center gap-2">
                  <span
                    className={cn(
                      "exeq-wizard-step__badge inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                      isActive && "bg-primary text-white",
                      isDone && !isActive && "bg-success text-white",
                      isError && "bg-error text-white",
                      !isActive &&
                        !isDone &&
                        !isError &&
                        "bg-surface-secondary text-text-secondary",
                    )}
                    aria-hidden
                  >
                    {isDone && !isActive ? (
                      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" aria-hidden>
                        <path
                          d="M3.5 8.5 6.5 11.5 12.5 4.5"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : (
                      tab.stepNumber
                    )}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "exeq-wizard-step__label block truncate text-sm font-semibold leading-tight",
                        isActive && "text-primary",
                        isDone && !isActive && "text-text-primary",
                        isError && "text-error",
                        !isActive && !isDone && !isError && "text-text-primary",
                      )}
                    >
                      {tab.label}
                    </span>
                    <span
                      className={cn(
                        "exeq-wizard-step__hint mt-0.5 block truncate text-xs leading-tight",
                        isActive ? "text-primary/80" : "text-text-secondary",
                      )}
                    >
                      {tab.hint}
                    </span>
                  </span>
                </span>

                <span
                  className={cn(
                    "exeq-wizard-step__status pl-9 text-[11px] font-medium uppercase tracking-wide",
                    isActive && "text-primary",
                    isDone && !isActive && "text-success",
                    isError && "text-error",
                    !isActive && !isDone && !isError && "text-text-secondary",
                  )}
                  data-testid={`wizard-tab-status-${tab.id}`}
                >
                  {statusLabel(tab.state)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
