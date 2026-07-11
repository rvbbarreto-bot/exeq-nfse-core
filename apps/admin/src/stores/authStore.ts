import { create } from "zustand";
import {
  clearToken as clearStoredToken,
  decodeJwtPayload,
  getToken,
  getUserRoles,
  setToken as persistToken,
} from "../lib/auth.js";

type AuthStore = {
  token: string | null;
  roles: string[];
  setToken: (token: string) => void;
  clearToken: () => void;
  refreshRoles: () => void;
};

export const useAuthStore = create<AuthStore>((set) => ({
  token: getToken(),
  roles: getUserRoles(),
  setToken: (token) => {
    persistToken(token);
    set({ token, roles: getUserRoles() });
  },
  clearToken: () => {
    clearStoredToken();
    set({ token: null, roles: [] });
  },
  refreshRoles: () => set({ roles: getUserRoles() }),
}));

export function useAuth() {
  const token = useAuthStore((s) => s.token);
  const roles = useAuthStore((s) => s.roles);
  const setToken = useAuthStore((s) => s.setToken);
  const clearToken = useAuthStore((s) => s.clearToken);

  const payload = token ? decodeJwtPayload(token) : null;
  const email = payload?.email ? String(payload.email) : null;
  const tenantId = payload?.tenant_id ? String(payload.tenant_id) : null;

  return {
    token,
    roles,
    email,
    tenantId,
    isAuthenticated: Boolean(token),
    setToken,
    clearToken,
    hasRole: (role: string) => roles.includes(role),
    isAccountantOnly: roles.includes("accountant") && !roles.includes("tenant_admin"),
  };
}
