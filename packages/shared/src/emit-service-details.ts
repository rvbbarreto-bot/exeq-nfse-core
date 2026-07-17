import { z } from "zod";

/**
 * Detalhes do serviço na emissão NFS-e (aba Serviço — alinhado ao Emissor Nacional).
 * Todos os campos opcionais na v1 (retrocompatível).
 */
export const emitServiceDetailsSchema = z.object({
  /** Imunidade / exportação / não incidência (Sim = true). */
  service_tax_exception: z.boolean().optional(),
  /** Município de incidência do ISSQN (default = ibge_code da prestação). */
  incidence_ibge_code: z
    .string()
    .length(7)
    .regex(/^\d{7}$/)
    .optional(),
  /** Item NBS (Nomenclatura Brasileira de Serviços). */
  nbs_code: z.string().min(1).max(20).optional(),
  technical_responsibility_doc: z.string().min(1).max(120).optional(),
  reference_doc: z.string().min(1).max(2000).optional(),
  additional_info: z.string().min(1).max(2000).optional(),
  /** Nº pedido / OC / OS (B2B). */
  purchase_order_number: z.string().min(1).max(120).optional(),
});

export type EmitServiceDetails = z.infer<typeof emitServiceDetailsSchema>;
