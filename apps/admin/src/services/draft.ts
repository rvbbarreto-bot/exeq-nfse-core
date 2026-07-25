import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import {
  defaultIntermediarioFields,
  defaultTomadorPersonFields,
  type IntermediarioFields,
  type TomadorPersonFields,
} from "../lib/pessoas-form.js";
import { defaultServicoFormFields, type ServicoFormFields } from "../lib/servico-form.js";
import { defaultTomadorFields, type TomadorFormFields } from "../lib/tomador-form.js";
import { defaultValoresFormFields, type ValoresFormFields } from "../lib/valores-form.js";
import {
  resolveActiveTab,
  type WizardTabId,
} from "../lib/wizard-navigation.js";

export type NfseDraftPayload = {
  provider_id: string;
  customer_id: string;
  service_id: string;
  ibge_code: string;
  competence_date: string;
  amount_cents: number;
  description: string;
  fiscal_profile_name: string;
  activeTab: WizardTabId;
  updated_at: string;
  tomador: TomadorFormFields;
  tomador_person: TomadorPersonFields;
  intermediario: IntermediarioFields;
  servico: ServicoFormFields;
  valores: ValoresFormFields;
  /** Legado — migrado para activeTab ao carregar. */
  step?: number;
};

interface NfseDraftDb extends DBSchema {
  drafts: {
    key: string;
    value: NfseDraftPayload;
  };
}

const DB_NAME = "exeq-admin";
const STORE = "drafts";
const DRAFT_KEY = "nfse-new";
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<NfseDraftDb>> | null = null;

function getDb(): Promise<IDBPDatabase<NfseDraftDb>> {
  if (!dbPromise) {
    dbPromise = openDB<NfseDraftDb>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE);
        }
        if (oldVersion < 2) {
          // rascunhos v1 continuam legiveis; campos tomador recebem default ao carregar
        }
      },
    });
  }
  return dbPromise;
}

function normalizeDraft(raw: Partial<NfseDraftPayload> | undefined): NfseDraftPayload | null {
  if (!raw?.provider_id && !raw?.customer_id) return null;
  return {
    provider_id: raw.provider_id ?? "",
    customer_id: raw.customer_id ?? "",
    service_id: raw.service_id ?? "",
    ibge_code: raw.ibge_code ?? "3550308",
    competence_date: raw.competence_date ?? new Date().toISOString().slice(0, 10),
    amount_cents: raw.amount_cents ?? 0,
    description: raw.description ?? "",
    fiscal_profile_name: raw.fiscal_profile_name ?? "padrao",
    activeTab: resolveActiveTab({
      activeTab: raw.activeTab,
      step: raw.step,
    }),
    updated_at: raw.updated_at ?? new Date().toISOString(),
    tomador: { ...defaultTomadorFields(), ...raw.tomador },
    tomador_person: { ...defaultTomadorPersonFields(), ...raw.tomador_person },
    intermediario: { ...defaultIntermediarioFields(), ...raw.intermediario },
    servico: { ...defaultServicoFormFields(), ...raw.servico },
    valores: { ...defaultValoresFormFields(), ...raw.valores },
    step: raw.step,
  };
}

export async function loadNfseDraft(): Promise<NfseDraftPayload | null> {
  const db = await getDb();
  const raw = await db.get(STORE, DRAFT_KEY);
  return normalizeDraft(raw ?? undefined);
}

export async function saveNfseDraft(payload: NfseDraftPayload): Promise<void> {
  const db = await getDb();
  const { step: _legacy, ...rest } = payload;
  await db.put(STORE, { ...rest, updated_at: new Date().toISOString() }, DRAFT_KEY);
}

export async function clearNfseDraft(): Promise<void> {
  const db = await getDb();
  await db.delete(STORE, DRAFT_KEY);
}

/** Exportado para testes — normaliza rascunho legado ou atual. */
export { normalizeDraft as normalizeNfseDraftForTest };
