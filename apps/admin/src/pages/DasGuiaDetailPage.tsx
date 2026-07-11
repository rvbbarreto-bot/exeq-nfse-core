import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { RegisterGuiaPagamentoInput } from "@exeq/shared";
import { api, ApiError } from "../api/client.js";
import { AppShell } from "../components/AppShell.js";
import { PortalPage } from "../components/PortalPage.js";
import { PortalPageHeader } from "../components/PortalPageHeader.js";
import { getToken } from "../lib/auth.js";
import {
  canDownloadDasGuiaPdf,
  canRegisterGuiaPagamento,
  formatCompetencia,
  formatComplianceStatus,
  formatCurrencyBrl,
  formatDateBr,
  formatGuiaStatus,
  formatTipoGuia,
  guiaStatusClass,
} from "../lib/das-ui.js";

const MEIO_OPTIONS = [
  { value: "pix", label: "PIX" },
  { value: "boleto", label: "Boleto" },
  { value: "manual", label: "Manual" },
  { value: "conciliacao", label: "Conciliacao" },
] as const;

export function DasGuiaDetailPage() {
  const { id } = useParams<{ id: string }>();
  const token = getToken()!;
  const qc = useQueryClient();
  const [copyMsg, setCopyMsg] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [payValor, setPayValor] = useState("");
  const [payData, setPayData] = useState(new Date().toISOString().slice(0, 10));
  const [payMeio, setPayMeio] = useState<RegisterGuiaPagamentoInput["meio"]>("pix");
  const [downloading, setDownloading] = useState(false);

  const guiaQuery = useQuery({
    queryKey: ["das-guia", id],
    queryFn: () => api.getDasGuia(token, id!),
    enabled: Boolean(id),
  });

  const pagamentosQuery = useQuery({
    queryKey: ["das-guia-pagamentos", id],
    queryFn: () => api.listGuiaPagamentos(token, id!),
    enabled: Boolean(id),
  });

  const payMutation = useMutation({
    mutationFn: (body: RegisterGuiaPagamentoInput) => api.registerGuiaPagamento(token, id!, body),
    onSuccess: () => {
      setPayError(null);
      void qc.invalidateQueries({ queryKey: ["das-guia", id] });
      void qc.invalidateQueries({ queryKey: ["das-guia-pagamentos", id] });
      void qc.invalidateQueries({ queryKey: ["das-guias"] });
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ApiError &&
        err.body &&
        typeof err.body === "object" &&
        err.body !== null &&
        "message" in err.body
          ? String((err.body as { message: string }).message)
          : "Nao foi possivel registrar o pagamento.";
      setPayError(message);
    },
  });

  const guia = guiaQuery.data?.guia;

  async function copyText(label: string, value: string | null) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopyMsg(`${label} copiado.`);
      setTimeout(() => setCopyMsg(null), 2500);
    } catch {
      setCopyMsg(`Nao foi possivel copiar ${label.toLowerCase()}.`);
    }
  }

  async function downloadPdf() {
    if (!guia || !id) return;
    setDownloading(true);
    try {
      await api.downloadDasGuiaPdf(token, id, `guia-${guia.tipo_guia.toLowerCase()}-${guia.competencia}.pdf`);
    } catch {
      setCopyMsg("PDF indisponivel.");
    } finally {
      setDownloading(false);
    }
  }

  function submitPagamento(e: React.FormEvent) {
    e.preventDefault();
    setPayError(null);
    const valor = Number(payValor.replace(",", "."));
    if (!valor || valor <= 0) {
      setPayError("Informe o valor pago.");
      return;
    }
    payMutation.mutate({
      valor_pago: valor,
      data_pagamento: payData,
      meio: payMeio,
    });
  }

  return (
    <AppShell>
      <PortalPage testId="page-das-guia-detail">
        <p>
          <Link to="/das/guias">← Voltar para guias</Link>
        </p>
        {guiaQuery.isLoading && <p>Carregando…</p>}
        {guiaQuery.error && <p className="error">Guia nao encontrada.</p>}
        {copyMsg ? <p className="ok">{copyMsg}</p> : null}

        {guia ? (
          <>
            <PortalPageHeader
              title={`${formatTipoGuia(guia.tipo_guia)} — ${formatCompetencia(guia.competencia)}`}
              actions={
                <span className={`pill ${guiaStatusClass(guia.status)}`}>{formatGuiaStatus(guia.status)}</span>
              }
            />

            {canDownloadDasGuiaPdf(guia) ? (
              <p>
                <button type="button" data-testid="das-download-pdf" disabled={downloading} onClick={() => void downloadPdf()}>
                  {downloading ? "Baixando…" : "Baixar PDF"}
                </button>
              </p>
            ) : null}

            <div className="dash-mid">
              <article className="dash-panel">
                <h2 className="dash-panel__title">Valores</h2>
                <dl className="detail-list">
                  <div>
                    <dt>Principal</dt>
                    <dd>{formatCurrencyBrl(guia.valor_principal)}</dd>
                  </div>
                  <div>
                    <dt>Multa</dt>
                    <dd>{formatCurrencyBrl(guia.valor_multa)}</dd>
                  </div>
                  <div>
                    <dt>Juros</dt>
                    <dd>{formatCurrencyBrl(guia.valor_juros)}</dd>
                  </div>
                  <div>
                    <dt>Total</dt>
                    <dd>
                      <strong>{formatCurrencyBrl(guia.valor_total)}</strong>
                    </dd>
                  </div>
                  <div>
                    <dt>Vencimento</dt>
                    <dd>{formatDateBr(guia.data_vencimento)}</dd>
                  </div>
                </dl>
              </article>

              <article className="dash-panel">
                <h2 className="dash-panel__title">Compliance</h2>
                <dl className="detail-list">
                  <div>
                    <dt>Status</dt>
                    <dd>{formatComplianceStatus(guia.compliance_status)}</dd>
                  </div>
                  <div>
                    <dt>Motivo</dt>
                    <dd>{guia.compliance_motivo ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Versao</dt>
                    <dd>{guia.versao_atual}</dd>
                  </div>
                </dl>
              </article>
            </div>

            <section className="dash-panel">
              <h2 className="dash-panel__title">Pagamento</h2>
              <dl className="detail-list">
                <div>
                  <dt>Linha digitavel</dt>
                  <dd className="mono">{guia.linha_digitavel ?? "—"}</dd>
                  {guia.linha_digitavel ? (
                    <button type="button" onClick={() => void copyText("Linha digitavel", guia.linha_digitavel)}>
                      Copiar linha
                    </button>
                  ) : null}
                </div>
                <div>
                  <dt>PIX copia e cola</dt>
                  <dd className="mono">{guia.pix_copia_cola ?? "—"}</dd>
                  {guia.pix_copia_cola ? (
                    <button type="button" onClick={() => void copyText("PIX", guia.pix_copia_cola)}>
                      Copiar PIX
                    </button>
                  ) : null}
                </div>
              </dl>
            </section>

            {canRegisterGuiaPagamento(guia.status) ? (
              <section className="dash-panel" data-testid="das-register-payment">
                <h2 className="dash-panel__title">Registrar pagamento</h2>
                <form onSubmit={submitPagamento} className="grid filter-grid">
                  <label>
                    Valor pago
                    <input
                      type="text"
                      inputMode="decimal"
                      value={payValor}
                      onChange={(e) => setPayValor(e.target.value)}
                      placeholder={String(guia.valor_total)}
                      required
                    />
                  </label>
                  <label>
                    Data pagamento
                    <input type="date" value={payData} onChange={(e) => setPayData(e.target.value)} required />
                  </label>
                  <label>
                    Meio
                    <select value={payMeio} onChange={(e) => setPayMeio(e.target.value as RegisterGuiaPagamentoInput["meio"])}>
                      {MEIO_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="filter-actions">
                    <button type="submit" disabled={payMutation.isPending}>
                      {payMutation.isPending ? "Salvando…" : "Confirmar pagamento"}
                    </button>
                  </div>
                </form>
                {payError ? <p className="error">{payError}</p> : null}
              </section>
            ) : null}

            {(pagamentosQuery.data?.pagamentos.length ?? 0) > 0 ? (
              <section className="dash-panel">
                <h2 className="dash-panel__title">Historico de pagamentos</h2>
                <ul>
                  {pagamentosQuery.data!.pagamentos.map((p) => (
                    <li key={p.id}>
                      {formatDateBr(p.data_pagamento)} — {formatCurrencyBrl(p.valor_pago)} ({p.meio})
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : null}
      </PortalPage>
    </AppShell>
  );
}
