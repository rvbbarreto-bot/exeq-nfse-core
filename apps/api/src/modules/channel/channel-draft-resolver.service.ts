import type { ChannelDraft } from "@exeq/shared";
import {
  applyTomadorCityToAddress,
  ChannelBusinessError,
  expandServiceCodeLookupCandidates,
  isValidTomadorDocument,
  isWhatsAppTomadorComplete,
  looksLikeFiscalServiceCode,
  mergeChannelDraftPatch,
  normalizeIbge,
  normalizeServiceCode,
  onlyDigits,
  parseAmountCentsFromLabel,
  parseCompetenceIsoFromLabel,
  parseServiceCodeFromText,
  resolveMunicipioIbgeFromText,
} from "@exeq/shared";
import type { Sql } from "../../db/client.js";
import { createCustomer, DuplicateDocumentError, getCustomer, updateCustomer } from "../master-data/master-data.service.js";
import { resolveMunicipioIbgeFromDb } from "./ibge-lookup.service.js";
import { resolveServiceFromHint } from "./service-catalog-search.service.js";

export async function findCustomerIdByDocument(
  db: Sql,
  tenantId: string,
  document: string,
): Promise<string | null> {
  const doc = onlyDigits(document);
  const [row] = await db<{ id: string }[]>`
    SELECT id FROM exeq_core.customers
    WHERE tenant_id = ${tenantId}::uuid AND document = ${doc}
    LIMIT 1
  `;
  return row?.id ?? null;
}

type PortalCustomerRow = {
  id: string;
  document: string;
  name: string;
  address: Record<string, unknown> | null;
};

function customerAddressScore(address: Record<string, unknown> | null | undefined): number {
  if (!address) return 0;
  let score = 0;
  if (String(address.street ?? "").trim()) score += 2;
  if (String(address.number ?? "").trim()) score += 1;
  if (String(address.district ?? "").trim()) score += 1;
  if (onlyDigits(String(address.zip_code ?? "")).length === 8) score += 2;
  if (String(address.ibge_code ?? "").length === 7) score += 2;
  return score;
}

async function findPortalCustomersByName(
  db: Sql,
  tenantId: string,
  name: string,
): Promise<PortalCustomerRow[]> {
  const normalized = name.trim();
  if (normalized.length < 3) return [];
  return db<PortalCustomerRow[]>`
    SELECT id, document, name, address
    FROM exeq_core.customers
    WHERE tenant_id = ${tenantId}::uuid
      AND is_active = true
      AND lower(trim(name)) = lower(trim(${normalized}))
    ORDER BY updated_at DESC
  `;
}

async function linkTomadorFromPortalCustomer(
  db: Sql,
  tenantId: string,
  next: ChannelDraft,
): Promise<void> {
  if (next.customer_id) return;

  const whatsappComplete = isWhatsAppTomadorComplete(next);
  const docDigits = onlyDigits(next.tomador_document ?? "");

  const linkCustomerId = async (customerId: string) => {
    next.customer_id = customerId;
    if (whatsappComplete) return;

    const customer = await getCustomer(db, tenantId, customerId);
    if (!next.tomador_document?.trim() && customer.document) {
      next.tomador_document = customer.document;
    }
    if (!next.tomador_name?.trim()) next.tomador_name = customer.name;
    if (customer.address) {
      next.tomador_address = mergeTomadorAddressPreferInbound(
        next.tomador_address,
        customer.address,
      );
    }
  };

  // 1. Busca por documento (prioridade máxima) — só vincula FK, não sobrescreve WhatsApp
  if (docDigits && isValidTomadorDocument(docDigits)) {
    const customerId = await findCustomerIdByDocument(db, tenantId, docDigits);
    if (customerId) {
      await linkCustomerId(customerId);
      return;
    }
  }

  // 2. Busca por nome (fallback) — nunca sobrescreve identidade/endereço já informados
  if (!next.tomador_name?.trim() || next.tomador_name.trim().length < 10) return;

  const matches = await findPortalCustomersByName(db, tenantId, next.tomador_name);
  if (matches.length === 0) return;

  let chosen = matches[0]!;
  if (matches.length > 1) {
    const byDoc = docDigits ? matches.find((m) => m.document === docDigits) : undefined;
    if (byDoc) {
      chosen = byDoc;
    } else {
      chosen = [...matches].sort(
        (a, b) => customerAddressScore(b.address) - customerAddressScore(a.address),
      )[0]!;
    }
  }

  if (
    next.tomador_document &&
    isValidTomadorDocument(next.tomador_document) &&
    chosen.document !== onlyDigits(next.tomador_document)
  ) {
    return;
  }

  await linkCustomerId(chosen.id);
}

export async function findServiceIdByCode(
  db: Sql,
  tenantId: string,
  serviceCode: string,
  hint?: string,
): Promise<string | null> {
  const normalized = normalizeServiceCode(serviceCode);
  if (!normalized) return null;

  const stripLeadingZeros = (code: string) =>
    code.replace(/^(\d{1,2})\.0+/, "$1.").replace(/^0+(\d)/, "$1");

  const candidates = expandServiceCodeLookupCandidates(normalized).flatMap((code) => [
    code,
    stripLeadingZeros(code),
    `0${code}`,
  ]).filter((v, i, arr) => v && arr.indexOf(v) === i);

  for (const code of candidates) {
    const [row] = await db<{ id: string }[]>`
      SELECT id FROM exeq_core.service_catalog_items
      WHERE tenant_id = ${tenantId}::uuid
        AND is_active = true
        AND (
          service_code = ${code}
          OR REPLACE(service_code, '.', '') = ${code.replace(/\./g, "")}
          OR service_code = ${stripLeadingZeros(code)}
        )
      LIMIT 1
    `;
    if (row?.id) return row.id;
  }

  if (hint?.trim()) {
    const resolved = await resolveServiceFromHint(db, tenantId, hint);
    if (resolved.service_id) return resolved.service_id;
  }

  return null;
}

function promoteInvalidServiceCodeToHint(next: ChannelDraft): void {
  if (!next.service_code || looksLikeFiscalServiceCode(next.service_code)) return;
  if (!next.service_hint) next.service_hint = next.service_code.slice(0, 255);
  delete next.service_code;
}

function mergeTomadorAddressPreferInbound(
  inbound: ChannelDraft["tomador_address"] | undefined,
  fromCustomer:
    | {
        street?: string;
        number?: string;
        complement?: string;
        district?: string;
        zip_code?: string;
        ibge_code?: string;
        uf?: string;
      }
    | undefined,
): ChannelDraft["tomador_address"] | undefined {
  const merged = { ...(inbound ?? {}) };

  const fill = <K extends keyof NonNullable<ChannelDraft["tomador_address"]>>(
    key: K,
    value: NonNullable<ChannelDraft["tomador_address"]>[K] | undefined,
  ) => {
    const current = merged[key];
    if (typeof current === "string" && current.trim()) return;
    if (value === undefined || value === null) return;
    if (typeof value === "string" && !value.trim()) return;
    merged[key] = value;
  };

  if (fromCustomer) {
    fill("street", fromCustomer.street);
    fill("number", fromCustomer.number);
    fill("complement", fromCustomer.complement);
    fill("district", fromCustomer.district);
    fill("zip_code", fromCustomer.zip_code?.replace(/\D/g, ""));
    if (!inbound?.city_name?.trim()) {
      fill("ibge_code", fromCustomer.ibge_code);
    }
    fill("state", fromCustomer.uf?.toUpperCase());
  }

  return Object.values(merged).some((v) => typeof v === "string" && v.trim()) ? merged : undefined;
}

async function resolveTomadorCityIbge(
  db: Sql,
  draft: ChannelDraft,
): Promise<ChannelDraft["tomador_address"] | undefined> {
  const addr = draft.tomador_address;
  if (!addr) return undefined;

  const cityHint = addr.city_name?.trim();
  if (cityHint) {
    const ibgeFromCity =
      (await resolveMunicipioIbgeFromDb(db, cityHint)) ?? resolveMunicipioIbgeFromText(cityHint);
    if (ibgeFromCity) {
      return { ...addr, ibge_code: ibgeFromCity, city_name: undefined };
    }
  }

  if (normalizeIbge(addr.ibge_code)) return addr;

  return addr;
}

/** Preenche campos V11A/tomador quando o draft já tem FKs de master data (PATCH n8n/cutover). */
export async function enrichChannelDraftFromMasterDataLinks(
  db: Sql,
  tenantId: string,
  draft: ChannelDraft,
): Promise<ChannelDraft> {
  const next: ChannelDraft = { ...draft };

  if (next.customer_id) {
    try {
      const customer = await getCustomer(db, tenantId, next.customer_id);
      if (!next.tomador_name?.trim()) next.tomador_name = customer.name;
      if (!next.tomador_document?.trim()) next.tomador_document = customer.document;
      if (!isWhatsAppTomadorComplete(next) && customer.address) {
        next.tomador_address = mergeTomadorAddressPreferInbound(
          next.tomador_address,
          customer.address as {
            street?: string;
            number?: string;
            complement?: string;
            district?: string;
            zip_code?: string;
            ibge_code?: string;
            uf?: string;
          },
        );
      }
    } catch {
      /* customer ausente — mantém draft */
    }
  }

  if (next.service_id && !next.service_code) {
    const [svc] = await db<{ service_code: string }[]>`
      SELECT service_code FROM exeq_core.service_catalog_items
      WHERE tenant_id = ${tenantId}::uuid AND id = ${next.service_id}::uuid
      LIMIT 1
    `;
    if (svc?.service_code) next.service_code = svc.service_code;
  }

  return next;
}

/** Resolve tomador/serviço a partir dos campos V11A no draft (lookup ou create tomador). */
export async function resolveChannelDraftIds(
  db: Sql,
  tenantId: string,
  draft: ChannelDraft,
): Promise<ChannelDraft> {
  let next = await enrichChannelDraftFromMasterDataLinks(db, tenantId, draft);

  if (next.tomador_address) {
    next.tomador_address = (await resolveTomadorCityIbge(db, next)) ?? next.tomador_address;
  }

  promoteInvalidServiceCodeToHint(next);

  await linkTomadorFromPortalCustomer(db, tenantId, next);

  if (!next.tomador_document) {
    delete next.customer_id;
  }

  if (!next.customer_id && next.tomador_document && next.tomador_name) {
    if (!isValidTomadorDocument(next.tomador_document)) {
      return next;
    }

    const doc = onlyDigits(next.tomador_document);
    let customerId = await findCustomerIdByDocument(db, tenantId, doc);

    if (!customerId) {
      try {
        const created = await createCustomer(db, tenantId, {
          document: doc,
          name: next.tomador_name,
          email: next.tomador_email?.includes("@") ? next.tomador_email : undefined,
          address: {
            street: next.tomador_address?.street,
            number: next.tomador_address?.number,
            complement: next.tomador_address?.complement,
            district: next.tomador_address?.district,
            zip_code: next.tomador_address?.zip_code,
            ibge_code: next.tomador_address?.ibge_code,
            uf: next.tomador_address?.state,
          },
        });
        customerId = created.id;
      } catch (err) {
        if (err instanceof DuplicateDocumentError) {
          customerId = await findCustomerIdByDocument(db, tenantId, doc);
        } else if (err instanceof Error && err.message === "INVALID_DOCUMENT") {
          throw new ChannelBusinessError("INVALID_DOCUMENT", { document: doc });
        } else {
          throw err;
        }
      }
    }

    if (customerId) {
      next.customer_id = customerId;
      const customer = await getCustomer(db, tenantId, customerId);
      if (!isWhatsAppTomadorComplete(next) && customer.address) {
        next.tomador_address = mergeTomadorAddressPreferInbound(
          next.tomador_address,
          customer.address,
        );
      }
      if (next.tomador_address && hasTomadorAddressFields(next.tomador_address)) {
        await updateCustomer(db, tenantId, customerId, {
          name: next.tomador_name,
          email: next.tomador_email?.includes("@") ? next.tomador_email : undefined,
          address: {
            street: next.tomador_address.street,
            number: next.tomador_address.number,
            complement: next.tomador_address.complement,
            district: next.tomador_address.district,
            zip_code: next.tomador_address.zip_code?.replace(/\D/g, ""),
            ibge_code: next.tomador_address.ibge_code,
            uf: next.tomador_address.state,
          },
        });
      }
      await getCustomer(db, tenantId, customerId);
    }
  }

  if (!next.service_id && next.service_code) {
    const serviceId = await findServiceIdByCode(
      db,
      tenantId,
      next.service_code,
      next.description ?? next.service_hint,
    );
    if (serviceId) {
      next.service_id = serviceId;
    }
  }

  if (!next.service_id && next.description?.trim()) {
    const resolved = await resolveServiceFromHint(db, tenantId, next.description);
    if (resolved.service_id) {
      next.service_id = resolved.service_id;
      if (resolved.service_code) next.service_code = resolved.service_code;
    }
  }

  if (!next.ibge_code && next.city_hint) {
    const ibge = await resolveMunicipioIbgeFromDb(db, next.city_hint);
    if (ibge) next.ibge_code = ibge;
  }

  if (next.tomador_address) {
    next.tomador_address = (await resolveTomadorCityIbge(db, next)) ?? next.tomador_address;
  }

  if (!next.service_id && next.service_hint) {
    const resolved = await resolveServiceFromHint(db, tenantId, next.service_hint);
    if (resolved.service_id) {
      next.service_id = resolved.service_id;
      if (resolved.service_code) next.service_code = resolved.service_code;
      if (next.conversation_flags?.service_ambiguous_options) {
        next.conversation_flags = {
          ...next.conversation_flags,
          service_ambiguous_options: undefined,
        };
      }
    } else if (resolved.ambiguous_matches?.length) {
      next.conversation_flags = {
        ...next.conversation_flags,
        service_ambiguous_options: resolved.ambiguous_matches.map((m) => ({
          service_code: m.service_code,
          description: m.description,
        })),
      };
    }
  }

  return next;
}

function hasTomadorAddressFields(addr: NonNullable<ChannelDraft["tomador_address"]>): boolean {
  return Boolean(
    addr.street?.trim() &&
      addr.number?.trim() &&
      addr.district?.trim() &&
      addr.zip_code?.replace(/\D/g, "").length === 8 &&
      addr.ibge_code?.length === 7,
  );
}

/** Aplica campos rotulados V11A ao draft canônico de emissão. */
export function applyLabeledFieldsToDraft(
  draft: ChannelDraft,
  labeled: {
    tomador_name?: string;
    tomador_document?: string;
    amount_label?: string;
    description?: string;
    competence_label?: string;
    service_code?: string;
    ibge_code?: string;
    tomador_email?: string;
    tomador_street?: string;
    tomador_number?: string;
    tomador_complement?: string;
    tomador_district?: string;
    tomador_city_ibge?: string;
    tomador_state?: string;
    tomador_zip?: string;
  },
): ChannelDraft {
  const next: ChannelDraft = { ...draft };

  if (labeled.tomador_name) next.tomador_name = labeled.tomador_name;
  if (labeled.tomador_document) next.tomador_document = labeled.tomador_document;

  const amount = parseAmountCentsFromLabel(labeled.amount_label);
  if (amount != null && amount > 0) next.amount_cents = amount;

  if (labeled.description) next.description = labeled.description.slice(0, 2000);

  const competence = parseCompetenceIsoFromLabel(labeled.competence_label);
  if (competence) next.competence_date = competence;

  const ibge = normalizeIbge(labeled.ibge_code);
  if (ibge) next.ibge_code = ibge;

  const serviceCode = normalizeServiceCode(labeled.service_code);
  if (serviceCode) next.service_code = serviceCode;
  const parsedService = parseServiceCodeFromText(labeled.service_code);
  if (parsedService.service_hint && !next.service_hint) next.service_hint = parsedService.service_hint;
  if (parsedService.description && !next.description) next.description = parsedService.description;

  if (labeled.tomador_email) next.tomador_email = labeled.tomador_email;

  const hasAddress =
    labeled.tomador_street ||
    labeled.tomador_number ||
    labeled.tomador_complement ||
    labeled.tomador_district ||
    labeled.tomador_zip ||
    labeled.tomador_city_ibge ||
    labeled.tomador_state;

  if (hasAddress) {
    const addr: NonNullable<ChannelDraft["tomador_address"]> = {};
    if (labeled.tomador_street) addr.street = labeled.tomador_street;
    if (labeled.tomador_number) addr.number = labeled.tomador_number;
    if (labeled.tomador_complement) addr.complement = labeled.tomador_complement;
    if (labeled.tomador_district) addr.district = labeled.tomador_district;
    if (labeled.tomador_zip) addr.zip_code = onlyDigits(labeled.tomador_zip);
    if (labeled.tomador_state) addr.state = labeled.tomador_state.toUpperCase();
    if (labeled.tomador_city_ibge) applyTomadorCityToAddress(addr, labeled.tomador_city_ibge);
    next.tomador_address = mergeChannelDraftPatch(next, { tomador_address: addr }).tomador_address;
  }

  return next;
}
