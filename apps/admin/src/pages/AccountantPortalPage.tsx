import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api/client.js";
import { AppShell } from "../components/AppShell.js";
import { getToken } from "../lib/auth.js";
import { PUBLISH_GATE_LABELS, type PublishGateId } from "../lib/catalog-ui.js";

export function AccountantPortalPage() {
  const token = getToken()!;

  const pendingQuery = useQuery({
    queryKey: ["accountant-pending-catalogs"],
    queryFn: () => api.listCatalogsPendingReview(token),
  });

  const items = pendingQuery.data?.items ?? [];

  return (
    <AppShell>
      <main className="page">
        <h1>Portal do Contador</h1>
        <p className="muted">
          Revise catálogos em rascunho, assine gates fiscais e acompanhe diferenças vs publicado.
        </p>

        {pendingQuery.isLoading && <p>Carregando...</p>}
        {pendingQuery.isError && (
          <p className="error">
            Não foi possível carregar pendências. Verifique se{" "}
            <code>FEATURE_ACCOUNTANT_PORTAL</code> está ativa.
          </p>
        )}

        {!pendingQuery.isLoading && items.length === 0 && (
          <p className="card">Nenhum catálogo aguardando revisão contábil.</p>
        )}

        {items.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Versão</th>
                <th>Regras</th>
                <th>Gates pendentes</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id}>
                  <td>v{c.version}</td>
                  <td>{c.rule_count}</td>
                  <td>
                    {c.pending_gates
                      .map((g) => PUBLISH_GATE_LABELS[g as PublishGateId] ?? g)
                      .join(", ")}
                  </td>
                  <td>
                    <Link to={`/accountant/catalogs/${c.id}`}>Revisar</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <p className="muted" style={{ marginTop: "1.5rem" }}>
          <Link to="/issues">Emissões (somente leitura)</Link>
        </p>
      </main>
    </AppShell>
  );
}
