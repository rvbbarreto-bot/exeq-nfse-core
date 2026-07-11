import { test, expect } from "@playwright/test";
import { ensureEmissionMasterData, homologEnv } from "./helpers/homolog-env.js";
import { loginAdmin } from "./helpers/login.js";

test.describe("NFSe wizard — portal admin", () => {
  test("UAT-WIZ-01 — wizard exibe 5 passos e navega ate tomador", async ({ page, request }) => {
    await loginAdmin(page);
    await page.goto("/issues/new");
    await expect(page.getByTestId("nfse-wizard")).toBeVisible();
    await expect(page.getByTestId("wizard-step-0")).toBeVisible();
    await expect(page.getByTestId("wizard-step-2")).toContainText("Tomador");

    const token = await request.post(`${homologEnv.apiBase}/v1/auth/login`, {
      data: { email: homologEnv.email, password: homologEnv.password },
    });
    expect(token.ok()).toBeTruthy();
    const { access_token } = (await token.json()) as { access_token: string };
    const md = await ensureEmissionMasterData(request, access_token);

    await page.getByTestId("wizard-provider").selectOption(md.providerId);
    await page.getByTestId("wizard-customer").selectOption(md.customerId);
    await page.getByTestId("wizard-service").selectOption(md.serviceId);
    await page.getByRole("button", { name: "Continuar" }).click();

    await expect(page.getByTestId("wizard-ibge")).toBeVisible();
    await page.getByTestId("wizard-ibge").selectOption("3504107");
    await page.getByTestId("wizard-amount").fill("1500,00");
    await page.getByRole("button", { name: "Continuar" }).click();

    await expect(page.getByTestId("wizard-tomador-step")).toBeVisible();
    await page.getByTestId("wizard-tomador-override").check();
    await page.getByTestId("wizard-tomador-street").fill("Rua Homolog E2E");
    await page.getByTestId("wizard-tomador-number").fill("100");
    await page.getByTestId("wizard-tomador-district").fill("Centro");
    await page.getByTestId("wizard-tomador-zip").fill("12940-000");
    await page.getByTestId("wizard-tomador-uf").fill("SP");

    await expect(page.getByText(/12943-480/)).toBeVisible();
  });

  test("UAT-WIZ-02 — preview fiscal (API ou feedback de erro)", async ({ page, request }) => {
    await loginAdmin(page);
    await page.goto("/issues/new");

    const tokenRes = await request.post(`${homologEnv.apiBase}/v1/auth/login`, {
      data: { email: homologEnv.email, password: homologEnv.password },
    });
    const { access_token } = (await tokenRes.json()) as { access_token: string };
    const md = await ensureEmissionMasterData(request, access_token);

    await page.getByTestId("wizard-provider").selectOption(md.providerId);
    await page.getByTestId("wizard-customer").selectOption(md.customerId);
    await page.getByTestId("wizard-service").selectOption(md.serviceId);
    await page.getByRole("button", { name: "Continuar" }).click();

    await page.getByTestId("wizard-ibge").selectOption("3504107");
    await page.getByTestId("wizard-competence").fill("2026-06-01");
    await page.getByTestId("wizard-amount").fill("1500,00");
    await page.getByRole("button", { name: "Continuar" }).click();

    const previewResponse = page.waitForResponse(
      (res) => res.url().includes("/v1/fiscal/preview") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Gerar preview fiscal" }).click();
    const res = await previewResponse;
    expect([200, 422]).toContain(res.status());
    await expect(page.getByTestId("wizard-tomador-step")).toBeVisible();
  });

  test("UAT-WIZ-03 — toggle dark mode na sidebar", async ({ page }) => {
    await loginAdmin(page);
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");
  });
});
