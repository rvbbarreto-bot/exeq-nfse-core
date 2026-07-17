import type { NFSeWizardForm } from "./nfse-wizard-form.js";

export const WIZARD_TAB_IDS = ["pessoas", "servico", "valores", "emitir"] as const;

export type WizardTabId = (typeof WIZARD_TAB_IDS)[number];

export const WIZARD_TAB_LABELS: Record<WizardTabId, string> = {
  pessoas: "Pessoas",
  servico: "Serviço",
  valores: "Valores",
  emitir: "Emitir",
};

/** Texto de apoio sob o rótulo — facilita orientação no stepper. */
export const WIZARD_TAB_HINTS: Record<WizardTabId, string> = {
  pessoas: "Emitente e tomador",
  servico: "Local e tributação",
  valores: "Valor e impostos",
  emitir: "Revisar e enviar",
};

export type WizardTabVisualState = "pending" | "active" | "done" | "error";

export function isWizardTabId(value: string): value is WizardTabId {
  return (WIZARD_TAB_IDS as readonly string[]).includes(value);
}

/** Migra rascunhos legados (step 0–4) para a aba correspondente. */
export function mapLegacyStepToTab(step: number): WizardTabId {
  if (step <= 0) return "pessoas";
  if (step === 1) return "servico";
  if (step === 2) return "pessoas";
  return "emitir";
}

export function resolveActiveTab(input: {
  activeTab?: string;
  step?: number;
}): WizardTabId {
  if (input.activeTab && isWizardTabId(input.activeTab)) return input.activeTab;
  if (typeof input.step === "number") return mapLegacyStepToTab(input.step);
  return "pessoas";
}

export function tabIndex(tab: WizardTabId): number {
  return WIZARD_TAB_IDS.indexOf(tab);
}

export function isPessoasTabComplete(
  form: Pick<NFSeWizardForm, "provider_id" | "customer_id">,
): boolean {
  return Boolean(form.provider_id && form.customer_id);
}

export function isServicoTabComplete(
  form: Pick<
    NFSeWizardForm,
    "ibge_code" | "competence_date" | "description" | "service_id" | "servico"
  >,
): boolean {
  return Boolean(
    form.ibge_code &&
      form.competence_date &&
      form.description.trim().length >= 2 &&
      form.servico.codigo_tributacao_nacional.trim() &&
      form.service_id,
  );
}

export function isValoresTabComplete(amountCents: number): boolean {
  return amountCents > 0;
}

/** Aba anterior válida — regra de navegação do Emissor Nacional. */
export function isTabReachable(
  target: WizardTabId,
  form: NFSeWizardForm,
  amountCents: number,
): boolean {
  const idx = tabIndex(target);
  if (idx <= 0) return true;
  if (idx >= 1 && !isPessoasTabComplete(form)) return false;
  if (idx >= 2 && !isServicoTabComplete(form)) return false;
  if (idx >= 3 && !isValoresTabComplete(amountCents)) return false;
  return true;
}

export function computeTabVisualStates(
  activeTab: WizardTabId,
  form: NFSeWizardForm,
  amountCents: number,
  options?: { emitirHasError?: boolean },
): Record<WizardTabId, WizardTabVisualState> {
  const complete = {
    pessoas: isPessoasTabComplete(form),
    servico: isServicoTabComplete(form),
    valores: isValoresTabComplete(amountCents),
    emitir: false as boolean,
  };

  const states = {} as Record<WizardTabId, WizardTabVisualState>;
  for (const id of WIZARD_TAB_IDS) {
    if (id === activeTab) {
      states[id] = "active";
    } else if (id === "emitir" && options?.emitirHasError) {
      states[id] = "error";
    } else if (complete[id]) {
      states[id] = "done";
    } else {
      states[id] = "pending";
    }
  }
  return states;
}

export function countTabErrors(
  tab: WizardTabId,
  form: NFSeWizardForm,
  amountCents: number,
): number {
  if (tab === "pessoas" && !isPessoasTabComplete(form)) return 1;
  if (tab === "servico" && !isServicoTabComplete(form)) return 1;
  if (tab === "valores" && !isValoresTabComplete(amountCents)) return 1;
  return 0;
}
