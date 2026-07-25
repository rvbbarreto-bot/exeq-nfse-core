import { z } from "zod";

/** Operação tributária do ISSQN (layout Nacional / ABRASF). */
export const issqnOperationSchema = z.enum([
  "tributavel",
  "isenta",
  "imune",
  "exportacao",
  "nao_incidencia",
]);

export type IssqnOperation = z.infer<typeof issqnOperationSchema>;

/**
 * Tributação municipal (ISSQN) na emissão.
 * Campos informativos na v1 — cálculo automático de PIS/COFINS/IRRF é épico separado.
 */
export const municipalTaxDetailsSchema = z.object({
  issqn_operation: issqnOperationSchema.optional(),
  /** Regime especial de tributação (catálogo por município; texto livre na v1). */
  special_tax_regime: z.string().min(1).max(120).optional(),
  exigibility_suspended: z.boolean().optional(),
  issqn_withheld: z.boolean().optional(),
  municipal_benefit: z.boolean().optional(),
  base_reduction_applied: z.boolean().optional(),
});

export type MunicipalTaxDetails = z.infer<typeof municipalTaxDetailsSchema>;

/**
 * Tributação federal na emissão (informativo — usuário digita valores).
 */
export const federalTaxDetailsSchema = z.object({
  /** Situação tributária PIS/COFINS (texto/código livre na v1). */
  pis_cofins_situation: z.string().min(1).max(120).optional(),
  /** Tipo de retenção PIS/COFINS/CSLL. */
  pis_cofins_csll_withholding_type: z.string().min(1).max(120).optional(),
  irrf_cents: z.number().int().nonnegative().optional(),
  social_contributions_withheld_cents: z.number().int().nonnegative().optional(),
  social_security_withheld_cents: z.number().int().nonnegative().optional(),
});

export type FederalTaxDetails = z.infer<typeof federalTaxDetailsSchema>;

/** Descontos e valor do intermediário. */
export const valuesDetailsSchema = z.object({
  intermediary_amount_cents: z.number().int().nonnegative().optional(),
  unconditioned_discount_cents: z.number().int().nonnegative().optional(),
  conditioned_discount_cents: z.number().int().nonnegative().optional(),
});

export type ValuesDetails = z.infer<typeof valuesDetailsSchema>;

/** Forma de tratar tributos aproximados (Simples Nacional). */
export const approxTaxStrategySchema = z.enum([
  "per_invoice_amount",
  "percentage_config",
  "simples_nacional_rate",
]);

export type ApproxTaxStrategy = z.infer<typeof approxTaxStrategySchema>;
