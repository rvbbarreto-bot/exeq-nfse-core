import type { FiscalPreviewResponse } from "@exeq/shared";
import type { EmissionPhase } from "../../../hooks/useNFSeEmission.js";
import type { NFSeWizardForm } from "../../../lib/nfse-wizard-form.js";
import { formatCpfCnpj } from "../../../lib/masks.js";
import {
  APPROX_TAX_STRATEGY_OPTIONS,
  ISSQN_OPERATION_OPTIONS,
  estimateNetAmountCents,
  parseOptionalCurrencyCents,
} from "../../../lib/valores-form.js";
import type { WizardTabId } from "../../../lib/wizard-navigation.js";
import { Badge } from "../../atoms/Badge/Badge.js";
import { Button } from "../../atoms/Button/Button.js";
import { Spinner } from "../../atoms/Spinner/Spinner.js";
import { Card } from "../Card/Card.js";

function formatBrl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function yesNo(value: boolean | null): string {
  if (value === null) return "—";
  return value ? "Sim" : "Não";
}

export type EmitirSummaryLabels = {
  providerLabel: string;
  customerLabel: string;
  serviceLabel: string;
  municipioLabel: string;
};

export function buildPessoasSummaryLines(
  form: NFSeWizardForm,
  labels: EmitirSummaryLabels,
): { label: string; value: string }[] {
  const lines: { label: string; value: string }[] = [
    { label: "Competência", value: form.competence_date || "—" },
    { label: "Prestador", value: labels.providerLabel || "—" },
    { label: "Tomador (cadastro)", value: labels.customerLabel || "—" },
    {
      label: "Localização do tomador",
      value:
        form.tomador_person.tomador_location === "nao_informado"
          ? "Não informado"
          : form.tomador_person.tomador_location === "brasil"
            ? "Brasil"
            : "Exterior",
    },
  ];

  if (form.tomador_person.tomador_document.trim()) {
    lines.push({
      label: "Tomador avulso",
      value: `${formatCpfCnpj(form.tomador_person.tomador_document)} — ${form.tomador_person.tomador_name || "sem nome"}`,
    });
  }

  if (form.tomador.override_tomador) {
    lines.push({
      label: "Endereço na emissão",
      value: `${form.tomador.tomador_street}, ${form.tomador.tomador_number} — CEP ${form.tomador.tomador_zip}`,
    });
  }

  if (form.intermediario.intermediario_location !== "nao_informado") {
    lines.push({
      label: "Intermediário",
      value: form.intermediario.intermediario_name.trim()
        ? `${form.intermediario.intermediario_name} (${form.intermediario.intermediario_location})`
        : form.intermediario.intermediario_location,
    });
  }

  return lines;
}

export function buildServicoSummaryLines(
  form: NFSeWizardForm,
  labels: EmitirSummaryLabels,
): { label: string; value: string }[] {
  const lines: { label: string; value: string }[] = [
    { label: "Município da prestação", value: labels.municipioLabel || form.ibge_code },
    { label: "Código de tributação", value: labels.serviceLabel || "—" },
    {
      label: "Imunidade / exportação / não incidência",
      value: form.servico.service_tax_exception ? "Sim" : "Não",
    },
    {
      label: "Incidência ISSQN",
      value: form.servico.incidence_ibge_override
        ? form.servico.incidence_ibge_code || "—"
        : `Mesmo da prestação (${form.ibge_code})`,
    },
    {
      label: "Descrição",
      value: form.description.trim()
        ? form.description.trim().slice(0, 160) +
          (form.description.trim().length > 160 ? "…" : "")
        : "—",
    },
  ];

  if (form.servico.codigo_tributacao_nacional.trim()) {
    const ctn = form.servico.codigo_tributacao_nacional.trim();
    const desc = form.servico.codigo_tributacao_nacional_descricao.trim();
    lines.push({
      label: "Código Tributação Nacional",
      value: desc ? `${ctn} - ${desc}` : ctn,
    });
  }
  if (form.servico.nbs_code.trim()) {
    lines.push({ label: "NBS", value: form.servico.nbs_code.trim() });
  }
  if (form.servico.purchase_order_number.trim()) {
    lines.push({ label: "Pedido/OC/OS", value: form.servico.purchase_order_number.trim() });
  }

  return lines;
}

export function buildValoresSummaryLines(
  form: NFSeWizardForm,
  amountCents: number,
): { label: string; value: string }[] {
  const issqnLabel =
    ISSQN_OPERATION_OPTIONS.find((o) => o.value === form.valores.issqn_operation)?.label;
  const issqn = issqnLabel || form.valores.issqn_operation || "—";
  const approxLabel = APPROX_TAX_STRATEGY_OPTIONS.find(
    (o) => o.value === form.valores.approx_tax_strategy,
  )?.label;
  const approx = approxLabel || form.valores.approx_tax_strategy || "—";

  const lines: { label: string; value: string }[] = [
    { label: "Valor do serviço", value: formatBrl(amountCents) },
    { label: "Tributação ISSQN", value: issqn },
    { label: "Retenção ISSQN", value: yesNo(form.valores.issqn_withheld) },
    { label: "Exigibilidade suspensa", value: yesNo(form.valores.exigibility_suspended) },
    {
      label: "PIS/COFINS",
      value: form.valores.pis_cofins_situation || "—",
    },
    { label: "Tributos aproximados", value: approx },
  ];

  const uncond = parseOptionalCurrencyCents(form.valores.unconditioned_discount_display);
  const cond = parseOptionalCurrencyCents(form.valores.conditioned_discount_display);
  if (uncond > 0) lines.push({ label: "Desconto incondicionado", value: formatBrl(uncond) });
  if (cond > 0) lines.push({ label: "Desconto condicionado", value: formatBrl(cond) });

  if (form.valores.approx_tax_strategy === "simples_nacional_rate") {
    lines.push({
      label: "Alíquota Simples",
      value: `${form.valores.simples_nacional_rate_display || "—"}%`,
    });
  }

  return lines;
}

function SummaryCard({
  title,
  lines,
  onEdit,
  testId,
}: {
  title: string;
  lines: { label: string; value: string }[];
  onEdit: () => void;
  testId: string;
}) {
  return (
    <Card data-testid={testId}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold text-text-primary">{title}</h3>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onEdit}
          data-testid={`${testId}-edit`}
        >
          Editar
        </Button>
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {lines.map((line) => (
          <div key={line.label} className={line.label === "Descrição" ? "sm:col-span-2" : ""}>
            <dt className="text-text-secondary">{line.label}</dt>
            <dd className="break-words text-text-primary">{line.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export type EmitirTabProps = {
  form: NFSeWizardForm;
  amountCents: number;
  labels: EmitirSummaryLabels;
  preview: FiscalPreviewResponse | null;
  phase: EmissionPhase;
  error: string | null;
  issueStatus?: string;
  onEditTab: (tab: WizardTabId) => void;
  onEmit: () => void;
};

export function EmitirTab({
  form,
  amountCents,
  labels,
  preview,
  phase,
  error,
  issueStatus,
  onEditTab,
  onEmit,
}: EmitirTabProps) {
  const netEstimate = estimateNetAmountCents(amountCents, form.valores);
  const canEmit = Boolean(preview?.ready_to_emit) && phase !== "done";

  if (!preview) {
    return (
      <Card data-testid="wizard-panel-emitir">
        <p className="text-sm text-text-secondary">
          Gere a prévia fiscal na aba Valores para revisar e emitir a NFS-e.
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onEditTab("valores")}
            data-testid="wizard-emitir-goto-valores"
          >
            Ir para Valores
          </Button>
        </div>
      </Card>
    );
  }

  const irrfCents = parseOptionalCurrencyCents(form.valores.irrf_display);
  const socialCents = parseOptionalCurrencyCents(form.valores.social_contributions_display);
  const inssCents = parseOptionalCurrencyCents(form.valores.social_security_display);

  return (
    <div className="space-y-4" data-testid="wizard-preview">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Emitir NFS-e</h2>
        <Badge variant={preview.ready_to_emit ? "success" : "warning"}>
          {preview.ready_to_emit ? "Pronto para emitir" : "Pendências"}
        </Badge>
        <Badge variant="info">{preview.engine}</Badge>
      </div>

      <SummaryCard
        title="Pessoas"
        testId="wizard-emitir-pessoas"
        lines={buildPessoasSummaryLines(form, labels)}
        onEdit={() => onEditTab("pessoas")}
      />
      <SummaryCard
        title="Serviço"
        testId="wizard-emitir-servico"
        lines={buildServicoSummaryLines(form, labels)}
        onEdit={() => onEditTab("servico")}
      />
      <SummaryCard
        title="Valores"
        testId="wizard-emitir-valores"
        lines={buildValoresSummaryLines(form, amountCents)}
        onEdit={() => onEditTab("valores")}
      />

      <section
        className="space-y-3 rounded-exeq border border-success-border bg-success-surface p-4"
        data-testid="wizard-emitir-previa"
      >
        <h3 className="text-base font-semibold text-success-text">
          Prévia dos valores da NFS-e
        </h3>

        <div className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="font-medium text-text-primary">ISSQN calculado</p>
            <dl className="mt-1 space-y-1">
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Serviço</dt>
                <dd>{formatBrl(amountCents)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Alíquota</dt>
                <dd>{(preview.tax_breakdown.iss_rate * 100).toFixed(2)}%</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">ISSQN</dt>
                <dd>
                  {formatBrl(preview.tax_breakdown.iss_amount_cents)}
                  {preview.tax_breakdown.iss_retained ? " (retido)" : ""}
                </dd>
              </div>
            </dl>
          </div>

          <div>
            <p className="font-medium text-text-primary">Tributação federal</p>
            <dl className="mt-1 space-y-1">
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">IRRF</dt>
                <dd>{formatBrl(irrfCents)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Contr. sociais</dt>
                <dd>{formatBrl(socialCents)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Prev. retida</dt>
                <dd>{formatBrl(inssCents)}</dd>
              </div>
            </dl>
          </div>

          <div>
            <p className="font-medium text-text-primary">Valor líquido</p>
            <p className="mt-2 text-xl font-semibold text-success-text" data-testid="wizard-emitir-liquido">
              {formatBrl(netEstimate)}
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Serviço − descontos − retenções informadas
            </p>
          </div>
        </div>
      </section>

      {preview.validation.issues.length > 0 && (
        <ul
          className="rounded-exeq border border-warning-border bg-warning-surface p-3 text-sm text-warning-text"
          data-testid="wizard-emitir-issues"
        >
          {preview.validation.issues.map((i) => (
            <li key={`${i.code}-${i.field}`}>
              {i.field}: {i.message}
            </li>
          ))}
        </ul>
      )}

      {preview.operators.length > 0 && (
        <ul className="space-y-2 text-sm" data-testid="wizard-emitir-operators">
          {preview.operators.map((op) => (
            <li key={op.code} className="rounded-exeq border border-border p-2">
              <strong>{op.title}</strong>
              <p className="text-text-secondary">{op.detail}</p>
            </li>
          ))}
        </ul>
      )}

      {(phase === "emitting" || phase === "polling") && (
        <div className="flex items-center gap-2 text-sm text-text-secondary">
          <Spinner size="sm" />
          {phase === "emitting" ? "Enviando para a fila..." : "Aguardando autorização..."}
        </div>
      )}

      {phase === "done" && issueStatus && (
        <p className="text-sm text-success-text">Emissão {issueStatus}. Redirecionando...</p>
      )}

      {phase === "error" && error && (
        <p className="text-sm text-error-text" data-testid="wizard-emitir-error">
          {error}
        </p>
      )}

      {!preview.ready_to_emit && (
        <p
          className="rounded-exeq border border-warning-border bg-warning-surface p-3 text-sm text-warning-text"
          data-testid="wizard-emitir-blocked"
        >
          A prévia fiscal indica pendências. Corrija os dados nas abas anteriores antes de
          emitir.
        </p>
      )}

      <div className="flex justify-between gap-2">
        <Button type="button" variant="ghost" onClick={() => onEditTab("valores")}>
          Voltar
        </Button>
        <Button
          type="button"
          onClick={onEmit}
          disabled={!canEmit}
          loading={phase === "emitting" || phase === "polling"}
          data-testid="wizard-confirm-emit"
        >
          Emitir NFS-e
        </Button>
      </div>
    </div>
  );
}
