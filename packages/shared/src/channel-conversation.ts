import type { ChannelDraft } from "./channel.js";
import {
  CHANNEL_V11A_REQUIRED,
  applyTomadorCityToAddress,
  extractTomadorCityFromPhrase,
  getMissingTomadorAddressFields,
  getMissingV11aFields,
  isTomadorCityPhrase,
  isValidFiscalDescription,
  onlyDigits,
  parseAmountCentsFromLabel,
  parseAmountCentsFromFreeformText,
  parseCompetenceIsoFromLabel,
  looksLikeFiscalServiceCode,
  extractFiscalServiceCode,
  parseServiceCodeFromText,
  looksLikeMonetaryValue,
  type ChannelLabeledFields,
} from "./channel-labeled-parser.js";
import {
  looksLikeCityName,
  looksLikeDistrictName,
  looksLikeBrazilianZipCode,
  looksLikePersonName,
  looksLikePhoneNumber,
  isValidAddressNumber,
  parseStreetAndNumber,
} from "./channel-address-heuristics.js";
import { resolveMunicipioIbgeFromText } from "./pilot-municipios.js";

export { looksLikeFiscalServiceCode } from "./channel-labeled-parser.js";

export type ChannelMessageIntent =
  | "confirm"
  | "cancel"
  | "help"
  | "inform"
  | "greeting"
  | "emission_intent"
  | "repeat_last"
  | "unknown";

export type ParsedChannelMessage = {
  intent: ChannelMessageIntent;
  patch: Partial<ChannelDraft>;
};

const CANCEL_RE = /^(cancelar|cancela|desistir|nao|não)[\s.!]*$/i;

const HELP_RE = /^(ajuda|help|\?|como emitir)$/i;

const CONFIRM_EXACT_RE =
  /^(confirmar|confirmo|confirmado|confirmada|confirma|ok|sim|pode emitir|pode gerar|autorizar|segue|pode prosseguir)[\s.!]*$/i;

const CONFIRM_PHRASE_RES: RegExp[] = [
  /^(sim[,!.]?\s*)?(confirmo|confirmar|confirma|confirmado|confirmada)\b/i,
  /\b(confirmo|confirma|confirmar)\s+(a\s+)?(emiss[aã]o|nota|nfs)/i,
  /\b(autorizo|autorizada?)\b.*\b(emiss[aã]o|nota|nfs)/i,
  /^pode\s+(confirmar|emitir|gerar|prosseguir)/i,
  /^tudo\s+certo\b/i,
  /^est[aá]\s+ok\b/i,
  /^manda\s+(ver|bal[aã]o)\b/i,
];

/** Confirmação de emissão — imperativo, particípio e frases naturais no WhatsApp. */
export function isChannelConfirmMessage(text: string): boolean {
  const normalized = text.trim().replace(/\s+/g, " ");
  if (!normalized) return false;
  if (CONFIRM_EXACT_RE.test(normalized)) return true;
  return CONFIRM_PHRASE_RES.some((re) => re.test(normalized));
}

/** Cancelamento — frases curtas e naturais. */
export function isChannelCancelMessage(text: string): boolean {
  const normalized = text.trim().replace(/\s+/g, " ");
  if (!normalized) return false;
  if (CANCEL_RE.test(normalized)) return true;
  return /^(nao|não|cancelar|cancela)\b.*\b(emiss[aã]o|nota|nfs)/i.test(normalized);
}

/** Cliente pergunta quais dados enviar — não é confirmação nem dado fiscal. */
const DATA_REQUEST_RE =
  /\b(quais|que)\s+(os\s+)?dados|o\s+que\s+(preciso|devo)\s+(enviar|mandar|informar|passar)|me\s+(fala|diga|explica|informa)|como\s+(fa[cç]o|procedo|solicito)\b/i;

export function isDataRequestMessage(text: string): boolean {
  return DATA_REQUEST_RE.test(normalizeText(text));
}

/** Intenção vaga de emissão — não é descrição fiscal nem dado confirmável. */
export function isVagueEmissionPhrase(text: string): boolean {
  const normalized = normalizeText(text);
  if (/^emitir\s+(uma\s+)?(no?ts?|nota)\s*$/i.test(normalized)) return true;
  if (EMISSION_INTENT_RE.test(normalized)) return true;
  if (/^(ol[aá],?\s+)?(quero|queria)\s*$/i.test(normalized)) return true;
  return false;
}

const GREETING_RE =
  /^(oi+|ol[aá]|bom dia|boa tarde|boa noite|e a[ií]|tudo bem|td bem|tudo certo|como vai|opa|fala|salve)(?:[\s,!?.]+.*)?$/i;

const EMISSION_INTENT_RE =
  /\b(quer(?:o|ia)?|preciso|quero|vou|pode|podemos|emitir|gerar|fazer|mandar|enviar|solicitar)\b.*\b(nota|nfse|nfs-?e|nf)\b/i;

/** Cliente pede emissão do zero — descarta rascunho anterior da sessão. */
const NEW_EMISSION_RE =
  /\b(?:nova|outra)\s+(?:nota|nfs[\s-]?e?)\b|\bemitir\s+(?:uma\s+)?nova\b/i;

export function isNewEmissionRequestMessage(text: string): boolean {
  return NEW_EMISSION_RE.test(normalizeText(text));
}

const REPEAT_LAST_RE =
  /^(sim[,!.]?\s*)?(mesmos?\s*dados|repetir|igual\s+a\s+ultima|igual\s+anterior|ultima\s+nota|mesma\s+nota|pode\s+ser|isso|confirmo)/i;

function normalizeText(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** Corrige typos frequentes no WhatsApp antes do parser conversacional. */
export function normalizeChannelInboundText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) =>
      line
        .trim()
        .replace(/\bquro\b/gi, "quero")
        .replace(/\bqero\b/gi, "quero")
        .replace(/\bemetir\b/gi, "emitir")
        .replace(/\bnfs\b/gi, "nfs-e")
        .replace(/\bnotinha\b/gi, "nota"),
    )
    .join("\n");
}

function draftToLabeled(draft: ChannelDraft): ChannelLabeledFields {
  const serviceCode =
    draft.service_code && looksLikeFiscalServiceCode(draft.service_code)
      ? draft.service_code
      : draft.service_hint
        ? draft.service_hint
        : draft.service_code;

  return {
    tomador_name: draft.tomador_name,
    tomador_document: draft.tomador_document,
    amount_label:
      draft.amount_cents != null
        ? (draft.amount_cents / 100).toFixed(2).replace(".", ",")
        : undefined,
    description: draft.description,
    competence_label: draft.competence_date,
    service_code: serviceCode,
    ibge_code: draft.ibge_code,
  };
}

function extractServiceCode(text: string): string | undefined {
  return extractFiscalServiceCode(text);
}

function extractTomadorDocument(text: string): string | undefined {
  const labeled = text.match(
    /\b(?:tomador|tomado|cliente|para(?:\s+o)?(?:\s+tomador)?)\s*(?:cpf|cnpj)?\s*[:\-]?\s*(\d{11,14})\b/i,
  );
  if (labeled?.[1]) return onlyDigits(labeled[1]);

  const docOnly = text.match(/\b(\d{11}|\d{14})\b/);
  if (docOnly?.[1]) {
    if (looksLikePhoneNumber(docOnly[1])) return undefined;
    return docOnly[1];
  }

  const formatted = text.match(/\b[\d./-]{14,22}\b/);
  if (formatted?.[0]) {
    const doc = onlyDigits(formatted[0]);
    if (doc.length === 11 || doc.length === 14) return doc;
  }

  return undefined;
}

/** "serviço desenvolvimento de software" / "o serviço é …" → hint/descrição. */
export function parseServicePrefixText(text: string): Partial<ChannelDraft> | null {
  const normalized = normalizeText(text);

  const patterns = [
    /^(?:o\s+)?servi[cç]o\s+(?:é|e)\s+(?:servi[cç]o|servico)\s+(.+)$/i,
    /^(?:servi[cç]o|servico)\s+(?:é|e)\s+(?:servi[cç]o|servico)\s+(.+)$/i,
    /^(?:o\s+)?servi[cç]o\s+(?:é|e)\s+(.+)$/i,
    /^(?:servi[cç]o|servico)\s+(?:é|e)\s+(.+)$/i,
    /^(?:servi[cç]o|servico)\s+(.+)$/i,
  ];

  for (const re of patterns) {
    const hint = re.exec(normalized)?.[1]?.trim();
    if (!hint || hint.length < 3) continue;
    const cleaned = hint.replace(/^(?:servi[cç]o|servico)\s+/i, "").trim();
    const finalHint = (cleaned.length >= 3 ? cleaned : hint).slice(0, 2000);
    return {
      service_hint: finalHint.slice(0, 255),
      description: finalHint,
    };
  }

  return null;
}

export function extractDescriptionFreeform(text: string): string | undefined {
  if (isVagueEmissionPhrase(text)) return undefined;
  if (isDataRequestMessage(text)) return undefined;
  if (isChannelConfirmMessage(text) || isChannelCancelMessage(text)) return undefined;
  if (isTomadorCityPhrase(text)) return undefined;

  const normalized = normalizeText(text);
  if (parseCompetenceIsoFromLabel(normalized)) return undefined;
  if (looksLikePersonName(normalized)) return undefined;
  if (looksLikeBrazilianZipCode(normalized)) return undefined;
  if (parseStreetAndNumber(normalized).street) return undefined;
  if (looksLikeDistrictName(normalized)) return undefined;
  if (looksLikeCityName(normalized)) return undefined;

  const servicePrefix = parseServicePrefixText(text);
  if (servicePrefix?.description) return servicePrefix.description;

  const labeled = text.match(/(?:descri[cç][aã]o|servi[cç]o)\s*[:\-]\s*(.+)$/i);
  if (labeled?.[1]?.trim()) return labeled[1].trim().slice(0, 2000);

  if (/\b(?:servi[cç]o|servico)\b/i.test(text)) return undefined;

  if (text.length >= 8 && !GREETING_RE.test(text) && !EMISSION_INTENT_RE.test(text)) {
    if (!extractTomadorDocument(text) && !parseAmountCentsFromFreeformText(text)) {
      const candidate = text.slice(0, 2000);
      if (!isValidFiscalDescription(candidate)) return undefined;
      return candidate;
    }
  }
  return undefined;
}

function descriptionNeedsCorrection(draft: ChannelDraft): boolean {
  const desc = draft.description?.trim();
  if (!desc) return false;
  if (looksLikePersonName(desc)) return true;
  if (parseStreetAndNumber(desc).street) return true;
  if (looksLikeDistrictName(desc)) return true;
  if (looksLikeCityName(desc)) return true;
  return false;
}

function draftToTomadorAddressLabeled(draft: ChannelDraft): ChannelLabeledFields {
  return {
    tomador_street: draft.tomador_address?.street,
    tomador_number: draft.tomador_address?.number,
    tomador_district: draft.tomador_address?.district,
    tomador_zip: draft.tomador_address?.zip_code,
    tomador_city_ibge: draft.tomador_address?.ibge_code ?? draft.tomador_address?.city_name,
  };
}

function patchTomadorAddressFromContext(
  normalized: string,
  draft: ChannelDraft,
): Partial<ChannelDraft> {
  const addressMissing = getMissingTomadorAddressFields(draftToTomadorAddressLabeled(draft));
  if (addressMissing.length === 0) return {};

  const addr = { ...(draft.tomador_address ?? {}) };
  let touched = false;

  if (addressMissing.includes("tomador_city_ibge")) {
    const ibge = resolveMunicipioIbgeFromText(normalized);
    if (ibge) {
      addr.ibge_code = ibge;
      delete addr.city_name;
      touched = true;
    } else if (looksLikeCityName(normalized)) {
      applyTomadorCityToAddress(addr, normalized);
      touched = true;
    }
  }

  if (addressMissing.includes("tomador_zip")) {
    if (looksLikeBrazilianZipCode(normalized)) {
      addr.zip_code = onlyDigits(normalized);
      touched = true;
    }
  }

  if (
    (addressMissing.includes("tomador_street") || addressMissing.includes("tomador_number")) &&
    !looksLikePhoneNumber(normalized)
  ) {
    const parsed = parseStreetAndNumber(normalized);
    if (parsed.street && addressMissing.includes("tomador_street") && !addr.street?.trim()) {
      addr.street = parsed.street;
      touched = true;
    }
    if (parsed.number && addressMissing.includes("tomador_number") && !addr.number?.trim()) {
      addr.number = parsed.number;
      touched = true;
    }
  }

  if (
    addressMissing.includes("tomador_number") &&
    isValidAddressNumber(normalized) &&
    !looksLikePhoneNumber(normalized)
  ) {
    addr.number = normalized.slice(0, 32);
    touched = true;
  }

  if (addressMissing.includes("tomador_district") && looksLikeDistrictName(normalized)) {
    addr.district = normalized.slice(0, 120);
    touched = true;
  }

  return touched ? { tomador_address: addr } : {};
}

/** Extrai campos faltantes a partir de mensagem livre (multi-turn). */
export function patchFromContextualMessage(
  text: string,
  draft: ChannelDraft,
): Partial<ChannelDraft> {
  const normalized = normalizeText(text);
  if (!normalized) return {};

  const patch: Partial<ChannelDraft> = {};

  const addressMissing = getMissingTomadorAddressFields(draftToTomadorAddressLabeled(draft));
  if (addressMissing.length > 0) {
    Object.assign(patch, patchTomadorAddressFromContext(normalized, draft));
  }

  const missing = getMissingV11aFields(draftToLabeled(draft));
  if (missing.length === 0) {
    if (Object.keys(patch).length > 0) return patch;
    if (!draft.service_id) {
      const code = extractServiceCode(normalized);
      if (code) {
        patch.service_code = code;
        return patch;
      }
      const servicePrefix = parseServicePrefixText(normalized);
      if (servicePrefix && Object.keys(servicePrefix).length > 0) {
        return servicePrefix;
      }
    }
    return {};
  }

  if (missing.includes("amount_label")) {
    const cents = parseAmountCentsFromFreeformText(normalized);
    if (cents != null && cents > 0) patch.amount_cents = cents;
  }

  if (missing.includes("competence_label")) {
    const iso = parseCompetenceIsoFromLabel(normalized);
    if (iso) patch.competence_date = iso;
  }

  if (missing.includes("tomador_document")) {
    const doc = extractTomadorDocument(normalized);
    if (doc) patch.tomador_document = doc;
  }

  if (missing.includes("ibge_code")) {
    if (isTomadorCityPhrase(normalized)) {
      const city = extractTomadorCityFromPhrase(normalized);
      if (city) {
        const addr = {
          ...(draft.tomador_address ?? {}),
          ...(patch.tomador_address ?? {}),
        };
        applyTomadorCityToAddress(addr, city);
        patch.tomador_address = addr;
      }
    } else {
      const addressMissing = getMissingTomadorAddressFields(draftToTomadorAddressLabeled(draft));
      const ibge = resolveMunicipioIbgeFromText(normalized);
      if (
        ibge &&
        addressMissing.includes("tomador_city_ibge") &&
        looksLikeCityName(normalized) &&
        !looksLikeMonetaryValue(normalized) &&
        !missing.includes("ibge_code")
      ) {
        const addr = {
          ...(draft.tomador_address ?? {}),
          ...(patch.tomador_address ?? {}),
        };
        applyTomadorCityToAddress(addr, normalized);
        patch.tomador_address = addr;
      } else if (ibge) {
        patch.ibge_code = ibge;
      }
    }
  }

  if (missing.includes("service_code")) {
    const parsed = parseServiceCodeFromText(normalized);
    if (parsed.service_code) {
      patch.service_code = parsed.service_code;
      if (parsed.service_hint) patch.service_hint = parsed.service_hint;
      if (parsed.description) patch.description = parsed.description;
    } else {
      const servicePrefix = parseServicePrefixText(normalized);
      if (servicePrefix?.service_hint) {
        patch.service_hint = servicePrefix.service_hint;
        if (servicePrefix.description) patch.description = servicePrefix.description;
      }
    }
  }

  if (missing.includes("description") || descriptionNeedsCorrection(draft)) {
    const desc = extractDescriptionFreeform(normalized);
    if (desc) patch.description = desc;
    else {
      const servicePrefix = parseServicePrefixText(normalized);
      if (servicePrefix?.description) patch.description = servicePrefix.description;
      if (servicePrefix?.service_hint) patch.service_hint = servicePrefix.service_hint;
    }
  }

  if (missing.includes("tomador_name")) {
    if (
      looksLikePersonName(normalized) &&
      !parseServicePrefixText(normalized) &&
      !GREETING_RE.test(normalized) &&
      !EMISSION_INTENT_RE.test(normalized) &&
      !normalized.includes(":")
    ) {
      patch.tomador_name = normalized.slice(0, 255);
    }
  }

  return patch;
}

/** Resposta curta sem rótulo quando falta exatamente 1 campo V11A. */
export function patchSingleMissingField(
  text: string,
  draft: ChannelDraft,
): Partial<ChannelDraft> | null {
  const contextual = patchFromContextualMessage(text, draft);
  if (Object.keys(contextual).length > 0) return contextual;

  const missing = getMissingV11aFields(draftToLabeled(draft));
  if (missing.length !== 1) {
    const addressMissing = getMissingTomadorAddressFields(draftToTomadorAddressLabeled(draft));
    if (missing.length === 0 && addressMissing.length === 1) {
      const value = normalizeText(text);
      if (!value || value.includes(":")) return null;
      if (GREETING_RE.test(value) || EMISSION_INTENT_RE.test(value)) return null;

      const addr = { ...(draft.tomador_address ?? {}) };
      switch (addressMissing[0]!) {
        case "tomador_street": {
          const parsed = parseStreetAndNumber(value);
          if (parsed.street) {
            addr.street = parsed.street;
            if (parsed.number) addr.number = parsed.number;
          } else {
            addr.street = value.slice(0, 255);
          }
          break;
        }
        case "tomador_number": {
          if (!/^\d+[a-z0-9-]*$/i.test(value) || looksLikePhoneNumber(value)) return null;
          if (!isValidAddressNumber(value)) return null;
          addr.number = value.slice(0, 32);
          break;
        }
        case "tomador_district":
          addr.district = value.slice(0, 120);
          break;
        case "tomador_zip": {
          if (!looksLikeBrazilianZipCode(value)) return null;
          addr.zip_code = onlyDigits(value);
          break;
        }
        case "tomador_city_ibge":
          if (!looksLikeCityName(value)) return null;
          applyTomadorCityToAddress(addr, value);
          break;
        default:
          return null;
      }
      return { tomador_address: addr };
    }
    return null;
  }

  const value = normalizeText(text);
  if (!value || value.includes(":")) return null;
  if (GREETING_RE.test(value) || EMISSION_INTENT_RE.test(value)) return null;

  const field = missing[0]!;
  const patch: Partial<ChannelDraft> = {};

  switch (field) {
    case "tomador_name":
      if (parseServicePrefixText(value)) return null;
      if (!looksLikePersonName(value)) return null;
      patch.tomador_name = value.slice(0, 255);
      break;
    case "tomador_document": {
      const doc = onlyDigits(value);
      if (doc.length === 11 || doc.length === 14) {
        if (looksLikePhoneNumber(doc) && !/[^\d]/.test(value)) return null;
        patch.tomador_document = doc;
      } else return null;
      break;
    }
    case "amount_label": {
      const cents = parseAmountCentsFromLabel(value);
      if (cents != null && cents > 0) patch.amount_cents = cents;
      else return null;
      break;
    }
    case "description": {
      if (isVagueEmissionPhrase(value) || isDataRequestMessage(value) || parseCompetenceIsoFromLabel(value)) {
        return null;
      }
      const desc = extractDescriptionFreeform(value);
      if (!desc) return null;
      patch.description = desc.slice(0, 2000);
      break;
    }
    case "competence_label": {
      const iso = parseCompetenceIsoFromLabel(value);
      if (iso) patch.competence_date = iso;
      else return null;
      break;
    }
    case "service_code": {
      const parsed = parseServiceCodeFromText(value);
      if (parsed.service_code) {
        patch.service_code = parsed.service_code;
        if (parsed.service_hint) patch.service_hint = parsed.service_hint;
        if (parsed.description) patch.description = parsed.description;
      } else {
        const servicePrefix = parseServicePrefixText(value);
        if (servicePrefix?.service_hint) {
          patch.service_hint = servicePrefix.service_hint;
          if (servicePrefix.description) patch.description = servicePrefix.description;
        } else {
          return null;
        }
      }
      break;
    }
    case "ibge_code": {
      const ibge = onlyDigits(value);
      if (ibge.length === 7) patch.ibge_code = ibge;
      else {
        const fromCity = resolveMunicipioIbgeFromText(value);
        if (fromCity) patch.ibge_code = fromCity;
        else return null;
      }
      break;
    }
    default:
      return null;
  }

  return patch;
}

export function firstName(displayName: string | undefined): string {
  const raw = String(displayName ?? "").trim();
  if (!raw) return "";
  return raw.split(/\s+/)[0] ?? raw;
}

export function isConversationStarted(draft: ChannelDraft): boolean {
  if (draft.conversation_flags?.greeted === true) return true;
  return Boolean(
    draft.tomador_name ||
      draft.tomador_document ||
      draft.amount_cents ||
      draft.description ||
      draft.competence_date ||
      draft.service_code ||
      draft.service_hint ||
      draft.ibge_code,
  );
}

export function buildGreetingReply(
  displayName: string | undefined,
  hasLastEmission: boolean,
): string {
  const nome = firstName(displayName);
  const saudacao = nome ? `Olá, ${nome}!` : "Olá!";
  if (hasLastEmission) {
    return (
      `${saudacao} Tudo bem?\n\n` +
      `Quer que emitamos uma nova NFS-e com os *mesmos dados da última* nota autorizada?\n\n` +
      `Responda *sim* para repetir ou envie os dados da nova nota.\n` +
      `Digite *ajuda* para instruções.`
    );
  }
  return (
    `${saudacao} Tudo bem?\n\n` +
    `Posso ajudar com a emissão da NFS-e. Envie os dados aos poucos — vou reunindo tudo.\n\n` +
    `Preciso de: nome do cliente, CPF/CNPJ, valor, descrição, data, código do serviço, *cidade* da prestação (ex.: Atibaia) e *endereço do tomador* (logradouro, número, bairro, CEP e cidade).\n` +
    `Digite *ajuda* para ver o formato.`
  );
}

export function buildShortGreetingAck(displayName: string | undefined): string {
  const nome = firstName(displayName);
  return nome ? `Olá de novo, ${nome}!` : "Olá de novo!";
}

export function buildEmissionIntentReply(displayName: string | undefined): string {
  const nome = firstName(displayName);
  const prefix = nome ? `${nome}, ` : "";
  return (
    `${prefix}perfeito! Pode enviar os dados em várias mensagens — informo só o que ainda faltar.\n\n` +
    `Ex.: valor, data, nome do cliente, documento, descrição, código do serviço e cidade da prestação.`
  );
}

/** Turno social (cumprimento / intenção) sem repetir a lista V11A já enviada. */
export function buildContinuesListeningReply(displayName: string | undefined): string {
  const nome = firstName(displayName);
  const prefix = nome ? `${nome}, ` : "";
  return (
    `${prefix}certo! Pode mandar os dados quando quiser — vou reunindo tudo e aviso só o que ainda faltar.`
  );
}

/** Sessão em revisão humana — confiança LLM baixa ou ambiguidade. */
export function buildPendingReviewReply(displayName: string | undefined): string {
  const nome = firstName(displayName);
  const prefix = nome ? `${nome}, ` : "";
  return (
    `${prefix}recebi sua mensagem, mas alguns dados ficaram ambíguos.\n\n` +
    `Nossa equipe vai revisar e retornar em breve. Se preferir, envie os dados um por vez (valor, documento, cidade…).`
  );
}

/** Múltiplos serviços candidatos a partir do hint LLM. */
export function buildServiceAmbiguityReply(
  matches: Array<{ service_code: string; description: string }>,
): string {
  const lines = matches
    .slice(0, 3)
    .map((m) => `* ${m.service_code} — ${m.description}`)
    .join("\n");
  return (
    `Encontrei mais de um serviço parecido:\n\n${lines}\n\n` +
    `Responda com o código do serviço (ex.: 1.01) ou descreva com mais detalhe.`
  );
}

export { CHANNEL_V11A_REQUIRED };
