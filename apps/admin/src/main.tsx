import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@exeq/ui-tokens";
import { App } from "./App.js";
import { initSentry } from "./services/sentry.js";
import "./styles/global.css";
import "./styles.css";

initSentry();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
