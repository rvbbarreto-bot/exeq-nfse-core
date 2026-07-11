/** Remove recursivamente campos undefined, null e string vazia antes do envio à Focus. */
export function sanitizePayload<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => [
        k,
        v && typeof v === "object" && !Array.isArray(v)
          ? sanitizePayload(v as Record<string, unknown>)
          : v,
      ])
      .filter(([, v]) => {
        if (v && typeof v === "object" && !Array.isArray(v)) {
          return Object.keys(v as object).length > 0;
        }
        return true;
      }),
  ) as Partial<T>;
}
