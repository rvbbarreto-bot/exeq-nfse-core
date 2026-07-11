import { create } from "zustand";

type UiStore = {
  theme: "light" | "dark";
  sidebarCollapsed: boolean;
  setTheme: (theme: "light" | "dark") => void;
  toggleTheme: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
};

const THEME_KEY = "exeq_admin_theme";

function readTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  const stored = localStorage.getItem(THEME_KEY);
  return stored === "dark" ? "dark" : "light";
}

function applyTheme(theme: "light" | "dark"): void {
  if (typeof document === "undefined") return;
  if (theme === "dark") {
    document.documentElement.dataset.theme = "dark";
  } else {
    delete document.documentElement.dataset.theme;
  }
  localStorage.setItem(THEME_KEY, theme);
}

const initialTheme = readTheme();
applyTheme(initialTheme);

export const useUiStore = create<UiStore>((set, get) => ({
  theme: initialTheme,
  sidebarCollapsed: false,
  setTheme: (theme) => {
    applyTheme(theme);
    set({ theme });
  },
  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    applyTheme(next);
    set({ theme: next });
  },
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
}));
