import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../src/config/env.js";
import { HttpFocusClient } from "../src/modules/integration/focus/focus-client.js";

const CONSULT_JSON = {
  cnpj_prestador: "37229907000137",
  ref: "exeq-test-ref",
  status: "autorizado",
  numero: "63",
  url_danfse:
    "https://focusnfe.s3.sa-east-1.amazonaws.com/arquivos/prestador/DANFSEs/NFS-test.pdf",
  caminho_xml_nota_fiscal: "/arquivos/prestador/XMLsNFSe/NFS-test-nfse.xml",
};

const PDF_BYTES = Buffer.from("%PDF-1.4\n% mock nfs-e pdf\n%%EOF\n");
const XML_BYTES = Buffer.from('<?xml version="1.0"?><NFSe/>');

describe("HttpFocusClient.downloadNfsenArtifact", () => {
  const originalFetch = globalThis.fetch;
  const focusBase = env.FOCUS_BASE_URL;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("prefers url_danfse (S3) without Focus auth and rejects JSON consult body", async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const href = String(url);
      if (href.endsWith("/v2/nfsen/exeq-test-ref")) {
        return new Response(JSON.stringify(CONSULT_JSON), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (href.includes("amazonaws.com") && href.endsWith(".pdf")) {
        const headers = init?.headers as Record<string, string> | undefined;
        expect(headers?.Authorization).toBeUndefined();
        return new Response(PDF_BYTES, {
          status: 200,
          headers: { "Content-Type": "application/pdf" },
        });
      }
      if (href.endsWith("/v2/nfsen/exeq-test-ref.pdf")) {
        return new Response(JSON.stringify(CONSULT_JSON), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("not found", { status: 404 });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const client = new HttpFocusClient();
    const content = await client.downloadNfsenArtifact("token", "exeq-test-ref", "pdf");

    expect(content.equals(PDF_BYTES)).toBe(true);
    expect(fetchMock).toHaveBeenCalled();
  });

  it("downloads XML from Focus path with auth when consult provides caminho_xml", async () => {
    const xmlUrl = `${focusBase}${CONSULT_JSON.caminho_xml_nota_fiscal}`;
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const href = String(url);
      if (href.endsWith("/v2/nfsen/exeq-test-ref")) {
        return new Response(JSON.stringify(CONSULT_JSON), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (href === xmlUrl) {
        const headers = init?.headers as Record<string, string> | undefined;
        expect(headers?.Authorization).toMatch(/^Basic /);
        return new Response(XML_BYTES, {
          status: 200,
          headers: { "Content-Type": "application/xml" },
        });
      }
      return new Response("not found", { status: 404 });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const client = new HttpFocusClient();
    const content = await client.downloadNfsenArtifact("token", "exeq-test-ref", "xml");

    expect(content.equals(XML_BYTES)).toBe(true);
  });
});
