import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import type { FiscalPreviewResponse } from "@exeq/shared";
import { emitNfseRequestSchema } from "@exeq/shared";
import { api } from "../../../api/client.js";
import { Button } from "../../atoms/Button/Button.js";
import { Badge } from "../../atoms/Badge/Badge.js";
import { Input } from "../../atoms/Input/Input.js";
import { Spinner } from "../../atoms/Spinner/Spinner.js";
import { Card } from "../../molecules/Card/Card.js";
import { SelectField } from "../../molecules/SelectField/SelectField.js";
import { TomadorAddressStep } from "../../molecules/TomadorAddressStep/TomadorAddressStep.js";
import { useNFSeEmission } from "../../../hooks/useNFSeEmission.js";
import { getToken } from "../../../lib/auth.js";
import { formatCurrencyInputFromCents, parseCurrencyInputToCents } from "../../../lib/masks.js";
import { PILOT_MUNICIPIOS } from "../../../lib/issue-ui.js";
import {
  defaultTomadorFields,
  validateTomadorFields,
  type TomadorFormFields,
} from "../../../lib/tomador-form.js";
import { clearNfseDraft, loadNfseDraft, saveNfseDraft } from "../../../services/draft.js";
import { toast } from "sonner";

const STEPS = ["Cadastro", "Valores", "Tomador", "Revisao", "Emissao"] as const;

export type NFSeWizardForm = {
  provider_id: string;
  customer_id: string;
  service_id: string;
  ibge_code: string;
  competence_date: string;
  amount_display: string;
  description: string;
  fiscal_profile_name: string;
  tomador: TomadorFormFields;
};

const defaultForm = (): NFSeWizardForm => ({
  provider_id: "",
  customer_id: "",
  service_id: "",
  ibge_code: PILOT_MUNICIPIOS[0]?.ibge_code ?? "3550308",
  competence_date: new Date().toISOString().slice(0, 10),
  amount_display: "",
  description: "",
  fiscal_profile_name: "",
  tomador: defaultTomadorFields(),
});

function newIdempotencyKey(): string {
  return `admin-${crypto.randomUUID()}`;
}

function municipioLabel(ibge: string): string {
  return PILOT_MUNICIPIOS.find((m) => m.ibge_code === ibge)?.label ?? ibge;
}

export function NFSeWizard() {
  const token = getToken()!;
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<NFSeWizardForm>(defaultForm);
  const [preview, setPreview] = useState<FiscalPreviewResponse | null>(null);
  const { phase, error, issue, preview: runPreview, emit, reset } = useNFSeEmission();

  const providersQuery = useQuery({
    queryKey: ["providers"],
    queryFn: () => api.listProviders(token),
  });
  const customersQuery = useQuery({
    queryKey: ["customers"],
    queryFn: () => api.listCustomers(token),
  });
  const servicesQuery = useQuery({
    queryKey: ["services"],
    queryFn: () => api.listServices(token),
  });

  useEffect(() => {
    void loadNfseDraft().then((draft) => {
      if (!draft) return;
      setForm({
        provider_id: draft.provider_id,
        customer_id: draft.customer_id,
        service_id: draft.service_id,
        ibge_code: draft.ibge_code,
        competence_date: draft.competence_date,
        amount_display: formatCurrencyInputFromCents(draft.amount_cents),
        description: draft.description,
        fiscal_profile_name:
          draft.fiscal_profile_name === "padrao" ? "" : draft.fiscal_profile_name,
        tomador: draft.tomador,
      });
      setStep(Math.min(draft.step, STEPS.length - 1));
    });
  }, []);

  useEffect(() => {
    const cents = parseCurrencyInputToCents(form.amount_display);
    if (!form.provider_id && !form.customer_id) return;
    const timer = setTimeout(() => {
      void saveNfseDraft({
        provider_id: form.provider_id,
        customer_id: form.customer_id,
        service_id: form.service_id,
        ibge_code: form.ibge_code,
        competence_date: form.competence_date,
        amount_cents: cents,
        description: form.description,
        fiscal_profile_name: form.fiscal_profile_name,
        tomador: form.tomador,
        step,
        updated_at: new Date().toISOString(),
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [form, step]);

  const amountCents = useMemo(() => parseCurrencyInputToCents(form.amount_display), [form.amount_display]);

  const tomadorValidation = useMemo(
    () => validateTomadorFields(form.tomador, form.ibge_code),
    [form.tomador, form.ibge_code],
  );

  const emitPayload = useMemo(() => {
    const base = {
      idempotency_key: newIdempotencyKey(),
      provider_id: form.provider_id,
      customer_id: form.customer_id,
      service_id: form.service_id,
      ibge_code: form.ibge_code,
      competence_date: form.competence_date,
      amount_cents: amountCents,
      description: form.description || undefined,
      fiscal_profile_name: form.fiscal_profile_name || undefined,
    };
    if (tomadorValidation.ok && tomadorValidation.tomador) {
      return { ...base, tomador: tomadorValidation.tomador };
    }
    return base;
  }, [form, amountCents, tomadorValidation]);

  function patchForm(patch: Partial<Omit<NFSeWizardForm, "tomador">>) {
    setForm((prev) => ({ ...prev, ...patch }));
    setPreview(null);
  }

  function patchTomador(patch: Partial<TomadorFormFields>) {
    setForm((prev) => ({ ...prev, tomador: { ...prev.tomador, ...patch } }));
    setPreview(null);
  }

  async function handlePreview() {
    if (!tomadorValidation.ok) {
      toast.error(tomadorValidation.message);
      return;
    }
    const parsed = emitNfseRequestSchema.safeParse(emitPayload);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Preencha os campos obrigatorios.");
      return;
    }
    const { idempotency_key: _id, ...previewBody } = parsed.data;
    try {
      const res = await runPreview(previewBody);
      setPreview(res);
      setStep(3);
    } catch {
      toast.error("Preview fiscal indisponivel. Verifique catalogo publicado e dados da emissao.");
    }
  }

  async function handleEmit() {
    const parsed = emitNfseRequestSchema.safeParse({ ...emitPayload, idempotency_key: newIdempotencyKey() });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Dados invalidos para emissao.");
      return;
    }
    setStep(4);
    try {
      const detail = await emit(parsed.data);
      await clearNfseDraft();
      toast.success("Emissao concluida.");
      navigate(`/issues/${detail.id}`);
    } catch {
      toast.error("Falha na emissao.");
    }
  }

  const loadingMaster =
    providersQuery.isLoading || customersQuery.isLoading || servicesQuery.isLoading;

  const providerOptions = (providersQuery.data?.items ?? []).map((p) => ({
    value: p.id,
    label: p.legal_name,
  }));
  const customerOptions = (customersQuery.data?.items ?? []).map((c) => ({
    value: c.id,
    label: c.name,
  }));
  const serviceOptions = (servicesQuery.data?.items ?? []).map((s) => ({
    value: s.id,
    label: `${s.service_code} — ${s.description}`,
  }));

  return (
    <div className="space-y-6" data-testid="nfse-wizard">
      <ol className="flex flex-wrap gap-4 border-b border-border pb-4">
        {STEPS.map((label, idx) => (
          <li
            key={label}
            className={`exeq-wizard-step${idx === step ? " exeq-wizard-step--active" : ""}${idx < step ? " exeq-wizard-step--done" : ""}`}
            data-testid={`wizard-step-${idx}`}
          >
            <span className="font-mono text-xs">{idx + 1}.</span> {label}
          </li>
        ))}
      </ol>

      {loadingMaster && (
        <p className="flex items-center gap-2 text-sm text-text-secondary">
          <Spinner size="sm" /> Carregando cadastros...
        </p>
      )}

      {step === 0 && !loadingMaster && (
        <Card title="Prestador, tomador e servico">
          <SelectField
            label="Prestador"
            options={providerOptions}
            value={form.provider_id}
            onChange={(e) => patchForm({ provider_id: e.target.value })}
            data-testid="wizard-provider"
          />
          <SelectField
            label="Tomador (cliente)"
            options={customerOptions}
            value={form.customer_id}
            onChange={(e) => patchForm({ customer_id: e.target.value })}
            data-testid="wizard-customer"
          />
          <SelectField
            label="Servico"
            options={serviceOptions}
            value={form.service_id}
            onChange={(e) => patchForm({ service_id: e.target.value })}
            data-testid="wizard-service"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              onClick={() => setStep(1)}
              disabled={!form.provider_id || !form.customer_id || !form.service_id}
            >
              Continuar
            </Button>
          </div>
        </Card>
      )}

      {step === 1 && (
        <Card title="Valores e competencia">
          <SelectField
            label="Municipio (IBGE)"
            options={PILOT_MUNICIPIOS.map((m) => ({ value: m.ibge_code, label: m.label }))}
            placeholder=""
            value={form.ibge_code}
            onChange={(e) => patchForm({ ibge_code: e.target.value })}
            data-testid="wizard-ibge"
          />
          <Input
            label="Competencia"
            type="date"
            value={form.competence_date}
            onChange={(e) => patchForm({ competence_date: e.target.value })}
            data-testid="wizard-competence"
          />
          <Input
            label="Valor (R$)"
            inputMode="decimal"
            placeholder="0,00"
            value={form.amount_display}
            onChange={(e) => patchForm({ amount_display: e.target.value })}
            data-testid="wizard-amount"
          />
          <Input
            label="Descricao (opcional)"
            value={form.description}
            onChange={(e) => patchForm({ description: e.target.value })}
            data-testid="wizard-description"
          />
          <Input
            label="Perfil fiscal (opcional)"
            placeholder="Perfil Piloto SP (padrao homolog)"
            value={form.fiscal_profile_name}
            onChange={(e) => patchForm({ fiscal_profile_name: e.target.value })}
          />
          <div className="flex justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep(0)}>
              Voltar
            </Button>
            <Button type="button" onClick={() => setStep(2)} disabled={amountCents <= 0}>
              Continuar
            </Button>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card title="Endereco do tomador">
          <TomadorAddressStep
            ibgeCode={form.ibge_code}
            municipioLabel={municipioLabel(form.ibge_code)}
            fields={form.tomador}
            onChange={patchTomador}
          />
          <div className="flex justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep(1)}>
              Voltar
            </Button>
            <Button
              type="button"
              onClick={() => void handlePreview()}
              loading={phase === "previewing"}
              disabled={!tomadorValidation.ok}
            >
              Gerar preview fiscal
            </Button>
          </div>
        </Card>
      )}

      {step === 3 && preview && (
        <Card data-testid="wizard-preview">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">Revisao fiscal</h2>
            <Badge variant={preview.ready_to_emit ? "success" : "warning"}>
              {preview.ready_to_emit ? "Pronto para emitir" : "Pendencias"}
            </Badge>
            <Badge variant="info">{preview.engine}</Badge>
          </div>

          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-text-secondary">ISS</dt>
              <dd>
                {(preview.tax_breakdown.iss_rate * 100).toFixed(2)}% ·{" "}
                {(preview.tax_breakdown.iss_amount_cents / 100).toLocaleString("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                })}
                {preview.tax_breakdown.iss_retained ? " (retido)" : ""}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">Regra</dt>
              <dd>{preview.tax.rule_id ?? "—"}</dd>
            </div>
            {form.tomador.override_tomador && (
              <div className="sm:col-span-2">
                <dt className="text-text-secondary">Tomador inline</dt>
                <dd>
                  {form.tomador.tomador_street}, {form.tomador.tomador_number} — CEP{" "}
                  {form.tomador.tomador_zip}
                </dd>
              </div>
            )}
          </dl>

          {preview.validation.issues.length > 0 && (
            <ul className="rounded-exeq border border-warning-border bg-warning-surface p-3 text-sm text-warning-text">
              {preview.validation.issues.map((i) => (
                <li key={`${i.code}-${i.field}`}>
                  {i.field}: {i.message}
                </li>
              ))}
            </ul>
          )}

          {preview.operators.length > 0 && (
            <ul className="space-y-2 text-sm">
              {preview.operators.map((op) => (
                <li key={op.code} className="rounded-exeq border border-border p-2">
                  <strong>{op.title}</strong>
                  <p className="text-text-secondary">{op.detail}</p>
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep(2)}>
              Voltar
            </Button>
            <Button
              type="button"
              onClick={() => void handleEmit()}
              disabled={!preview.ready_to_emit}
              loading={phase === "emitting" || phase === "polling"}
              data-testid="wizard-confirm-emit"
            >
              Confirmar emissao
            </Button>
          </div>
        </Card>
      )}

      {step === 4 && (
        <Card data-testid="wizard-emitting">
          <div className="space-y-3 text-center">
            {(phase === "emitting" || phase === "polling") && (
              <>
                <Spinner className="mx-auto" />
                <p className="text-sm text-text-secondary">
                  {phase === "emitting" ? "Enviando para fila..." : "Aguardando autorizacao..."}
                </p>
              </>
            )}
            {phase === "done" && issue && (
              <p className="text-success-text">Emissao {issue.status}. Redirecionando...</p>
            )}
            {phase === "error" && (
              <>
                <p className="text-error-text">{error}</p>
                <Button type="button" variant="secondary" onClick={() => { reset(); setStep(3); }}>
                  Tentar novamente
                </Button>
              </>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
