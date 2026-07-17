import { test, expect } from "@playwright/test";
import { ensureEmissionMasterData, homologEnv } from "./helpers/homolog-env.js";
import { loginAdmin } from "./helpers/login.js";

test.describe("NFSe wizard — portal admin", () => {
  test("UAT-WIZ-01 — wizard exibe 4 abas e navega ate tomador", async ({ page, request }) => {
    await loginAdmin(page);
    await page.goto("/issues/new");
    await expect(page.getByTestId("nfse-wizard")).toBeVisible();
    await expect(page.getByTestId("wizard-tab-pessoas")).toBeVisible();
    await expect(page.getByTestId("wizard-tab-servico")).toContainText("Serviço");

    const token = await request.post(`${homologEnv.apiBase}/v1/auth/login`, {
      data: { email: homologEnv.email, password: homologEnv.password },
    });
    expect(token.ok()).toBeTruthy();
    const { access_token } = (await token.json()) as { access_token: string };
    const md = await ensureEmissionMasterData(request, access_token);

    await page.getByTestId("wizard-provider").selectOption(md.providerId);
    await page.getByTestId("wizard-customer").selectOption(md.customerId);
    await page.getByTestId("wizard-service").selectOption(md.serviceId);

    await page.getByTestId("wizard-tomador-override").check();
    await page.getByTestId("wizard-tomador-street").fill("Rua Homolog E2E");
    await page.getByTestId("wizard-tomador-number").fill("100");
    await page.getByTestId("wizard-tomador-district").fill("Centro");
    await page.getByTestId("wizard-tomador-zip").fill("12940-000");
    await page.getByTestId("wizard-tomador-uf").fill("SP");

    await expect(page.getByText(/12943-480/)).toBeVisible();

    await page.getByTestId("wizard-advance-pessoas").click();
    await expect(page.getByTestId("wizard-ibge")).toBeVisible();
    await page.getByTestId("wizard-ibge").selectOption("3504107");
    await page.getByTestId("wizard-description").fill("Consultoria E2E homolog");
    await page.getByTestId("wizard-advance-servico").click();

    await expect(page.getByTestId("wizard-amount")).toBeVisible();
    await page.getByTestId("wizard-amount").fill("1500,00");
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
    await page.getByTestId("wizard-advance-pessoas").click();

    await page.getByTestId("wizard-ibge").selectOption("3504107");
    await page.getByTestId("wizard-competence").fill("2026-06-01");
    await page.getByTestId("wizard-description").fill("Consultoria E2E preview");
    await page.getByTestId("wizard-advance-servico").click();

    await page.getByTestId("wizard-amount").fill("1500,00");

    const previewResponse = page.waitForResponse(
      (res) => res.url().includes("/v1/fiscal/preview") && res.request().method() === "POST",
    );
    await page.getByTestId("wizard-generate-preview").click();
    const res = await previewResponse;
    expect([200, 422]).toContain(res.status());
    await expect(page.getByTestId("wizard-tab-emitir")).toHaveAttribute("aria-selected", "true");
  });

  test("UAT-WIZ-04 — aba Valores rejeita desconto maior que valor", async ({ page, request }) => {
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
    await page.getByTestId("wizard-advance-pessoas").click();

    await page.getByTestId("wizard-ibge").selectOption("3504107");
    await page.getByTestId("wizard-description").fill("Consultoria E2E valores");
    await page.getByTestId("wizard-advance-servico").click();

    await page.getByTestId("wizard-amount").fill("100,00");
    await page.getByTestId("wizard-discount-unconditioned").fill("150,00");

    await expect(page.getByTestId("wizard-valores-validation")).toBeVisible();
    await expect(page.getByTestId("wizard-generate-preview")).toBeDisabled();
  });

  test("UAT-WIZ-03 — toggle dark mode na sidebar", async ({ page }) => {
    await loginAdmin(page);
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");
  });
});
