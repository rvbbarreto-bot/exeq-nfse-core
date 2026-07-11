import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: "var(--color-surface-primary)",
          secondary: "var(--color-surface-secondary)",
          hover: "var(--color-surface-hover)",
        },
        border: "var(--color-border)",
        primary: {
          DEFAULT: "var(--color-primary)",
          light: "var(--color-primary-light)",
        },
        error: {
          DEFAULT: "var(--color-error)",
          surface: "var(--color-surface-error)",
          border: "var(--color-border-error)",
          text: "var(--color-text-error)",
        },
        success: {
          DEFAULT: "var(--color-success)",
          surface: "var(--color-surface-success)",
          border: "var(--color-border-success)",
          text: "var(--color-text-success)",
        },
        warning: {
          DEFAULT: "var(--color-warning)",
          surface: "var(--color-surface-warning)",
          border: "var(--color-border-warning)",
          text: "var(--color-text-warning)",
        },
        text: {
          primary: "var(--color-text-primary)",
          secondary: "var(--color-text-secondary)",
          disabled: "var(--color-text-disabled)",
        },
      },
      fontFamily: {
        sans: ["var(--exeq-font)", "system-ui", "sans-serif"],
      },
      borderRadius: {
        exeq: "0.5rem",
      },
      boxShadow: {
        exeq: "var(--exeq-popover-shadow)",
        focus: "var(--exeq-focus-ring)",
      },
    },
  },
  plugins: [],
} satisfies Config;
