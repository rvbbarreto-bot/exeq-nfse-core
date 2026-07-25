import {
  coerceTomadorZipForIbge,
  emitTomadorAddressSchema,
  emitTomadorSchema,
  isDeprecatedTomadorCepForIbge,
  type EmitTomador,
} from "@exeq/shared";
import { formatCep, stripNonDigits } from "./masks.js";

export type TomadorFormFields = {
  override_tomador: boolean;
  tomador_street: string;
  tomador_number: string;
  tomador_district: string;
  tomador_zip: string;
  tomador_complement: string;
  tomador_uf: string;
};

export const defaultTomadorFields = (): TomadorFormFields => ({
  override_tomador: false,
  tomador_street: "",
  tomador_number: "",
  tomador_district: "",
  tomador_zip: "",
  tomador_complement: "",
  tomador_uf: "SP",
});

export function tomadorCepWarning(zip: string, ibgeCode: string): string | null {
  const digits = stripNonDigits(zip);
  if (digits.length !== 8 || ibgeCode.length !== 7) return null;
  if (isDeprecatedTomadorCepForIbge(digits, ibgeCode)) {
    const corrected = coerceTomadorZipForIbge(digits, ibgeCode);
    return `CEP ${formatCep(digits)} é incoerente com o IBGE ${ibgeCode}. Será corrigido para ${formatCep(corrected)} na emissão.`;
  }
  return null;
}

export function validateTomadorFields(
  fields: TomadorFormFields,
  ibgeCode: string,
): { ok: true; tomador?: EmitTomador } | { ok: false; message: string } {
  if (!fields.override_tomador) {
    return { ok: true };
  }

  const zipDigits = coerceTomadorZipForIbge(stripNonDigits(fields.tomador_zip), ibgeCode);
  const address = {
    street: fields.tomador_street.trim(),
    number: fields.tomador_number.trim(),
    district: fields.tomador_district.trim(),
    zip_code: zipDigits,
    ibge_code: ibgeCode,
    complement: fields.tomador_complement.trim() || undefined,
    uf: fields.tomador_uf.trim().toUpperCase() || undefined,
  };

  const addressParsed = emitTomadorAddressSchema.safeParse(address);
  if (!addressParsed.success) {
    return {
      ok: false,
      message: addressParsed.error.issues[0]?.message ?? "Endereço do tomador inválido.",
    };
  }

  const tomadorParsed = emitTomadorSchema.safeParse({ address: addressParsed.data });
  if (!tomadorParsed.success) {
    return {
      ok: false,
      message: tomadorParsed.error.issues[0]?.message ?? "Tomador inválido.",
    };
  }

  return { ok: true, tomador: tomadorParsed.data };
}
