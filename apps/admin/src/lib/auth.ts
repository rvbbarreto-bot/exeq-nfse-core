const TOKEN_KEY = "exeq_admin_token";

function migrateLegacyToken(): void {
  if (typeof window === "undefined") return;
  const legacy = localStorage.getItem(TOKEN_KEY);
  if (legacy && !sessionStorage.getItem(TOKEN_KEY)) {
    sessionStorage.setItem(TOKEN_KEY, legacy);
    localStorage.removeItem(TOKEN_KEY);
  }
}

function storage(): Storage {
  migrateLegacyToken();
  return sessionStorage;
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return storage().getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  storage().setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

export function isAuthenticated(): boolean {
  return Boolean(getToken());
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function getUserRoles(): string[] {
  const token = getToken();
  if (!token) return [];
  const payload = decodeJwtPayload(token);
  const roles = payload?.roles;
  return Array.isArray(roles) ? roles.map(String) : [];
}

export function isAccountantOnly(): boolean {
  const roles = getUserRoles();
  return roles.includes("accountant") && !roles.includes("tenant_admin");
}

export function hasRole(role: string): boolean {
  return getUserRoles().includes(role);
}
