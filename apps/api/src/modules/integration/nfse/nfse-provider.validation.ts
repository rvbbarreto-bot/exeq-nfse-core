import type { ExeqNfseV1, NfseProviderKind } from "@exeq/shared";
import { prevalidateExeqNfseV1ForFocus } from "@exeq/shared";
import { mapExeqNfseV1ToFocusNfsen } from "../focus/focus-nfsen.adapter.js";
import { mapExeqNfseV1ToBethaRps } from "./betha/betha-nfse.adapter.js";
import type { NfsePreviewResult, NfseValidationResult } from "./nfse-provider.types.js";

function toValidationIssues(
  issues: { field: string; code: string; message: string }[],
): NfseValidationResult["issues"] {
  return issues.map((i) => ({ field: i.field, code: i.code, message: i.message }));
}

function runAdapterDryRun(
  payload: ExeqNfseV1,
  kind: NfseProviderKind,
): { adapter_ok: boolean; warnings: string[]; focus_payload_sample?: Record<string, unknown> } {
  const warnings: string[] = [];
  try {
    if (kind === "focus_nacional") {
      const mapped = mapExeqNfseV1ToFocusNfsen(payload);
      return { adapter_ok: true, warnings, focus_payload_sample: mapped as unknown as Record<string, unknown> };
    }
    if (kind === "betha") {
      mapExeqNfseV1ToBethaRps(payload, "preview-dry-run");
      warnings.push("Betha: validacao adapter RPS (modo legado)");
      return { adapter_ok: true, warnings };
    }
    warnings.push(`Provider ${kind}: adapter nao mapeado`);
    return { adapter_ok: false, warnings };
  } catch (err) {
    warnings.push(err instanceof Error ? err.message : "ADAPTER_ERROR");
    return { adapter_ok: false, warnings };
  }
}

/** Validação local + adapter dry-run (sem HTTP ao gateway). */
export function validateNfsePayload(
  payload: ExeqNfseV1,
  providerKind: NfseProviderKind,
): NfseValidationResult {
  const issues = toValidationIssues(prevalidateExeqNfseV1ForFocus(payload));
  const adapter = runAdapterDryRun(payload, providerKind);
  for (const w of adapter.warnings) {
    if (!adapter.adapter_ok) {
      issues.push({ field: "adapter", code: "ADAPTER_FAILED", message: w });
    }
  }
  return {
    valid: issues.length === 0 && adapter.adapter_ok,
    issues,
    adapter_ok: adapter.adapter_ok,
  };
}

export function previewNfsePayload(
  payload: ExeqNfseV1,
  providerKind: NfseProviderKind,
): NfsePreviewResult {
  const validation = validateNfsePayload(payload, providerKind);
  const adapter = runAdapterDryRun(payload, providerKind);
  return {
    provider_kind: providerKind,
    validation,
    adapter_ok: adapter.adapter_ok,
    focus_payload_sample: adapter.focus_payload_sample,
    warnings: adapter.warnings.length > 0 ? adapter.warnings : undefined,
  };
}
