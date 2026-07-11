import { assertFactoryNfAmountCap } from "@exeq/shared";
import { env } from "../../config/env.js";

/** PO: testes automatizados da fábrica (POST /v1/nf/issues, scripts homolog). Canal WhatsApp não usa este guard. */
export function enforceFactoryNfAmountCap(amountCents: number): void {
  if (env.FOCUS_MOCK) return;
  const cap = env.FACTORY_NF_AMOUNT_CAP_CENTS;
  if (cap <= 0) return;
  assertFactoryNfAmountCap(amountCents, cap);
}
