import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "../../config/env.js";

export class DasPdfNotFoundError extends Error {
  constructor() {
    super("DAS_PDF_NOT_FOUND");
    this.name = "DasPdfNotFoundError";
  }
}

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");

function storageRoot(): string {
  return path.isAbsolute(env.NF_ARTIFACT_STORAGE_DIR)
    ? env.NF_ARTIFACT_STORAGE_DIR
    : path.join(rootDir, env.NF_ARTIFACT_STORAGE_DIR);
}

export function dasPdfRelativePath(tenantId: string, guiaId: string): string {
  return path.posix.join("das", tenantId, `${guiaId}.pdf`);
}

function absolutePath(relativePath: string): string {
  return path.join(storageRoot(), relativePath);
}

export async function storeDasGuiaPdf(
  tenantId: string,
  guiaId: string,
  content: Buffer,
): Promise<string> {
  const relativePath = dasPdfRelativePath(tenantId, guiaId);
  const absolute = absolutePath(relativePath);
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, content);
  return relativePath;
}

export async function readDasGuiaPdf(
  tenantId: string,
  guiaId: string,
  pdfStorageKey: string | null,
): Promise<Buffer> {
  if (!pdfStorageKey?.trim()) {
    throw new DasPdfNotFoundError();
  }
  const expected = dasPdfRelativePath(tenantId, guiaId);
  if (pdfStorageKey !== expected) {
    throw new DasPdfNotFoundError();
  }
  try {
    return await readFile(absolutePath(pdfStorageKey));
  } catch {
    throw new DasPdfNotFoundError();
  }
}
