import type { FiscalPreviewRequest, FiscalPreviewResponse, TaxResolveResponse } from "@exeq/shared";
import { mergeEmitTomadorIntoCustomer } from "@exeq/shared";
import type { Sql } from "../../db/client.js";
import { getProvider, getCustomer, getServiceCatalogItem } from "../master-data/master-data.service.js";
import { resolveTaxParams, TaxRuleNotFoundError } from "./tax-resolve.service.js";
import { createMunicipalRulesService } from "./municipal-rules/municipal-rules.service.js";
import { buildExeqNfseV1 } from "../issuance/build-nfse-v1.js";
import { isFeatureEnabled, FeatureFlagDisabledError } from "./feature-flags.service.js";
import { resolveNfseProviderKind } from "../integration/nfse/nfse-provider.resolver.js";
import { resolveNfseCredentials } from "../integration/nfse/nfse-credentials.service.js";
import { getNfseProvider } from "../integration/nfse/nfse-provider.factory.js";
import { mapPrevalidateCodeToOperatorMessage } from "../integration/nfse/nfse-error-mapper.js";
import { emitTaxPreviewFailed } from "../../observability/fiscal-telemetry.js";
import { publishFiscalEvent } from "./fiscal-event-bus.js";
import { env } from "../../config/env.js";
import { computeFiscalPreviewBreakdown } from "./fiscal-engine.adapter.js";

export async function previewFiscalEmission(
  db: Sql,
  tenantId: string,
  input: FiscalPreviewRequest,
): Promise<FiscalPreviewResponse> {
  const previewEnabled =
    env.FISCAL_PREVIEW_FORCE_ENABLED ||
    (await isFeatureEnabled(db, tenantId, "FEATURE_PREVIEW_TAX"));

  if (!previewEnabled) {
    throw new FeatureFlagDisabledError("FEATURE_PREVIEW_TAX");
  }

  const nfseProviderKind = await resolveNfseProviderKind(db, input.ibge_code);
  const credentials = await resolveNfseCredentials(db, tenantId, nfseProviderKind, input.ibge_code);
  const providerRow = await getProvider(db, tenantId, input.provider_id);
  const customerRow = await getCustomer(db, tenantId, input.customer_id);
  const customer = mergeEmitTomadorIntoCustomer(customerRow, input.tomador);
  const service = await getServiceCatalogItem(db, tenantId, input.service_id);

  let tax: TaxResolveResponse;
  try {
    tax = await resolveTaxParams(db, tenantId, {
      ibge_code: input.ibge_code,
      service_code: service.service_code,
      tax_regime: providerRow.tax_regime,
      competence_date: input.competence_date,
      fiscal_profile_name: input.fiscal_profile_name,
    });
  } catch (err) {
    if (err instanceof TaxRuleNotFoundError) {
      emitTaxPreviewFailed({ tenant_id: tenantId, error: "TAX_RULE_NOT_FOUND" });
      await publishFiscalEvent("fiscal.tax.preview_failed", {
        tenant_id: tenantId,
        error: "TAX_RULE_NOT_FOUND",
        ibge_code: input.ibge_code,
        service_id: input.service_id,
      });
      throw err;
    }
    throw err;
  }

  const municipalRules = await createMunicipalRulesService(db).resolveDtoByIbge(input.ibge_code);
  const internalPayload = buildExeqNfseV1({
    provider: providerRow,
    customer,
    service,
    ibge_code: input.ibge_code,
    competence_date: input.competence_date,
    amount_cents: input.amount_cents,
    tax,
    description: input.description,
    regras_municipais: municipalRules,
  });

  const { engine, tax_breakdown } = await computeFiscalPreviewBreakdown(db, {
    tenantId,
    amount_cents: input.amount_cents,
    competence_date: input.competence_date,
    ibge_code: input.ibge_code,
    service_code: service.service_code,
    tax,
  });
  const nfseProvider = getNfseProvider(nfseProviderKind);
  const providerPreview = await nfseProvider.preview(internalPayload, credentials);

  const operators = providerPreview.validation.issues.map((i) =>
    mapPrevalidateCodeToOperatorMessage(i.code),
  );

  const readyToEmit = providerPreview.validation.valid && providerPreview.adapter_ok;

  if (!readyToEmit) {
    emitTaxPreviewFailed({
      tenant_id: tenantId,
      error: providerPreview.validation.issues[0]?.code ?? "PREVIEW_INVALID",
    });
  }

  return {
    ready_to_emit: readyToEmit,
    engine,
    nfse_provider_kind: nfseProviderKind,
    tax,
    tax_breakdown,
    validation: {
      valid: providerPreview.validation.valid,
      issues: providerPreview.validation.issues,
    },
    provider_preview: {
      provider_kind: providerPreview.provider_kind,
      adapter_ok: providerPreview.adapter_ok,
      focus_payload_sample: providerPreview.focus_payload_sample,
      warnings: providerPreview.warnings,
    },
    operators,
  };
}
