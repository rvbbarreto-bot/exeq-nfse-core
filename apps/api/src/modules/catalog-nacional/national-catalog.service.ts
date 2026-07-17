import type { Sql } from "../../db/client.js";
import { normalizeText } from "../../lib/text-normalize.js";

export type NationalServiceItem = {
  codigo: string;
  grupo: string;
  subgrupo: string;
  descricao: string;
};

export type NationalNbsItem = {
  codigo: string;
  descricao: string;
};

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

export function clampCatalogLimit(limit?: number): number {
  if (limit == null || Number.isNaN(limit)) return DEFAULT_LIMIT;
  return Math.min(Math.max(Math.trunc(limit), 1), MAX_LIMIT);
}

function escapeIlike(term: string): string {
  return term.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

/** Catálogo nacional — Código de Tributação Nacional (Anexo B). */
export async function searchNationalServices(
  db: Sql,
  q?: string,
  limit = DEFAULT_LIMIT,
): Promise<NationalServiceItem[]> {
  const capped = clampCatalogLimit(limit);
  const term = q?.trim() ? normalizeText(q) : "";

  if (!term) {
    return db<NationalServiceItem[]>`
      SELECT codigo, grupo, subgrupo, descricao
      FROM exeq_core.national_service_catalog
      ORDER BY codigo
      LIMIT ${capped}
    `;
  }

  const pattern = `%${escapeIlike(term)}%`;
  return db<NationalServiceItem[]>`
    SELECT codigo, grupo, subgrupo, descricao
    FROM exeq_core.national_service_catalog
    WHERE busca_rapida ILIKE ${pattern} ESCAPE '\\'
       OR lower(codigo) LIKE ${pattern}
       OR replace(codigo, '.', '') LIKE ${term.replace(/\./g, "")}
    ORDER BY
      similarity(busca_rapida, ${term}) DESC,
      codigo ASC
    LIMIT ${capped}
  `;
}

/** Catálogo nacional — Item NBS. */
export async function searchNbs(
  db: Sql,
  q?: string,
  limit = DEFAULT_LIMIT,
): Promise<NationalNbsItem[]> {
  const capped = clampCatalogLimit(limit);
  const term = q?.trim() ? normalizeText(q) : "";

  if (!term) {
    return db<NationalNbsItem[]>`
      SELECT codigo, descricao
      FROM exeq_core.national_nbs_catalog
      ORDER BY codigo
      LIMIT ${capped}
    `;
  }

  const pattern = `%${escapeIlike(term)}%`;
  return db<NationalNbsItem[]>`
    SELECT codigo, descricao
    FROM exeq_core.national_nbs_catalog
    WHERE busca_rapida ILIKE ${pattern} ESCAPE '\\'
       OR lower(codigo) LIKE ${pattern}
       OR replace(codigo, '.', '') LIKE ${term.replace(/\./g, "")}
    ORDER BY
      similarity(busca_rapida, ${term}) DESC,
      codigo ASC
    LIMIT ${capped}
  `;
}
