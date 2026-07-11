import type { NfArtifactKind } from "./nf-artifact.service.js";

/** Valida magic bytes / prefixo esperado para PDF e XML da NFS-e. */
export function isValidNfArtifactContent(kind: NfArtifactKind, content: Buffer): boolean {
  if (content.length < 8) return false;
  if (kind === "pdf") {
    return content.slice(0, 4).toString("ascii") === "%PDF";
  }
  const head = content.slice(0, 64).toString("utf8").trimStart();
  return head.startsWith("<?xml") || head.startsWith("<");
}
