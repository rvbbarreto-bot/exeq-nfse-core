/** CEP validado em emissões reais / SEFIN por município piloto. */
export const CANONICAL_CEP_BY_IBGE: Record<string, string> = {
  /** Atibaia — Jardim Alvinópolis (emissões prod. autorizadas). */
  "3504107": "12943480",
};

/** CEPs legados de homolog que geram E0240 na SEFIN. */
const DEPRECATED_CEP_BY_IBGE: Record<string, string> = {
  "3504107": "12940000",
};

export function isDeprecatedTomadorCepForIbge(zip: string, ibge: string | undefined): boolean {
  if (!ibge || ibge.length !== 7) return false;
  const digits = zip.replace(/\D/g, "");
  return DEPRECATED_CEP_BY_IBGE[ibge] === digits;
}

/** Corrige par CEP × IBGE incoerente conhecido (Focus E0240). */
export function coerceTomadorZipForIbge(zip: string, ibge: string | undefined): string {
  const digits = zip.replace(/\D/g, "");
  if (!ibge || ibge.length !== 7 || digits.length !== 8) return digits;
  if (isDeprecatedTomadorCepForIbge(digits, ibge)) {
    return CANONICAL_CEP_BY_IBGE[ibge] ?? digits;
  }
  return digits;
}
