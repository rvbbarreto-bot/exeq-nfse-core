import { Moon, Sun } from "lucide-react";
import { Button } from "../../atoms/Button/Button.js";
import { useUiStore } from "../../../stores/uiStore.js";

export function ThemeToggle() {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const isDark = theme === "dark";

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="w-full justify-start text-[#cbd5e1] hover:bg-white/10 hover:text-white"
      data-testid="theme-toggle"
      aria-label={isDark ? "Ativar tema claro" : "Ativar tema escuro"}
      aria-pressed={isDark}
      onClick={toggleTheme}
    >
      {isDark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
      {isDark ? "Tema claro" : "Tema escuro"}
    </Button>
  );
}
