import {
  approxTaxStrategySchema,
  federalTaxDetailsSchema,
  municipalTaxDetailsSchema,
  valuesDetailsSchema,
  type ApproxTaxStrategy,
  type FederalTaxDetails,
  type IssqnOperation,
  type MunicipalTaxDetails,
  type ValuesDetails,
} from "@exeq/shared";
import { parseCurrencyInputToCents } from "./masks.js";

export const ISSQN_OPERATION_OPTIONS: { value: IssqnOperation; label: string }[] = [
  { value: "tributavel", label: "Tributável" },
  { value: "isenta", label: "Isenta" },
  { value: "imune", label: "Imune" },
  { value: "exportacao", label: "Exportação" },
  { value: "nao_incidencia", label: "Não incidência" },
];

export const SPECIAL_TAX_REGIME_OPTIONS = [
  { value: "nenhum", label: "Nenhum" },
  { value: "microempresa_municipal", label: "Microempresa municipal" },
  { value: "estimativa", label: "Estimativa" },
  { value: "sociedade_profissionais", label: "Sociedade de profissionais" },
  { value: "cooperativa", label: "Cooperativa" },
  { value: "outro", label: "Outro" },
] as const;

export const PIS_COFINS_SITUATION_OPTIONS = [
  { value: "01", label: "01 — Operação tributável (alíquota básica)" },
  { value: "06", label: "06 — Operação tributável (alíquota zero)" },
  { value: "07", label: "07 — Operação isenta" },
  { value: "08", label: "08 — Operação sem incidência" },
  { value: "09", label: "09 — Operação com suspensão" },
  { value: "49", label: "49 — Outras operações de saída" },
] as const;

export const WITHHOLDING_TYPE_OPTIONS = [
  { value: "nenhuma", label: "Nenhuma retenção" },
  { value: "pis_cofins_csll", label: "PIS/COFINS/CSLL" },
  { value: "somente_pis_cofins", label: "Somente PIS/COFINS" },
  { value: "somente_csll", label: "Somente CSLL" },
] as const;

export const APPROX_TAX_STRATEGY_OPTIONS: { value: ApproxTaxStrategy; label: string }[] = [
  { value: "per_invoice_amount", label: "Preencher valor aproximado por NFS-e" },
  { value: "percentage_config", label: "Configurar percentuais" },
  { value: "simples_nacional_rate", label: "Informar alíquota do Simples Nacional" },
];

export type ValoresFormFields = {
  intermediary_amount_display: string;
  unconditioned_discount_display: string;
  conditioned_discount_display: string;
  issqn_operation: IssqnOperation | "";
  special_tax_regime: string;
  exigibility_suspended: boolean | null;
  issqn_withheld: boolean | null;
  municipal_benefit: boolean | null;
  /** Piloto: maioria dos municípios não permite redução — UI bloqueia edição. */
  base_reduction_available: boolean;
  base_reduction_applied: boolean;
  pis_cofins_situation: string;
  pis_cofins_csll_withholding_type: string;
  irrf_display: string;
  social_contributions_display: string;
  social_security_display: string;
  approx_tax_strategy: ApproxTaxStrategy | "";
  simples_nacional_rate_display: string;
};

export const defaultValoresFormFields = (): ValoresFormFields => ({
  intermediary_amount_display: "",
  unconditioned_discount_display: "",
  conditioned_discount_display: "",
  issqn_operation: "tributavel",
  special_tax_regime: "nenhum",
  exigibility_suspended: false,
  issqn_withheld: false,
  municipal_benefit: false,
  base_reduction_available: false,
  base_reduction_applied: false,
  pis_cofins_situation: "01",
  pis_cofins_csll_withholding_type: "nenhuma",
  irrf_display: "",
  social_contributions_display: "",
  social_security_display: "",
  approx_tax_strategy: "per_invoice_amount",
  simples_nacional_rate_display: "",
});

export type ValoresValidationResult =
  | {
      ok: true;
      values_details?: ValuesDetails;
      municipal_tax_details?: MunicipalTaxDetails;
      federal_tax_details?: FederalTaxDetails;
      approx_tax_strategy?: ApproxTaxStrategy;
      simples_nacional_rate?: number;
    }
  | { ok: false; message: string; field?: string };

/** Converte input de moeda opcional: vazio = 0; rejeita negativo via parse. */
export function parseOptionalCurrencyCents(display: string): number {
  const trimmed = display.trim();
  if (!trimmed) return 0;
  return parseCurrencyInputToCents(trimmed);
}

function parseRatePercent(display: string): number | null {
  const normalized = display.replace("%", "").replace(",", ".").trim();
  if (!normalized) return null;
  const num = Number.parseFloat(normalized);
  if (!Number.isFinite(num)) return null;
  return num;
}

/**
 * Valida aba Valores — valor do serviço + tributação municipal/federal.
 * Cenários de exceção: valor zerado, descontos > valor, radios sem resposta,
 * alíquota Simples inválida, retenções negativas (via parse).
 */
export function validateValoresFields(
  amountCents: number,
  fields: ValoresFormFields,
): ValoresValidationResult {
  if (amountCents <= 0) {
    return {
      ok: false,
      message: "Informe o valor do serviço (maior que zero).",
      field: "amount_display",
    };
  }

  const intermediary = parseOptionalCurrencyCents(fields.intermediary_amount_display);
  const unconditioned = parseOptionalCurrencyCents(fields.unconditioned_discount_display);
  const conditioned = parseOptionalCurrencyCents(fields.conditioned_discount_display);

  if (intermediary > amountCents) {
    return {
      ok: false,
      message: "Valor do intermediário não pode ser maior que o valor do serviço.",
      field: "intermediary_amount_display",
    };
  }

  if (unconditioned + conditioned > amountCents) {
    return {
      ok: false,
      message: "Soma dos descontos não pode exceder o valor do serviço.",
      field: "unconditioned_discount_display",
    };
  }

  if (!fields.issqn_operation) {
    return {
      ok: false,
      message: "Selecione a tributação do ISSQN.",
      field: "issqn_operation",
    };
  }

  if (!fields.special_tax_regime.trim()) {
    return {
      ok: false,
      message: "Selecione o regime especial de tributação.",
      field: "special_tax_regime",
    };
  }

  if (fields.exigibility_suspended === null) {
    return {
      ok: false,
      message: "Informe se a exigibilidade do ISSQN está suspensa.",
      field: "exigibility_suspended",
    };
  }
  if (fields.issqn_withheld === null) {
    return {
      ok: false,
      message: "Informe se há retenção do ISSQN pelo tomador/intermediário.",
      field: "issqn_withheld",
    };
  }
  if (fields.municipal_benefit === null) {
    return {
      ok: false,
      message: "Informe se há benefício municipal.",
      field: "municipal_benefit",
    };
  }

  if (!fields.pis_cofins_situation.trim()) {
    return {
      ok: false,
      message: "Selecione a situação tributária PIS/COFINS.",
      field: "pis_cofins_situation",
    };
  }
  if (!fields.pis_cofins_csll_withholding_type.trim()) {
    return {
      ok: false,
      message: "Selecione o tipo de retenção PIS/COFINS/CSLL.",
      field: "pis_cofins_csll_withholding_type",
    };
  }

  if (!fields.approx_tax_strategy) {
    return {
      ok: false,
      message: "Selecione a forma de tratar tributos aproximados.",
      field: "approx_tax_strategy",
    };
  }

  const strategyParsed = approxTaxStrategySchema.safeParse(fields.approx_tax_strategy);
  if (!strategyParsed.success) {
    return {
      ok: false,
      message: "Estratégia de tributos aproximados inválida.",
      field: "approx_tax_strategy",
    };
  }

  let simplesRate: number | undefined;
  if (fields.approx_tax_strategy === "simples_nacional_rate") {
    const rate = parseRatePercent(fields.simples_nacional_rate_display);
    if (rate === null) {
      return {
        ok: false,
        message: "Informe a alíquota do Simples Nacional (%).",
        field: "simples_nacional_rate_display",
      };
    }
    if (rate < 0 || rate > 100) {
      return {
        ok: false,
        message: "Alíquota do Simples Nacional deve estar entre 0 e 100%.",
        field: "simples_nacional_rate_display",
      };
    }
    simplesRate = rate;
  }

  const irrf = parseOptionalCurrencyCents(fields.irrf_display);
  const socialContrib = parseOptionalCurrencyCents(fields.social_contributions_display);
  const socialSecurity = parseOptionalCurrencyCents(fields.social_security_display);

  const municipalCandidate: MunicipalTaxDetails = {
    issqn_operation: fields.issqn_operation,
    special_tax_regime: fields.special_tax_regime.trim(),
    exigibility_suspended: fields.exigibility_suspended,
    issqn_withheld: fields.issqn_withheld,
    municipal_benefit: fields.municipal_benefit,
    base_reduction_applied: fields.base_reduction_available
      ? fields.base_reduction_applied
      : false,
  };

  const municipalParsed = municipalTaxDetailsSchema.safeParse(municipalCandidate);
  if (!municipalParsed.success) {
    return {
      ok: false,
      message: municipalParsed.error.issues[0]?.message ?? "Tributação municipal inválida.",
      field: "issqn_operation",
    };
  }

  const federalCandidate: FederalTaxDetails = {
    pis_cofins_situation: fields.pis_cofins_situation.trim(),
    pis_cofins_csll_withholding_type: fields.pis_cofins_csll_withholding_type.trim(),
    irrf_cents: irrf || undefined,
    social_contributions_withheld_cents: socialContrib || undefined,
    social_security_withheld_cents: socialSecurity || undefined,
  };

  const federalParsed = federalTaxDetailsSchema.safeParse(federalCandidate);
  if (!federalParsed.success) {
    return {
      ok: false,
      message: federalParsed.error.issues[0]?.message ?? "Tributação federal inválida.",
    };
  }

  const valuesCandidate: ValuesDetails = {
    intermediary_amount_cents: intermediary || undefined,
    unconditioned_discount_cents: unconditioned || undefined,
    conditioned_discount_cents: conditioned || undefined,
  };

  const valuesParsed = valuesDetailsSchema.safeParse(valuesCandidate);
  if (!valuesParsed.success) {
    return {
      ok: false,
      message: valuesParsed.error.issues[0]?.message ?? "Valores/descontos inválidos.",
    };
  }

  return {
    ok: true,
    values_details: valuesParsed.data,
    municipal_tax_details: municipalParsed.data,
    federal_tax_details: federalParsed.data,
    approx_tax_strategy: strategyParsed.data,
    simples_nacional_rate: simplesRate,
  };
}

/** Valor líquido estimado (serviço − descontos − retenções informadas). */
export function estimateNetAmountCents(
  amountCents: number,
  fields: ValoresFormFields,
): number {
  const discounts =
    parseOptionalCurrencyCents(fields.unconditioned_discount_display) +
    parseOptionalCurrencyCents(fields.conditioned_discount_display);
  const withholdings =
    parseOptionalCurrencyCents(fields.irrf_display) +
    parseOptionalCurrencyCents(fields.social_contributions_display) +
    parseOptionalCurrencyCents(fields.social_security_display);
  return Math.max(0, amountCents - discounts - withholdings);
}
