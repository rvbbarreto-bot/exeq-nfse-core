import type { Address } from "./master-data.js";
import { addressSchema } from "./master-data.js";
import { coerceTomadorZipForIbge } from "./cep-ibge-coherence.js";
import { z } from "zod";

/** Endereço do tomador na emissão — todos os campos opcionais (Focus aceita tomador mínimo). */
export const emitTomadorAddressSchema = z.object({
  street: z.string().min(1).max(255).optional(),
  number: z.string().min(1).max(32).optional(),
  district: z.string().min(1).max(120).optional(),
  zip_code: z.string().regex(/^\d{8}$/, "CEP deve ter 8 digitos").optional(),
  ibge_code: z.string().length(7).regex(/^\d{7}$/).optional(),
  complement: z.string().max(120).optional(),
  uf: z.string().length(2).optional(),
  city: z.string().max(120).optional(),
  country_code: z.string().max(8).optional(),
  country_name: z.string().max(120).optional(),
});

export type EmitTomadorAddress = z.infer<typeof emitTomadorAddressSchema>;

/** Tomador na request de emissão — sobrescreve cadastro quando informado. */
export const emitTomadorSchema = z.object({
  document: z.string().regex(/^\d{11}$|^\d{14}$/, "CPF (11) ou CNPJ (14) digitos").optional(),
  name: z.string().min(2).max(255).optional(),
  email: z.string().email().optional(),
  phone: z.string().min(8).max(20).optional(),
  address: emitTomadorAddressSchema.optional(),
});

export type EmitTomador = z.infer<typeof emitTomadorSchema>;

export type CustomerLike = {
  document: string;
  name: string;
  email: string | null;
  address: Record<string, unknown> | null;
};

function stripZip(value: string): string {
  return value.replace(/\D/g, "");
}

function coerceAddressRecord(addr: Record<string, unknown> | null | undefined): Address | undefined {
  if (!addr || typeof addr !== "object") return undefined;
  const parsed = addressSchema.safeParse(addr);
  return parsed.success ? parsed.data : undefined;
}

function hasAnyAddressField(addr: EmitTomadorAddress | Address | undefined): boolean {
  if (!addr) return false;
  return Boolean(
    addr.street?.trim() ||
      addr.number?.trim() ||
      addr.district?.trim() ||
      addr.zip_code?.trim() ||
      addr.ibge_code?.trim() ||
      addr.complement?.trim() ||
      addr.uf?.trim() ||
      addr.city?.trim() ||
      addr.country_code?.trim() ||
      addr.country_name?.trim(),
  );
}

/** Mescla tomador inline da emissão sobre o cadastro do cliente. */
export function mergeEmitTomadorIntoCustomer(
  customer: CustomerLike,
  tomador?: EmitTomador,
): CustomerLike {
  if (!tomador) return customer;

  const baseAddr = coerceAddressRecord(customer.address) ?? {};
  let mergedAddress: Record<string, unknown> = { ...baseAddr };

  if (tomador.address) {
    mergedAddress = { ...mergedAddress, ...tomador.address };
    const zip = tomador.address.zip_code ? stripZip(tomador.address.zip_code) : undefined;
    const ibge = tomador.address.ibge_code;
    if (zip && ibge) {
      mergedAddress.zip_code = coerceTomadorZipForIbge(zip, ibge);
    }
  }

  if (!hasAnyAddressField(mergedAddress as Address)) {
    mergedAddress = {};
  }

  return {
    document: tomador.document ?? customer.document,
    name: tomador.name ?? customer.name,
    email: tomador.email !== undefined ? tomador.email : customer.email,
    address: Object.keys(mergedAddress).length > 0 ? mergedAddress : null,
  };
}

/** Normaliza CEP × IBGE no cadastro antes do pré-validador Focus. */
export function normalizeCustomerForEmission(customer: CustomerLike): CustomerLike {
  const addr = coerceAddressRecord(customer.address);
  if (!addr?.zip_code || !addr?.ibge_code) return customer;
  const zip = coerceTomadorZipForIbge(stripZip(addr.zip_code), addr.ibge_code);
  if (zip === stripZip(addr.zip_code)) return customer;
  return { ...customer, address: { ...addr, zip_code: zip } };
}

export function isCompleteTomadorAddress(endereco: Address | undefined): boolean {
  if (!endereco) return false;
  const zip = stripZip(endereco.zip_code ?? "");
  return Boolean(
    endereco.street?.trim() &&
      endereco.number?.trim() &&
      endereco.district?.trim() &&
      zip.length === 8 &&
      endereco.ibge_code?.length === 7,
  );
}
