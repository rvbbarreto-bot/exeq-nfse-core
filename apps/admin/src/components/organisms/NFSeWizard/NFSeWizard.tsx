import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import type { FiscalPreviewResponse } from "@exeq/shared";
import { emitNfseRequestSchema } from "@exeq/shared";
import { api } from "../../../api/client.js";
import { Button } from "../../atoms/Button/Button.js";
import { Spinner } from "../../atoms/Spinner/Spinner.js";
import { Card } from "../../molecules/Card/Card.js";
import { PessoasTab } from "../../molecules/PessoasTab/PessoasTab.js";
import { ServicoTab } from "../../molecules/ServicoTab/ServicoTab.js";
import { ValoresTab } from "../../molecules/ValoresTab/ValoresTab.js";
import { EmitirTab } from "../../molecules/EmitirTab/EmitirTab.js";
import { useNFSeEmission } from "../../../hooks/useNFSeEmission.js";
import { getToken } from "../../../lib/auth.js";
import { formatCurrencyInputFromCents, parseCurrencyInputToCents } from "../../../lib/masks.js";
import { PILOT_MUNICIPIOS } from "../../../lib/issue-ui.js";
import type { NFSeWizardForm } from "../../../lib/nfse-wizard-form.js";
import {
  defaultIntermediarioFields,
  defaultTomadorPersonFields,
  validateIntermediarioFields,
  validatePessoasFields,
  type IntermediarioFields,
  type TomadorPersonFields,
} from "../../../lib/pessoas-form.js";
import {
  defaultServicoFormFields,
  validateServicoFields,
  type ServicoFormFields,
} from "../../../lib/servico-form.js";
import {
  defaultTomadorFields,
  type TomadorFormFields,
} from "../../../lib/tomador-form.js";
import {
  defaultValoresFormFields,
  validateValoresFields,
  type ValoresFormFields,
} from "../../../lib/valores-form.js";
import {
  computeTabVisualStates,
  isPessoasTabComplete,
  isServicoTabComplete,
  isTabReachable,
  isValoresTabComplete,
  resolveActiveTab,
  type WizardTabId,
} from "../../../lib/wizard-navigation.js";
import { clearNfseDraft, loadNfseDraft, saveNfseDraft } from "../../../services/draft.js";
import { toast } from "sonner";
import { buildWizardTabConfigs, WizardTabs } from "./WizardTabs.js";

export type { NFSeWizardForm } from "../../../lib/nfse-wizard-form.js";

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
  tomador_person: defaultTomadorPersonFields(),
  intermediario: defaultIntermediarioFields(),
  servico: defaultServicoFormFields(),
  valores: defaultValoresFormFields(),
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
  const [activeTab, setActiveTab] = useState<WizardTabId>("pessoas");
  const [form, setForm] = useState<NFSeWizardForm>(defaultForm);
  const [preview, setPreview] = useState<FiscalPreviewResponse | null>(null);
  const [livePreviewError, setLivePreviewError] = useState<string | null>(null);
  const { phase, error, issue, preview: runPreview, emit } = useNFSeEmission();
  const livePreviewSeq = useRef(0);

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
        tomador_person: draft.tomador_person,
        intermediario: draft.intermediario,
        servico: draft.servico,
        valores: draft.valores,
      });
      setActiveTab(resolveActiveTab(draft));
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
        tomador_person: form.tomador_person,
        intermediario: form.intermediario,
        servico: form.servico,
        valores: form.valores,
        activeTab,
        updated_at: new Date().toISOString(),
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [form, activeTab]);

  const amountCents = useMemo(() => parseCurrencyInputToCents(form.amount_display), [form.amount_display]);

  const tomadorValidation = useMemo(
    () => validatePessoasFields(form.tomador_person, form.tomador, form.ibge_code),
    [form.tomador_person, form.tomador, form.ibge_code],
  );

  const intermediarioValidation = useMemo(
    () => validateIntermediarioFields(form.intermediario),
    [form.intermediario],
  );

  const pessoasValidation = useMemo(() => {
    if (!tomadorValidation.ok) return tomadorValidation;
    if (!intermediarioValidation.ok) return intermediarioValidation;
    return { ok: true as const };
  }, [tomadorValidation, intermediarioValidation]);

  const servicoValidation = useMemo(
    () =>
      validateServicoFields(
        {
          ibge_code: form.ibge_code,
          competence_date: form.competence_date,
          description: form.description,
        },
        form.servico,
      ),
    [form.ibge_code, form.competence_date, form.description, form.servico],
  );

  const valoresValidation = useMemo(
    () => validateValoresFields(amountCents, form.valores),
    [amountCents, form.valores],
  );

  const emitPayload = useMemo(() => {
    const base: Record<string, unknown> = {
      idempotency_key: newIdempotencyKey(),
      provider_id: form.provider_id,
      customer_id: form.customer_id,
      service_id: form.service_id,
      ibge_code: form.ibge_code,
      competence_date: form.competence_date,
      amount_cents: amountCents,
      description:
        (servicoValidation.ok && servicoValidation.description) ||
        form.description ||
        undefined,
      fiscal_profile_name: form.fiscal_profile_name || undefined,
    };
    if (tomadorValidation.ok && tomadorValidation.tomador) {
      base.tomador = tomadorValidation.tomador;
    }
    if (tomadorValidation.ok && tomadorValidation.tomador_location) {
      base.tomador_location = tomadorValidation.tomador_location;
    }
    if (intermediarioValidation.ok && intermediarioValidation.intermediary) {
      base.intermediary = intermediarioValidation.intermediary;
    }
    if (servicoValidation.ok && servicoValidation.service_details) {
      base.service_details = servicoValidation.service_details;
    }
    if (valoresValidation.ok) {
      if (valoresValidation.values_details) {
        base.values_details = valoresValidation.values_details;
      }
      if (valoresValidation.municipal_tax_details) {
        base.municipal_tax_details = valoresValidation.municipal_tax_details;
      }
      if (valoresValidation.federal_tax_details) {
        base.federal_tax_details = valoresValidation.federal_tax_details;
      }
      if (valoresValidation.approx_tax_strategy) {
        base.approx_tax_strategy = valoresValidation.approx_tax_strategy;
      }
      if (valoresValidation.simples_nacional_rate != null) {
        base.simples_nacional_rate = valoresValidation.simples_nacional_rate;
      }
    }
    return base;
  }, [
    form,
    amountCents,
    tomadorValidation,
    intermediarioValidation,
    servicoValidation,
    valoresValidation,
  ]);

  const tabVisualStates = useMemo(
    () =>
      computeTabVisualStates(activeTab, form, amountCents, {
        emitirHasError: activeTab === "emitir" && phase === "error",
      }),
    [activeTab, form, amountCents, phase],
  );

  const wizardTabs = useMemo(
    () =>
      buildWizardTabConfigs(tabVisualStates, {
        pessoas: isPessoasTabComplete(form),
        servico: isServicoTabComplete(form),
        valores: isValoresTabComplete(amountCents),
      }, amountCents),
    [tabVisualStates, form, amountCents],
  );

  function patchForm(
    patch: Partial<
      Omit<
        NFSeWizardForm,
        "tomador" | "tomador_person" | "intermediario" | "servico" | "valores"
      >
    >,
  ) {
    setForm((prev) => ({ ...prev, ...patch }));
    setPreview(null);
    setLivePreviewError(null);
  }

  function patchTomador(patch: Partial<TomadorFormFields>) {
    setForm((prev) => ({ ...prev, tomador: { ...prev.tomador, ...patch } }));
    setPreview(null);
  }

  function patchTomadorPerson(patch: Partial<TomadorPersonFields>) {
    setForm((prev) => ({
      ...prev,
      tomador_person: { ...prev.tomador_person, ...patch },
    }));
    setPreview(null);
  }

  function patchIntermediario(patch: Partial<IntermediarioFields>) {
    setForm((prev) => ({
      ...prev,
      intermediario: { ...prev.intermediario, ...patch },
    }));
    setPreview(null);
  }

  function patchServico(patch: Partial<ServicoFormFields>) {
    setForm((prev) => ({
      ...prev,
      servico: { ...prev.servico, ...patch },
    }));
    setPreview(null);
  }

  function patchValores(patch: Partial<ValoresFormFields>) {
    setForm((prev) => ({
      ...prev,
      valores: { ...prev.valores, ...patch },
    }));
    setPreview(null);
    setLivePreviewError(null);
  }

  /** Preview ao vivo na aba Valores (debounce 500ms) — mitiga rejeicoes surpresa no Emitir. */
  useEffect(() => {
    if (activeTab !== "valores") return;
    if (!pessoasValidation.ok || !servicoValidation.ok || !valoresValidation.ok) {
      return;
    }
    if (!form.provider_id || !form.customer_id || !form.service_id) return;

    const seq = ++livePreviewSeq.current;
    const timer = setTimeout(() => {
      const parsed = emitNfseRequestSchema.safeParse(emitPayload);
      if (!parsed.success) {
        setLivePreviewError(parsed.error.issues[0]?.message ?? "Dados incompletos para a prévia.");
        return;
      }
      const { idempotency_key: _id, ...previewBody } = parsed.data;
      void runPreview(previewBody)
        .then((res) => {
          if (seq !== livePreviewSeq.current) return;
          setPreview(res);
          setLivePreviewError(null);
        })
        .catch(() => {
          if (seq !== livePreviewSeq.current) return;
          setLivePreviewError(
            "Prévia fiscal indisponível. Verifique o catálogo publicado e os dados da emissão.",
          );
        });
    }, 500);

    return () => clearTimeout(timer);
  }, [
    activeTab,
    emitPayload,
    form.provider_id,
    form.customer_id,
    form.service_id,
    pessoasValidation.ok,
    servicoValidation.ok,
    valoresValidation.ok,
    runPreview,
  ]);

  function goToTab(tab: WizardTabId) {
    if (!isTabReachable(tab, form, amountCents)) return;
    setActiveTab(tab);
  }

  function advanceFrom(tab: WizardTabId) {
    const order: WizardTabId[] = ["pessoas", "servico", "valores", "emitir"];
    const idx = order.indexOf(tab);
    if (idx < 0 || idx >= order.length - 1) return;
    const next = order[idx + 1]!;
    if (isTabReachable(next, form, amountCents)) setActiveTab(next);
  }

  async function handlePreview() {
    if (!pessoasValidation.ok) {
      toast.error(pessoasValidation.message);
      return;
    }
    if (!servicoValidation.ok) {
      toast.error(servicoValidation.message);
      setActiveTab("servico");
      return;
    }
    if (!valoresValidation.ok) {
      toast.error(valoresValidation.message);
      setActiveTab("valores");
      return;
    }
    const parsed = emitNfseRequestSchema.safeParse(emitPayload);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Preencha os campos obrigatórios.");
      return;
    }
    const { idempotency_key: _id, ...previewBody } = parsed.data;
    try {
      const res = await runPreview(previewBody);
      setPreview(res);
      setActiveTab("emitir");
    } catch {
      toast.error(
        "Prévia fiscal indisponível. Verifique o catálogo publicado e os dados da emissão.",
      );
    }
  }

  async function handleEmit() {
    const parsed = emitNfseRequestSchema.safeParse({ ...emitPayload, idempotency_key: newIdempotencyKey() });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos para emissão.");
      return;
    }
    setActiveTab("emitir");
    try {
      const detail = await emit(parsed.data);
      await clearNfseDraft();
      toast.success("Emissão concluída.");
      navigate(`/issues/${detail.id}`);
    } catch {
      toast.error("Falha na emissão.");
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
      <WizardTabs tabs={wizardTabs} activeId={activeTab} onTabChange={goToTab} />

      {loadingMaster && (
        <p className="flex items-center gap-2 text-sm text-text-secondary">
          <Spinner size="sm" /> Carregando cadastros…
        </p>
      )}

      {activeTab === "pessoas" && !loadingMaster && (
        <Card
          title="Pessoas — emitente, tomador e intermediário"
          data-testid="wizard-panel-pessoas"
        >
          <PessoasTab
            providerOptions={providerOptions}
            customerOptions={customerOptions}
            selectedProvider={(providersQuery.data?.items ?? []).find(
              (p) => p.id === form.provider_id,
            )}
            providerId={form.provider_id}
            customerId={form.customer_id}
            ibgeCode={form.ibge_code}
            municipioLabel={municipioLabel(form.ibge_code)}
            tomadorAddress={form.tomador}
            tomadorPerson={form.tomador_person}
            intermediario={form.intermediario}
            onSelectProvider={(id) => patchForm({ provider_id: id })}
            onSelectCustomer={(id) => patchForm({ customer_id: id })}
            onPatchTomadorAddress={patchTomador}
            onPatchTomadorPerson={patchTomadorPerson}
            onPatchIntermediario={patchIntermediario}
          />

          {!pessoasValidation.ok && (
            <p
              className="rounded-exeq border border-warning-border bg-warning-surface p-3 text-sm text-warning-text"
              role="status"
              data-testid="wizard-pessoas-validation"
            >
              {pessoasValidation.message}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              onClick={() => advanceFrom("pessoas")}
              disabled={!isPessoasTabComplete(form) || !pessoasValidation.ok}
              data-testid="wizard-advance-pessoas"
            >
              Avançar
            </Button>
          </div>
        </Card>
      )}

      {activeTab === "servico" && (
        <Card title="Serviço — local, tributação e descrição" data-testid="wizard-panel-servico">
          <ServicoTab
            municipioOptions={PILOT_MUNICIPIOS.map((m) => ({
              value: m.ibge_code,
              label: m.label,
            }))}
            ibgeCode={form.ibge_code}
            competenceDate={form.competence_date}
            description={form.description}
            tenantServices={(servicesQuery.data?.items ?? []).map((s) => ({
              id: s.id,
              service_code: s.service_code,
            }))}
            fields={form.servico}
            onPatchCore={(patch) => patchForm(patch)}
            onPatchDetails={patchServico}
            onResolvedServiceId={(id) => patchForm({ service_id: id })}
          />

          {!servicoValidation.ok && (
            <p
              className="rounded-exeq border border-warning-border bg-warning-surface p-3 text-sm text-warning-text"
              role="status"
              data-testid="wizard-servico-validation"
            >
              {servicoValidation.message}
            </p>
          )}

          <div className="flex justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => goToTab("pessoas")}>
              Voltar
            </Button>
            <Button
              type="button"
              onClick={() => advanceFrom("servico")}
              disabled={!isServicoTabComplete(form) || !servicoValidation.ok}
              data-testid="wizard-advance-servico"
            >
              Avançar
            </Button>
          </div>
        </Card>
      )}

      {activeTab === "valores" && (
        <Card title="Valores e tributação" data-testid="wizard-panel-valores">
          <ValoresTab
            amountDisplay={form.amount_display}
            fiscalProfileName={form.fiscal_profile_name}
            fields={form.valores}
            amountCents={amountCents}
            preview={preview}
            previewLoading={phase === "previewing"}
            previewError={livePreviewError}
            onPatchAmount={(amount_display) => patchForm({ amount_display })}
            onPatchFiscalProfile={(fiscal_profile_name) =>
              patchForm({ fiscal_profile_name })
            }
            onPatchFields={patchValores}
          />

          {!valoresValidation.ok && (
            <p
              className="rounded-exeq border border-warning-border bg-warning-surface p-3 text-sm text-warning-text"
              role="status"
              data-testid="wizard-valores-validation"
            >
              {valoresValidation.message}
            </p>
          )}

          <div className="flex justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => goToTab("servico")}>
              Voltar
            </Button>
            <Button
              type="button"
              onClick={() => void handlePreview()}
              loading={phase === "previewing"}
              disabled={
                !isValoresTabComplete(amountCents) ||
                !pessoasValidation.ok ||
                !servicoValidation.ok ||
                !valoresValidation.ok
              }
              data-testid="wizard-generate-preview"
            >
              Revisar e emitir
            </Button>
          </div>
        </Card>
      )}

      {activeTab === "emitir" && (
        <EmitirTab
          form={form}
          amountCents={amountCents}
          labels={{
            providerLabel:
              providerOptions.find((p) => p.value === form.provider_id)?.label ?? "",
            customerLabel:
              customerOptions.find((c) => c.value === form.customer_id)?.label ?? "",
            serviceLabel:
              form.servico.codigo_tributacao_nacional
                ? form.servico.codigo_tributacao_nacional_descricao
                  ? `${form.servico.codigo_tributacao_nacional} - ${form.servico.codigo_tributacao_nacional_descricao}`
                  : form.servico.codigo_tributacao_nacional
                : serviceOptions.find((s) => s.value === form.service_id)?.label ?? "",
            municipioLabel: municipioLabel(form.ibge_code),
          }}
          preview={preview}
          phase={phase}
          error={error}
          issueStatus={issue?.status}
          onEditTab={goToTab}
          onEmit={() => void handleEmit()}
        />
      )}
    </div>
  );
}
