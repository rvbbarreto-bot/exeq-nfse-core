import {
  emitIntermediarySchema,
  emitTomadorSchema,
  type EmitIntermediary,
  type EmitTomador,
  type PersonLocation,
} from "@exeq/shared";
import { stripNonDigits } from "./masks.js";
import { validateTomadorFields, type TomadorFormFields } from "./tomador-form.js";

/** Dados do tomador como pessoa (avulso) — complementa o endereço de TomadorFormFields. */
export type TomadorPersonFields = {
  tomador_location: PersonLocation;
  tomador_document: string;
  tomador_name: string;
  tomador_email: string;
  tomador_phone: string;
  tomador_country_code: string;
  tomador_country_name: string;
};

export const defaultTomadorPersonFields = (): TomadorPersonFields => ({
  tomador_location: "nao_informado",
  tomador_document: "",
  tomador_name: "",
  tomador_email: "",
  tomador_phone: "",
  tomador_country_code: "",
  tomador_country_name: "",
});

export type IntermediarioFields = {
  intermediario_location: PersonLocation;
  intermediario_document: string;
  intermediario_name: string;
  intermediario_email: string;
  intermediario_phone: string;
  intermediario_country_name: string;
};

export const defaultIntermediarioFields = (): IntermediarioFields => ({
  intermediario_location: "nao_informado",
  intermediario_document: "",
  intermediario_name: "",
  intermediario_email: "",
  intermediario_phone: "",
  intermediario_country_name: "",
});

export type PessoasValidationResult =
  | { ok: true; tomador?: EmitTomador; tomador_location?: PersonLocation }
  | { ok: false; message: string };

function hasAnyPersonField(person: TomadorPersonFields): boolean {
  return Boolean(
    person.tomador_document.trim() ||
      person.tomador_name.trim() ||
      person.tomador_email.trim() ||
      person.tomador_phone.trim(),
  );
}

/**
 * Valida tomador (pessoa + endereço) e monta o bloco EmitTomador da emissão.
 * - nao_informado sem campos extras → usa cadastro (não bloqueia).
 * - documento informado → nome obrigatório.
 * - exterior → país obrigatório.
 */
export function validatePessoasFields(
  person: TomadorPersonFields,
  addressFields: TomadorFormFields,
  ibgeCode: string,
): PessoasValidationResult {
  const addressResult = validateTomadorFields(addressFields, ibgeCode);
  if (!addressResult.ok) return addressResult;

  const location = person.tomador_location;
  const documentDigits = stripNonDigits(person.tomador_document);

  if (documentDigits && documentDigits.length !== 11 && documentDigits.length !== 14) {
    return { ok: false, message: "Documento do tomador deve ter CPF (11) ou CNPJ (14) digitos." };
  }
  if (documentDigits && person.tomador_name.trim().length < 2) {
    return { ok: false, message: "Informe o nome do tomador avulso (obrigatorio com documento)." };
  }
  if (location === "exterior" && !person.tomador_country_name.trim()) {
    return { ok: false, message: "Informe o pais do tomador no exterior." };
  }

  const baseAddress = addressResult.tomador?.address;
  const countryFields =
    location === "exterior"
      ? {
          country_code: person.tomador_country_code.trim() || undefined,
          country_name: person.tomador_country_name.trim(),
        }
      : {};

  const address =
    baseAddress || location === "exterior"
      ? { ...(baseAddress ?? {}), ...countryFields }
      : undefined;

  const tomadorCandidate = {
    document: documentDigits || undefined,
    name: person.tomador_name.trim() || undefined,
    email: person.tomador_email.trim() || undefined,
    phone: stripNonDigits(person.tomador_phone) || undefined,
    address,
  };

  const isEmpty =
    !hasAnyPersonField(person) && !address && location === "nao_informado";
  if (isEmpty) {
    return { ok: true };
  }

  const parsed = emitTomadorSchema.safeParse(tomadorCandidate);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Tomador invalido.",
    };
  }

  const hasTomadorPayload =
    parsed.data.document ||
    parsed.data.name ||
    parsed.data.email ||
    parsed.data.phone ||
    parsed.data.address;

  return {
    ok: true,
    tomador: hasTomadorPayload ? parsed.data : undefined,
    tomador_location: location !== "nao_informado" ? location : undefined,
  };
}

export type IntermediarioValidationResult =
  | { ok: true; intermediary?: EmitIntermediary }
  | { ok: false; message: string };

/**
 * Valida intermediário opcional.
 * - nao_informado → sem bloco (não bloqueia emissão).
 * - documento informado → nome obrigatório.
 * - exterior → país obrigatório.
 */
export function validateIntermediarioFields(
  fields: IntermediarioFields,
): IntermediarioValidationResult {
  if (fields.intermediario_location === "nao_informado") {
    return { ok: true };
  }

  const documentDigits = stripNonDigits(fields.intermediario_document);
  if (documentDigits && documentDigits.length !== 11 && documentDigits.length !== 14) {
    return {
      ok: false,
      message: "Documento do intermediario deve ter CPF (11) ou CNPJ (14) digitos.",
    };
  }
  if (documentDigits && fields.intermediario_name.trim().length < 2) {
    return { ok: false, message: "Informe o nome do intermediario (obrigatorio com documento)." };
  }
  if (
    fields.intermediario_location === "exterior" &&
    !fields.intermediario_country_name.trim()
  ) {
    return { ok: false, message: "Informe o pais do intermediario no exterior." };
  }

  const candidate = {
    location: fields.intermediario_location,
    document: documentDigits || undefined,
    name: fields.intermediario_name.trim() || undefined,
    email: fields.intermediario_email.trim() || undefined,
    phone: stripNonDigits(fields.intermediario_phone) || undefined,
    address:
      fields.intermediario_location === "exterior"
        ? { country_name: fields.intermediario_country_name.trim() }
        : undefined,
  };

  const parsed = emitIntermediarySchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Intermediario invalido.",
    };
  }

  return { ok: true, intermediary: parsed.data };
}
