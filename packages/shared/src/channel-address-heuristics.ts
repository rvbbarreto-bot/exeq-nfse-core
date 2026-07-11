import { resolveMunicipioIbgeFromText } from "./pilot-municipios.js";
import { isValidTomadorName, onlyDigits } from "./channel-labeled-parser.js";
import { isValidTomadorDocument } from "./validation.js";

/** Telefone BR (10–11 dígitos) — não confundir com CPF/CNPJ válido. */
export function looksLikePhoneNumber(text: string): boolean {
  const d = onlyDigits(text);
  if (d.length !== 10 && d.length !== 11) return false;

  if (d.length === 11 && isValidTomadorDocument(d)) return false;

  const ddd = Number(d.substring(0, 2));
  if (ddd < 11 || ddd > 99) return false;

  if (d.length === 11 && d.charAt(2) === "9") return true;
  if (d.length === 10 && Number(d.charAt(2)) >= 2) return true;

  return false;
}

/** Número do imóvel — rejeita CPF/CNPJ e sequências longas. */
export function isValidAddressNumber(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length === 11 || digits.length === 14) return false;
  if (value.trim().length > 10) return false;
  return /^\d+[a-z0-9-]*$/i.test(value.trim());
}

/** "Rua José Florido 108" → logradouro + número. */
export function parseStreetAndNumber(text: string): { street?: string; number?: string } {
  const normalized = text.trim().replace(/\s+/g, " ");
  if (!normalized) return {};

  const trailingNumber = normalized.match(/^(.+?)\s+(\d+[a-z0-9-]*)$/i);
  if (trailingNumber) {
    const number = trailingNumber[2]!;
    if (looksLikePhoneNumber(number)) return {};
    if (number.length <= 8) {
      return {
        street: trailingNumber[1]!.trim().slice(0, 255),
        number: number.slice(0, 32),
      };
    }
  }

  if (/(?:^|\s)(?:rua|r\.|av\.?|avenida|trav\.?|travessa|alameda|rod\.?|estrada|logradouro)\b/i.test(normalized)) {
    return { street: normalized.slice(0, 255) };
  }

  return {};
}

/** Bairro em texto livre (sem CEP, telefone ou nome de cidade). */
const DISTRICT_PREFIX_RE =
  /\b(jardim|vila|parque|centro|bairro|conjunto|residencial|ch[aá]cara|loteamento|village|park|setor|quadra)\b/i;

export function looksLikeDistrictName(text: string): boolean {
  const normalized = text.trim().replace(/\s+/g, " ");
  if (normalized.length < 3) return false;
  if (looksLikePhoneNumber(normalized)) return false;
  if (onlyDigits(normalized).length === 8) return false;
  if (/^\d+[a-z0-9-]*$/i.test(normalized)) return false;
  if (resolveMunicipioIbgeFromText(normalized)) return false;
  if (/(?:^|\s)(?:rua|r\.|av\.?|avenida|trav\.?|travessa|alameda|rod\.?|estrada)\b/i.test(normalized)) {
    return false;
  }
  if (!/^[\p{L}\d\s.'-]+$/u.test(normalized)) return false;

  const words = normalized.split(/\s+/);
  if (words.length >= 4) return false;

  if (DISTRICT_PREFIX_RE.test(normalized)) return true;

  if (words.length === 2 && /\b(da|de|do|dos|das)\b/i.test(normalized)) {
    return true;
  }

  return words.length === 1 && /^centro$/i.test(normalized);
}

/** Cidade do tomador em texto livre (ex.: Atibaia). */
export function looksLikeCityName(text: string): boolean {
  const normalized = text.trim().replace(/\s+/g, " ");
  if (normalized.length < 3) return false;
  if (resolveMunicipioIbgeFromText(normalized)) return true;
  if (looksLikePhoneNumber(normalized)) return false;
  if (onlyDigits(normalized).length === 8) return false;
  if (parseStreetAndNumber(normalized).street) return false;
  if (looksLikeDistrictName(normalized)) return false;
  if (/^\d/.test(normalized)) return false;
  const words = normalized.split(/\s+/);
  if (words.length >= 4) return false;
  if (words.length === 1) return /^[\p{L}]{3,}$/u.test(normalized);
  return false;
}

/** Data compactada DDMMAAAA (ex.: 22062026 de 22/06/2026). */
export function looksLikeDateCompact8(digits: string): boolean {
  if (digits.length !== 8) return false;
  const dd = Number(digits.slice(0, 2));
  const mm = Number(digits.slice(2, 4));
  const yyyy = Number(digits.slice(4, 8));
  if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return false;
  if (yyyy < 1990 || yyyy > 2100) return false;
  return true;
}

/** CEP em linha livre (ex.: 12943480) — não confundir com data ou telefone. */
export function looksLikeBrazilianZipCode(text: string): boolean {
  const d = onlyDigits(text);
  if (d.length !== 8) return false;
  if (looksLikeDateCompact8(d)) return false;
  if (looksLikePhoneNumber(text)) return false;
  return true;
}

const SERVICE_DESC_HINTS =
  /\b(manuten[cç][aã]o|consultoria|desenvolvimento|assessoria|treinamento|instala[cç][aã]o|reparo|servi[cç]o|servico|software|computador|contabilidade|advocacia|limpeza|transporte|hospedagem)\b/i;

/** Nome de pessoa em bloco livre — não confundir com endereço ou documento. */
export function looksLikePersonName(text: string): boolean {
  const normalized = text.trim();
  if (!isValidTomadorName(normalized)) return false;
  if (SERVICE_DESC_HINTS.test(normalized)) return false;
  if (looksLikePhoneNumber(normalized)) return false;
  if (onlyDigits(normalized).length === 8) return false;
  const docDigits = onlyDigits(normalized);
  if (docDigits.length === 11 || docDigits.length === 14) return false;
  if (parseStreetAndNumber(normalized).street) return false;
  if (looksLikeDistrictName(normalized)) return false;
  if (looksLikeCityName(normalized)) return false;
  if (/^\d{1,2}(\.\d{2}){1,2}$/.test(normalized.replace(/\s/g, ""))) return false;
  return true;
}
