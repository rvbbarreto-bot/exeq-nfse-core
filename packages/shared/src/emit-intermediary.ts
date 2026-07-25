import { z } from "zod";
import { emitTomadorAddressSchema } from "./emit-tomador.js";

/** Localização do intermediário / tomador no Emissor Nacional. */
export const personLocationSchema = z.enum(["nao_informado", "brasil", "exterior"]);

export type PersonLocation = z.infer<typeof personLocationSchema>;

/**
 * Intermediário na emissão NFS-e (opcional).
 * Reaproveita o padrão de endereço do tomador; não persiste em cadastro na v1.
 */
export const emitIntermediarySchema = z.object({
  location: personLocationSchema.optional().default("nao_informado"),
  document: z.string().regex(/^\d{11}$|^\d{14}$/, "CPF (11) ou CNPJ (14) digitos").optional(),
  name: z.string().min(2).max(255).optional(),
  email: z.string().email().optional(),
  phone: z.string().min(8).max(20).optional(),
  address: emitTomadorAddressSchema.optional(),
});

export type EmitIntermediary = z.infer<typeof emitIntermediarySchema>;
