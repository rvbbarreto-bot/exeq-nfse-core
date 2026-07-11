import {
  buildChannelDasEmitErrorReply,
  buildChannelDasGuiaReply,
  parseDasChannelRequest,
  type ParsedDasChannelRequest,
} from "@exeq/shared";
import type { Sql } from "../../db/client.js";
import { resolveChannelEmissionDefaults } from "../channel/channel-defaults.service.js";
import {
  DuplicateDasCompetenciaError,
  DuplicateDasIdempotencyError,
  emitDasGuia,
  getDasGuia,
  ProviderNotFoundError,
} from "./das.service.js";
import { ReceitaGatewayError } from "./receita-gateway.service.js";

export type ProcessChannelDasInboundResult = {
  reply_text: string;
  guia_id?: string;
  emitted: boolean;
};

function idempotencyKey(phone: string, req: ParsedDasChannelRequest): string {
  return `wa-das-${phone.replace(/\D/g, "")}-${req.tipo_guia}-${req.competencia}`;
}

export async function processChannelDasInbound(
  db: Sql,
  tenantId: string,
  phoneE164: string,
  messageText: string,
): Promise<ProcessChannelDasInboundResult> {
  const parsed = parseDasChannelRequest(messageText);
  if (!parsed) {
    return { reply_text: "Nao entendi o pedido de guia DAS/DARF.", emitted: false };
  }

  if (parsed.tipo_guia === "DARF" && !parsed.codigo_receita) {
    return {
      reply_text: buildChannelDasGuiaReply(
        {
          tipo_guia: "DARF",
          competencia: parsed.competencia,
          valor_total: 0,
          data_vencimento: null,
          linha_digitavel: null,
          pix_copia_cola: null,
          status: "PROCESSANDO",
        },
        { missingDarfFields: true },
      ),
      emitted: false,
    };
  }

  let providerId: string;
  try {
    const defaults = await resolveChannelEmissionDefaults(db, tenantId);
    providerId = defaults.provider_id;
  } catch {
    return { reply_text: buildChannelDasEmitErrorReply("PROVIDER_NOT_FOUND"), emitted: false };
  }

  try {
    const guia = await emitDasGuia(db, tenantId, {
      provider_id: providerId,
      tipo_guia: parsed.tipo_guia,
      competencia: parsed.competencia,
      idempotency_key: idempotencyKey(phoneE164, parsed),
      codigo_receita: parsed.codigo_receita,
      periodo_apuracao: parsed.periodo_apuracao,
    });
    return {
      reply_text: buildChannelDasGuiaReply(guia),
      guia_id: guia.id,
      emitted: true,
    };
  } catch (err) {
    if (err instanceof DuplicateDasCompetenciaError || err instanceof DuplicateDasIdempotencyError) {
      const existing = await getDasGuia(db, tenantId, err.guiaId);
      return {
        reply_text: buildChannelDasGuiaReply(existing, { duplicate: true }),
        guia_id: existing.id,
        emitted: false,
      };
    }
    if (err instanceof ProviderNotFoundError) {
      return { reply_text: buildChannelDasEmitErrorReply("PROVIDER_NOT_FOUND"), emitted: false };
    }
    if (err instanceof ReceitaGatewayError) {
      return { reply_text: buildChannelDasEmitErrorReply(err.code), emitted: false };
    }
    if (err instanceof Error && err.message === "RECEITA_DAS_CAPTURE_URL_NOT_CONFIGURED") {
      return {
        reply_text: buildChannelDasEmitErrorReply("RECEITA_DAS_CAPTURE_URL_NOT_CONFIGURED"),
        emitted: false,
      };
    }
    throw err;
  }
}
