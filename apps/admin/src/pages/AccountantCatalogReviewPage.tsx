import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client.js";
import { AppShell } from "../components/AppShell.js";
import { getToken, hasRole } from "../lib/auth.js";
import {
  DEFAULT_PUBLISH_CHECKLIST,
  PUBLISH_GATE_LABELS,
  type PublishChecklist,
  type PublishGateId,
} from "../lib/catalog-ui.js";

const ACCOUNTANT_GATES: PublishGateId[] = [
  "csv_validated",
  "rules_reviewed",
  "validado_contador",
];

export function AccountantCatalogReviewPage() {
  const { id } = useParams<{ id: string }>();
  const token = getToken()!;
  const qc = useQueryClient();
  const isAccountant = hasRole("accountant");

  const diffQuery = useQuery({
    queryKey: ["catalog-diff", id],
    queryFn: () => api.getCatalogDiff(token, id!),
    enabled: Boolean(id),
  });

  const approvalsQuery = useQuery({
    queryKey: ["catalog-approvals", id],
    queryFn: () => api.listCatalogApprovals(token, id!),
    enabled: Boolean(id),
  });

  const rulesQuery = useQuery({
    queryKey: ["catalog-rules", id],
    queryFn: () => api.listRules(token, id!),
    enabled: Boolean(id),
  });

  const approve = useMutation({
    mutationFn: (gateId: PublishGateId) => api.approveCatalogGate(token, id!, gateId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["catalog-approvals", id] });
      qc.invalidateQueries({ queryKey: ["accountant-pending-catalogs"] });
    },
  });

  const checklist: PublishChecklist =
    approvalsQuery.data?.checklist ?? DEFAULT_PUBLISH_CHECKLIST;

  return (
    <AppShell>
      <main className="page">
        <p>
          <Link to="/accountant">← Portal do Contador</Link>
        </p>
        <h1>Revisão de catálogo</h1>

        {diffQuery.data && (
          <section className="card">
            <h2>Diff vs publicado</h2>
            <ul>
              <li>Rascunho: {diffQuery.data.draft_rule_count} regras</li>
              <li>Publicado: {diffQuery.data.published_rule_count} regras</li>
              <li>Novas: {diffQuery.data.added_rules}</li>
              <li>Removidas: {diffQuery.data.removed_rules}</li>
              <li>Alíquotas alteradas: {diffQuery.data.changed_rates}</li>
            </ul>
          </section>
        )}

        <section className="card">
          <h2>Gates de publicação</h2>
          <ul>
            {ACCOUNTANT_GATES.map((gate) => (
              <li key={gate}>
                {PUBLISH_GATE_LABELS[gate]}: {checklist[gate] ? "✅" : "⏳"}
                {isAccountant && !checklist[gate] && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ marginLeft: "0.75rem" }}
                    disabled={approve.isPending}
                    onClick={() => approve.mutate(gate)}
                  >
                    Assinar
                  </button>
                )}
              </li>
            ))}
          </ul>
          {approve.isError && (
            <p className="error">Falha ao registrar aprovação (verifique permissões/flag).</p>
          )}
        </section>

        <section className="card">
          <h2>Timeline de assinaturas</h2>
          {(approvalsQuery.data?.approvals ?? []).length === 0 && (
            <p className="muted">Nenhuma assinatura registrada.</p>
          )}
          <ul>
            {(approvalsQuery.data?.approvals ?? []).map((a) => (
              <li key={a.id}>
                {PUBLISH_GATE_LABELS[a.gate_id as PublishGateId] ?? a.gate_id} —{" "}
                {new Date(a.approved_at).toLocaleString("pt-BR")}
                <br />
                <code>{a.signature_ref.slice(0, 16)}…</code>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>Regras (amostra)</h2>
          <table className="data-table">
            <thead>
              <tr>
                <th>IBGE</th>
                <th>Serviço</th>
                <th>Regime</th>
                <th>ISS</th>
              </tr>
            </thead>
            <tbody>
              {(rulesQuery.data?.items ?? []).slice(0, 20).map((r) => (
                <tr key={r.id}>
                  <td>{r.ibge_code}</td>
                  <td>{r.service_code}</td>
                  <td>{r.tax_regime}</td>
                  <td>{r.iss_rate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </AppShell>
  );
}
