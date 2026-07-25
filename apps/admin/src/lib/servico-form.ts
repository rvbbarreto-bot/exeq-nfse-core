import {
  emitServiceDetailsSchema,
  type EmitServiceDetails,
} from "@exeq/shared";
import { formatIbgeCode, stripNonDigits } from "./masks.js";

/** País da prestação — v1 foca Brasil (piloto). */
export type PrestacaoCountry = "BR" | "EX";

export type ServicoFormFields = {
  prestacao_country: PrestacaoCountry;
  /** Município de incidência ISSQN — vazio = usar ibge_code da prestação. */
  incidence_ibge_override: boolean;
  incidence_ibge_code: string;
  /** Imunidade / exportação / não incidência. */
  service_tax_exception: boolean | null;
  /** Código de Tributação Nacional (catálogo global Anexo B). */
  codigo_tributacao_nacional: string;
  /** Descrição/grupo/subgrupo do item CTN selecionado (só UI / rascunho). */
  codigo_tributacao_nacional_descricao: string;
  codigo_tributacao_nacional_grupo: string;
  codigo_tributacao_nacional_subgrupo: string;
  nbs_code: string;
  nbs_descricao: string;
  technical_responsibility_doc: string;
  reference_doc: string;
  additional_info: string;
  purchase_order_number: string;
};

export const defaultServicoFormFields = (): ServicoFormFields => ({
  prestacao_country: "BR",
  incidence_ibge_override: false,
  incidence_ibge_code: "",
  service_tax_exception: false,
  codigo_tributacao_nacional: "",
  codigo_tributacao_nacional_descricao: "",
  codigo_tributacao_nacional_grupo: "",
  codigo_tributacao_nacional_subgrupo: "",
  nbs_code: "",
  nbs_descricao: "",
  technical_responsibility_doc: "",
  reference_doc: "",
  additional_info: "",
  purchase_order_number: "",
});

export type ServicoCoreFields = {
  ibge_code: string;
  competence_date: string;
  description: string;
};

export type ServicoValidationResult =
  | {
      ok: true;
      service_details?: EmitServiceDetails;
      description?: string;
    }
  | { ok: false; message: string; field?: string };

const COMPETENCE_RE = /^\d{4}-\d{2}-\d{2}$/;
const IBGE_RE = /^\d{7}$/;

function trimOrEmpty(value: string): string {
  return value.trim();
}

/** Valida IBGE (7 dígitos numéricos). */
export function validateIbgeCode(ibge: string): { ok: true; value: string } | { ok: false; message: string } {
  const digits = formatIbgeCode(ibge);
  if (!digits) {
    return { ok: false, message: "Informe o município da prestação (IBGE)." };
  }
  if (!IBGE_RE.test(digits)) {
    return { ok: false, message: "Código IBGE deve ter exatamente 7 dígitos numéricos." };
  }
  return { ok: true, value: digits };
}

/**
 * Valida data de competencia (YYYY-MM-DD).
 * Rejeita formato invalido, data inexistente (ex.: 2026-02-31) e ano fora de faixa operacional.
 */
export function validateCompetenceDate(
  value: string,
): { ok: true; value: string } | { ok: false; message: string } {
  const raw = trimOrEmpty(value);
  if (!raw) {
    return { ok: false, message: "Informe a data de competência." };
  }
  if (!COMPETENCE_RE.test(raw)) {
    return { ok: false, message: "Competência deve estar no formato AAAA-MM-DD." };
  }
  const [y, m, d] = raw.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return { ok: false, message: "Data de competência inválida (dia/mês inexistente)." };
  }
  if (y < 2020 || y > 2035) {
    return {
      ok: false,
      message: "Ano da competência fora da faixa operacional (2020–2035).",
    };
  }
  return { ok: true, value: raw };
}

/**
 * Valida descricao do servico (obrigatoria na aba Servico — alinhado ao Emissor Nacional).
 */
export function validateServiceDescription(
  value: string,
): { ok: true; value: string } | { ok: false; message: string } {
  const text = trimOrEmpty(value);
  if (!text) {
    return { ok: false, message: "Informe a descrição do serviço." };
  }
  if (text.length < 2) {
    return { ok: false, message: "Descrição do serviço deve ter ao menos 2 caracteres." };
  }
  if (text.length > 2000) {
    return {
      ok: false,
      message: `Descrição do serviço excede 2000 caracteres (${text.length}).`,
    };
  }
  return { ok: true, value: text };
}

/**
 * Monta e valida service_details + campos obrigatorios da aba Servico.
 * Cenários de exceção cobertos: IBGE vazio/curto, competencia invalida,
 * descricao vazia/curta/longa, incidencia override incompleta, NBS/docs longos.
 */
export function validateServicoFields(
  core: ServicoCoreFields,
  details: ServicoFormFields,
): ServicoValidationResult {
  if (details.prestacao_country === "EX") {
    return {
      ok: false,
      message:
        "Prestação no exterior ainda não é suportada no piloto. Selecione Brasil.",
      field: "prestacao_country",
    };
  }

  const ibge = validateIbgeCode(core.ibge_code);
  if (!ibge.ok) return { ok: false, message: ibge.message, field: "ibge_code" };

  const competence = validateCompetenceDate(core.competence_date);
  if (!competence.ok) {
    return { ok: false, message: competence.message, field: "competence_date" };
  }

  const description = validateServiceDescription(core.description);
  if (!description.ok) {
    return { ok: false, message: description.message, field: "description" };
  }

  if (details.service_tax_exception === null) {
    return {
      ok: false,
      message: "Informe se há imunidade, exportação ou não incidência.",
      field: "service_tax_exception",
    };
  }

  let incidenceIbge: string | undefined;
  if (details.incidence_ibge_override) {
    const incidence = validateIbgeCode(details.incidence_ibge_code);
    if (!incidence.ok) {
      return {
        ok: false,
        message: `Município de incidência: ${incidence.message}`,
        field: "incidence_ibge_code",
      };
    }
    incidenceIbge = incidence.value;
  }

  const nbs = trimOrEmpty(details.nbs_code);
  if (nbs && !/^[0-9A-Za-z.\-/]{1,20}$/.test(nbs)) {
    return {
      ok: false,
      message: "Item NBS inválido (use até 20 caracteres alfanuméricos).",
      field: "nbs_code",
    };
  }

  const ctn = trimOrEmpty(details.codigo_tributacao_nacional);
  if (!ctn) {
    return {
      ok: false,
      message: "Selecione o Código de Tributação Nacional.",
      field: "codigo_tributacao_nacional",
    };
  }
  if (!/^\d{2}\.\d{2}\.\d{2}$/.test(ctn)) {
    return {
      ok: false,
      message: "Código de tributação nacional inválido (ex.: 01.07.01).",
      field: "codigo_tributacao_nacional",
    };
  }

  const techDoc = trimOrEmpty(details.technical_responsibility_doc);
  if (techDoc.length > 120) {
    return {
      ok: false,
      message: "Documento de responsabilidade técnica excede 120 caracteres.",
      field: "technical_responsibility_doc",
    };
  }

  const refDoc = trimOrEmpty(details.reference_doc);
  if (refDoc.length > 2000) {
    return {
      ok: false,
      message: "Documento de referência excede 2000 caracteres.",
      field: "reference_doc",
    };
  }

  const additional = trimOrEmpty(details.additional_info);
  if (additional.length > 2000) {
    return {
      ok: false,
      message: "Informações complementares excedem 2000 caracteres.",
      field: "additional_info",
    };
  }

  const po = trimOrEmpty(details.purchase_order_number);
  if (po.length > 120) {
    return {
      ok: false,
      message: "Número do pedido/OC/OS excede 120 caracteres.",
      field: "purchase_order_number",
    };
  }

  const candidate: EmitServiceDetails = {
    service_tax_exception: details.service_tax_exception,
    incidence_ibge_code: incidenceIbge,
    nbs_code: nbs || undefined,
    codigo_tributacao_nacional: ctn || undefined,
    technical_responsibility_doc: techDoc || undefined,
    reference_doc: refDoc || undefined,
    additional_info: additional || undefined,
    purchase_order_number: po || undefined,
  };

  const parsed = emitServiceDetailsSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Detalhes do serviço inválidos.",
      field: parsed.error.issues[0]?.path[0]?.toString(),
    };
  }

  const hasDetails =
    parsed.data.service_tax_exception === true ||
    parsed.data.incidence_ibge_code ||
    parsed.data.nbs_code ||
    parsed.data.codigo_tributacao_nacional ||
    parsed.data.technical_responsibility_doc ||
    parsed.data.reference_doc ||
    parsed.data.additional_info ||
    parsed.data.purchase_order_number;

  return {
    ok: true,
    description: description.value,
    service_details: hasDetails || parsed.data.service_tax_exception === false
      ? parsed.data
      : undefined,
  };
}

/** Normaliza IBGE digitado (somente digitos, max 7) para o input. */
export function normalizeIbgeInput(value: string): string {
  return stripNonDigits(value).slice(0, 7);
}
