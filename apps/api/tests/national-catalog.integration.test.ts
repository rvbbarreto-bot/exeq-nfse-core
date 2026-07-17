import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { closeDb, getDb } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import {
  clampCatalogLimit,
  searchNationalServices,
  searchNbs,
} from "../src/modules/catalog-nacional/national-catalog.service.js";

describe("Catálogo nacional — CTN + NBS", () => {
  let token: string;

  beforeAll(async () => {
    await runMigrations();

    const db = getDb();
    const [svc] = await db<{ count: string }[]>`
      SELECT count(*)::text AS count FROM exeq_core.national_service_catalog
    `;
    const [nbs] = await db<{ count: string }[]>`
      SELECT count(*)::text AS count FROM exeq_core.national_nbs_catalog
    `;
    if (Number(svc?.count ?? 0) < 300 || Number(nbs?.count ?? 0) < 1000) {
      throw new Error(
        `Seed nacional ausente (services=${svc?.count}, nbs=${nbs?.count}). Rode: npm run seed:national-catalog -w @exeq/api`,
      );
    }

    const app = await buildApp();
    const login = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: "admin@piloto.local", password: "changeme" },
    });
    expect(login.statusCode).toBe(200);
    token = login.json().access_token as string;
    await app.close();
  }, 60_000);

  afterAll(async () => {
    await closeDb();
  });

  it("clamp limita a 50", () => {
    expect(clampCatalogLimit(999)).toBe(50);
  });

  it("sem termo — primeiros itens ordenados por codigo", async () => {
    const items = await searchNationalServices(getDb(), undefined, 5);
    expect(items).toHaveLength(5);
    expect(items[0]?.codigo).toBe("01.01.01");
    const codes = items.map((i) => i.codigo);
    expect([...codes].sort()).toEqual(codes);
  });

  it("busca por codigo parcial", async () => {
    const items = await searchNationalServices(getDb(), "01.07", 10);
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.codigo.startsWith("01.07") || i.codigo.includes("01.07"))).toBe(
      true,
    );
    expect(items.some((i) => i.codigo === "01.07.01" || i.codigo.startsWith("01.07"))).toBe(true);
  });

  it("busca por palavra do meio da descricao", async () => {
    const items = await searchNationalServices(getDb(), "hospedagem", 10);
    expect(items.length).toBeGreaterThan(0);
    expect(
      items.some(
        (i) =>
          i.descricao.toLowerCase().includes("hospedagem") ||
          i.subgrupo.toLowerCase().includes("hospedagem") ||
          i.grupo.toLowerCase().includes("hospedagem"),
      ),
    ).toBe(true);
  });

  it("busca sem acento encontra termo acentuado (via busca_rapida)", async () => {
    const withAccent = await searchNationalServices(getDb(), "analise", 10);
    expect(withAccent.length).toBeGreaterThan(0);
    expect(withAccent.some((i) => /an[aá]lise/i.test(i.descricao))).toBe(true);
  });

  it("limit acima de 50 e truncado para 50", async () => {
    const items = await searchNationalServices(getDb(), undefined, 200);
    expect(items).toHaveLength(50);
  });

  it("NBS — sem termo ordena por codigo", async () => {
    const items = await searchNbs(getDb(), undefined, 3);
    expect(items).toHaveLength(3);
    const codes = items.map((i) => i.codigo);
    expect([...codes].sort()).toEqual(codes);
  });

  it("GET /v1/catalog/national-services autenticado", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/v1/catalog/national-services?q=01.01&limit=5",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { items: Array<{ codigo: string }> };
    expect(body.items.length).toBeGreaterThan(0);
    expect(body.items.length).toBeLessThanOrEqual(5);
    await app.close();
  });

  it("GET /v1/catalog/nbs autenticado", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/v1/catalog/nbs?q=edificacoes&limit=5",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { items: Array<{ codigo: string; descricao: string }> };
    expect(body.items.length).toBeGreaterThan(0);
    await app.close();
  });

  it("GET sem auth retorna 401", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/v1/catalog/national-services",
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});
