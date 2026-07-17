import { useCallback, useRef, useState } from "react";
import type { EmitNfseRequest, FiscalPreviewRequest } from "@exeq/shared";
import { isTerminalNfIssueStatus, type NfIssueStatus } from "@exeq/shared";
import { api, type NfIssueDetail } from "../api/client.js";
import { parseFiscalApiError } from "../lib/fiscalErrors.js";
import { getToken } from "../lib/auth.js";

const POLL_INTERVAL_MS = 3000;
const POLL_MAX_ATTEMPTS = 40;

export type EmissionPhase = "idle" | "previewing" | "emitting" | "polling" | "done" | "error";

export function useNFSeEmission() {
  const [phase, setPhase] = useState<EmissionPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [issue, setIssue] = useState<NfIssueDetail | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearTimeout(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const pollIssue = useCallback(
    async (issueId: string, attempt = 0): Promise<NfIssueDetail> => {
      const token = getToken();
      if (!token) throw new Error("Sessão expirada.");

      const detail = await api.getIssue(token, issueId);
      setIssue(detail);

      if (isTerminalNfIssueStatus(detail.status as NfIssueStatus)) {
        setPhase("done");
        return detail;
      }

      if (attempt >= POLL_MAX_ATTEMPTS) {
        setPhase("done");
        return detail;
      }

      return new Promise((resolve, reject) => {
        pollRef.current = setTimeout(() => {
          pollIssue(issueId, attempt + 1).then(resolve).catch(reject);
        }, POLL_INTERVAL_MS);
      });
    },
    [],
  );

  const preview = useCallback(async (body: FiscalPreviewRequest) => {
    const token = getToken();
    if (!token) throw new Error("Sessão expirada.");
    setPhase("previewing");
    setError(null);
    try {
      const res = await api.fiscalPreview(token, body);
      setPhase("idle");
      return res;
    } catch (err) {
      const msg = parseFiscalApiError(err);
      setError(msg);
      setPhase("error");
      throw err;
    }
  }, []);

  const emit = useCallback(
    async (body: EmitNfseRequest) => {
      stopPolling();
      const token = getToken();
      if (!token) throw new Error("Sessão expirada.");

      setPhase("emitting");
      setError(null);
      setIssue(null);

      try {
        const res = await api.emitIssue(token, body);
        setPhase("polling");
        const detail = await pollIssue(res.issue_id);
        return detail;
      } catch (err) {
        const msg = parseFiscalApiError(err);
        setError(msg);
        setPhase("error");
        throw err;
      }
    },
    [pollIssue, stopPolling],
  );

  const reset = useCallback(() => {
    stopPolling();
    setPhase("idle");
    setError(null);
    setIssue(null);
  }, [stopPolling]);

  return { phase, error, issue, preview, emit, reset, stopPolling };
}
