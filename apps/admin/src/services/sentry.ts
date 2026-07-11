type SentryLike = {
  init: (options: Record<string, unknown>) => void;
  captureException: (error: unknown) => void;
};

let sentry: SentryLike | null = null;
let initialized = false;

export function initSentry(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  if (!dsn) return;

  void import("@sentry/react")
    .then((mod) => {
      mod.init({
        dsn,
        environment: import.meta.env.MODE,
        release: import.meta.env.VITE_APP_RELEASE,
        integrations: [mod.browserTracingIntegration(), mod.replayIntegration()],
        tracesSampleRate: 0.1,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 1,
      });
      sentry = mod;
    })
    .catch(() => {
      // Sentry opcional — nao bloqueia o portal
    });
}

export function captureException(error: unknown): void {
  sentry?.captureException(error);
}
