import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client.js";
import { Button } from "../components/atoms/Button/Button.js";
import { Input } from "../components/atoms/Input/Input.js";
import { useAuthStore } from "../stores/authStore.js";
export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("admin@piloto.local");
  const [password, setPassword] = useState("changeme");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.login(email, password);
      useAuthStore.getState().setToken(res.access_token);
      navigate("/");
    } catch {
      setError("Falha no login. Verifique email e senha.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-layout">
      <div className="login-brand">
        <h1 className="login-brand__logo">EXEQ</h1>
        <p className="login-brand__tag">NFS-e &amp; Cobrança</p>
        <p className="login-brand__lead">
          Portal unificado para emissão de NFS-e, cobrança gateway e guias fiscais DAS/DARF — multi-tenant com
          rastreabilidade operacional.
        </p>
        <p className="login-brand__sub">
          Acesso restrito a operadores e contadores autorizados. Sessão JWT com isolamento por tenant (RLS).
        </p>
      </div>
      <div className="login-panel">
        <div className="login-card">
          <h2 className="login-card__title">Entrar</h2>
          <p className="login-card__subtitle">E-mail e senha do tenant piloto ou produção</p>
          <form onSubmit={onSubmit} className="stack">
            <Input
              id="login-email"
              label="E-mail"
              type="email"
              data-testid="login-email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Input
              id="login-password"
              label="Senha"
              type="password"
              data-testid="login-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {error ? (
              <div className="banner-err" role="alert">
                {error}
              </div>
            ) : null}
            <Button
              type="submit"
              className="btn-login-cta w-full"
              data-testid="login-submit"
              loading={loading}
            >
              Entrar
            </Button>
          </form>          <div className="login-footer">Autenticação JWT · RLS · auditoria de emissão</div>
        </div>
      </div>
    </main>
  );
}
