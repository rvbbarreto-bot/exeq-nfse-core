/** Helpers de exibição do catálogo nacional (CTN / NBS). */

export type NationalServiceOption = {
  codigo: string;
  grupo: string;
  subgrupo: string;
  descricao: string;
};

export type NationalNbsOption = {
  codigo: string;
  descricao: string;
};

export function mapNationalTaxCodeToLc116(codigo: string): string | null {
  const m = /^(\d{2})\.(\d{2})\.(\d{2})$/.exec(codigo.trim());
  if (!m) return null;
  return `${Number(m[1])}.${m[2]}`;
}

/** Resolve service_id do tenant a partir do Código de Tributação Nacional (ex.: 01.07.01 → 1.07). */
export function resolveServiceIdFromNationalCode(
  codigo: string,
  services: Array<{ id: string; service_code: string }>,
): string | undefined {
  const lc116 = mapNationalTaxCodeToLc116(codigo);
  if (!lc116) return undefined;
  const match = services.find(
    (s) => s.service_code === lc116 || s.service_code === codigo.replace(/^0/, ""),
  );
  return match?.id;
}

/** Formato PO: "01.07.01 - descrição completa" */
export function formatNationalServiceLabel(item: Pick<NationalServiceOption, "codigo" | "descricao">): string {
  return `${item.codigo} - ${item.descricao}`;
}

export function formatNationalServiceSupportText(
  item: Pick<NationalServiceOption, "grupo" | "subgrupo">,
): string {
  const parts = [item.grupo, item.subgrupo].map((p) => p.trim()).filter(Boolean);
  return parts.join(" › ");
}

export function formatNbsLabel(item: Pick<NationalNbsOption, "codigo" | "descricao">): string {
  return `${item.codigo} - ${item.descricao}`;
}
