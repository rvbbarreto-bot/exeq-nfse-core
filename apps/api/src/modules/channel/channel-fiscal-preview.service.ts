import type { ChannelDraft, ChannelTaxPreviewSummary } from "@exeq/shared";

import { resolveProviderIbgeCode } from "@exeq/shared";

import type { Sql } from "../../db/client.js";

import { env } from "../../config/env.js";

import { getProvider, getServiceCatalogItem } from "../master-data/master-data.service.js";

import { resolveTaxParams, TaxRuleNotFoundError } from "../fiscal/tax-resolve.service.js";

import { isFeatureEnabled } from "../fiscal/feature-flags.service.js";

import { computeFiscalPreviewBreakdown } from "../fiscal/fiscal-engine.adapter.js";

import { getChannelSession, collectChannelSessionDraft } from "./channel.service.js";

import { emitTaxPreviewFailed } from "../../observability/fiscal-telemetry.js";



export type ChannelFiscalPreviewResult = {

  blocked: boolean;

  block_reason?: string;

  summary?: ChannelTaxPreviewSummary;

};



export async function runChannelFiscalPreview(

  db: Sql,

  tenantId: string,

  draft: ChannelDraft,

): Promise<ChannelFiscalPreviewResult> {

  const previewEnabled =

    env.FISCAL_PREVIEW_FORCE_ENABLED ||

    (await isFeatureEnabled(db, tenantId, "FEATURE_PREVIEW_TAX"));



  if (!previewEnabled) {

    return { blocked: false };

  }



  if (!draft.provider_id || !draft.service_id || !draft.competence_date || !draft.amount_cents) {

    return { blocked: false };

  }



  try {

    const provider = await getProvider(db, tenantId, draft.provider_id);

    const service = await getServiceCatalogItem(db, tenantId, draft.service_id);



    // ibge_code: sempre do prestador — ISS devido no município do prestador (LC 116/2003)

    const providerIbge = resolveProviderIbgeCode(provider.address);

    if (!providerIbge) {

      return { blocked: false };

    }



    const tax = await resolveTaxParams(db, tenantId, {

      ibge_code: providerIbge,

      service_code: service.service_code,

      tax_regime: provider.tax_regime,

      competence_date: draft.competence_date,

    });



    const { engine, tax_breakdown } = await computeFiscalPreviewBreakdown(db, {

      tenantId,

      amount_cents: draft.amount_cents,

      competence_date: draft.competence_date,

      ibge_code: providerIbge,

      service_code: service.service_code,

      tax,

    });



    return {

      blocked: false,

      summary: {

        engine,

        iss_amount_cents: tax_breakdown.iss_amount_cents,

        ibs_amount_cents: tax_breakdown.ibs?.amount_cents,

        cbs_amount_cents: tax_breakdown.cbs?.amount_cents,

        ready: true,

      },

    };

  } catch (err) {

    if (err instanceof TaxRuleNotFoundError) {

      emitTaxPreviewFailed({ tenant_id: tenantId, error: "TAX_RULE_NOT_FOUND" });

      return {

        blocked: true,

        block_reason: "Serviço ou município sem regra no catálogo fiscal publicado.",

      };

    }

    throw err;

  }

}



export async function applyChannelFiscalPreviewGate(

  db: Sql,

  tenantId: string,

  sessionId: string,

): Promise<Awaited<ReturnType<typeof getChannelSession>>> {

  const session = await getChannelSession(db, tenantId, sessionId);



  if (session.status !== "ready_to_confirm") {

    return session;

  }



  const preview = await runChannelFiscalPreview(db, tenantId, session.draft_payload);



  if (preview.blocked) {

    return collectChannelSessionDraft(db, tenantId, sessionId, {

      conversation_flags: {

        ...session.draft_payload.conversation_flags,

        tax_preview_block: preview.block_reason,

        tax_preview_summary: undefined,

      },

    });

  }



  if (preview.summary) {

    const patched = await collectChannelSessionDraft(db, tenantId, sessionId, {

      conversation_flags: {

        ...session.draft_payload.conversation_flags,

        tax_preview_block: undefined,

        tax_preview_summary: preview.summary,

      },

    });

    return patched;

  }



  return session;

}

