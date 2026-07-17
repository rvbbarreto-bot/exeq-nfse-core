import { z } from "zod";
import { emitIntermediarySchema, personLocationSchema } from "./emit-intermediary.js";
import { emitServiceDetailsSchema } from "./emit-service-details.js";
import {
  approxTaxStrategySchema,
  federalTaxDetailsSchema,
  municipalTaxDetailsSchema,
  valuesDetailsSchema,
} from "./emit-tax-details.js";
import { emitTomadorSchema } from "./emit-tomador.js";

export const nfIssueStatusSchema = z.enum([
  "draft",
  "pending_tax",
  "queued",
  "submitting",
  "polling",
  "authorized",
  "rejected",
  "cancelled",
  "failed",
]);

export type NfIssueStatus = z.infer<typeof nfIssueStatusSchema>;

const TRANSITIONS: Record<NfIssueStatus, NfIssueStatus[]> = {
  draft: ["pending_tax", "failed"],
  pending_tax: ["queued", "rejected", "failed"],
  queued: ["submitting", "failed"],
  submitting: ["polling", "rejected", "failed"],
  polling: ["authorized", "rejected", "failed"],
  authorized: ["cancelled"],
  rejected: [],
  cancelled: [],
  failed: ["queued"],
};

export class InvalidNfIssueTransitionError extends Error {
  constructor(
    readonly from: NfIssueStatus,
    readonly to: NfIssueStatus,
  ) {
    super(`INVALID_NF_ISSUE_TRANSITION:${from}->${to}`);
    this.name = "InvalidNfIssueTransitionError";
  }
}

export function canTransitionNfIssue(from: NfIssueStatus, to: NfIssueStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertNfIssueTransition(from: NfIssueStatus, to: NfIssueStatus): void {
  if (!canTransitionNfIssue(from, to)) {
    throw new InvalidNfIssueTransitionError(from, to);
  }
}

export function isTerminalNfIssueStatus(status: NfIssueStatus): boolean {
  return ["authorized", "rejected", "cancelled", "failed"].includes(status);
}

/** Marco operacional após autorização da prefeitura — documento disponível ao operador. */
export const NF_ISSUE_MILESTONE_NF_ISSUED = "nf_issued" as const;

export type NfIssueEventMetadata = Record<string, unknown> | null | undefined;

export function isNfIssuedMilestoneEvent(metadata: NfIssueEventMetadata): boolean {
  return metadata?.milestone === NF_ISSUE_MILESTONE_NF_ISSUED;
}

/** Emissões autorizadas ou canceladas (já emitidas) podem baixar/sincronizar PDF e XML. */
export function canAccessNfArtifacts(
  status: NfIssueStatus,
  focusRef: string | null | undefined,
): boolean {
  return Boolean(focusRef) && (status === "authorized" || status === "cancelled");
}

export const emitNfseRequestSchema = z.object({
  idempotency_key: z.string().min(8).max(128),
  provider_id: z.string().uuid(),
  customer_id: z.string().uuid(),
  service_id: z.string().uuid(),
  ibge_code: z.string().length(7).regex(/^\d{7}$/),
  competence_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount_cents: z.number().int().positive(),
  fiscal_profile_name: z.string().min(2).max(120).optional(),
  description: z.string().min(2).max(2000).optional(),
  /** Dados do tomador na emissão (CEP, CNPJ/CPF, endereço). Sobrescreve cadastro quando informado. */
  tomador: emitTomadorSchema.optional(),
  /** Localização do tomador (Emissor Nacional: não informado / Brasil / exterior). */
  tomador_location: personLocationSchema.optional(),
  /** Intermediário opcional (avulso na emissão — não persiste em cadastro na v1). */
  intermediary: emitIntermediarySchema.optional(),
  /** Detalhes do serviço (NBS, imunidade, docs complementares). */
  service_details: emitServiceDetailsSchema.optional(),
  /** Descontos e valor do intermediário. */
  values_details: valuesDetailsSchema.optional(),
  /** Tributação municipal (ISSQN). */
  municipal_tax_details: municipalTaxDetailsSchema.optional(),
  /** Tributação federal (informativa — valores digitados). */
  federal_tax_details: federalTaxDetailsSchema.optional(),
  /** Forma de tratar tributos aproximados (Simples Nacional). */
  approx_tax_strategy: approxTaxStrategySchema.optional(),
  /** Alíquota % no Simples Nacional (quando approx_tax_strategy = simples_nacional_rate). */
  simples_nacional_rate: z.number().min(0).max(100).optional(),
});

export type EmitNfseRequest = z.infer<typeof emitNfseRequestSchema>;

export const emitNfseResponseSchema = z.object({
  issue_id: z.string().uuid(),
  status: nfIssueStatusSchema,
  correlation_id: z.string().uuid(),
});

export type EmitNfseResponse = z.infer<typeof emitNfseResponseSchema>;

export const nfIssueDetailSchema = z.object({
  id: z.string().uuid(),
  status: nfIssueStatusSchema,
  idempotency_key: z.string(),
  provider_id: z.string().uuid(),
  customer_id: z.string().uuid(),
  service_id: z.string().uuid(),
  competence_date: z.string(),
  amount_cents: z.number(),
  resolved_rule_id: z.string().uuid().nullable(),
  focus_ref: z.string().nullable(),
  correlation_id: z.string().uuid(),
  created_at: z.string(),
  /** Blocos opcionais do wizard (auditoria; não alteram envio Focus na v1). */
  tomador_location: personLocationSchema.nullable().optional(),
  intermediary: emitIntermediarySchema.nullable().optional(),
  service_details: emitServiceDetailsSchema.nullable().optional(),
  values_details: valuesDetailsSchema.nullable().optional(),
  municipal_tax_details: municipalTaxDetailsSchema.nullable().optional(),
  federal_tax_details: federalTaxDetailsSchema.nullable().optional(),
  approx_tax_strategy: approxTaxStrategySchema.nullable().optional(),
  simples_nacional_rate: z.number().nullable().optional(),
  events: z.array(
    z.object({
      id: z.number(),
      from_status: nfIssueStatusSchema.nullable(),
      to_status: nfIssueStatusSchema,
      actor: z.string(),
      metadata: z.record(z.unknown()).nullable(),
      occurred_at: z.string(),
    }),
  ),
  artifacts: z
    .array(
      z.object({
        id: z.string().uuid(),
        kind: z.enum(["xml", "pdf"]),
        checksum_sha256: z.string(),
        created_at: z.string(),
      }),
    )
    .optional(),
});

export type NfIssueDetail = z.infer<typeof nfIssueDetailSchema>;

export const listNfIssuesQuerySchema = z.object({
  status: nfIssueStatusSchema.optional(),
  ibge_code: z
    .string()
    .length(7)
    .regex(/^\d{7}$/)
    .optional(),
  from_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  correlation_id: z.string().uuid().optional(),
  idempotency_key: z.string().min(8).max(128).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().optional(),
});

export type ListNfIssuesQuery = z.infer<typeof listNfIssuesQuerySchema>;

export const nfIssueListItemSchema = z.object({
  id: z.string().uuid(),
  status: nfIssueStatusSchema,
  ibge_code: z.string(),
  competence_date: z.string(),
  amount_cents: z.number(),
  focus_ref: z.string().nullable(),
  created_at: z.string(),
});

export type NfIssueListItem = z.infer<typeof nfIssueListItemSchema>;

export const nfIssueStatsSchema = z.object({
  total: z.number().int().nonnegative(),
  by_status: z.record(z.string(), z.number().int().nonnegative()),
  last_7_days: z.number().int().nonnegative(),
  pilot_municipios: z.array(
    z.object({
      ibge_code: z.string(),
      label: z.string(),
      count: z.number().int().nonnegative(),
    }),
  ),
});

export type NfIssueStats = z.infer<typeof nfIssueStatsSchema>;
