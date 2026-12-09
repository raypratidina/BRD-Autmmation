import { expectFlatCards } from "./assert-card-style";
import { test, expect, type Page } from "@playwright/test";
import { AVAILABLE_MODELS } from "../../src/lib/models";
import { mobileDocument } from "../fixtures";
import { exportPrototypeTsx } from "../../src/lib/codegen-generator";

async function mockSettings(page: Page) {
  await page.route("**/api/settings/api-key", (route) =>
    route.fulfill({
      json: {
        activeProvider: "groq",
        groq: { configured: false, masked: null },
        openrouter: { configured: false, masked: null },
      },
    }),
  );
  await page.route("**/api/models", (route) =>
    route.fulfill({
      json: {
        models: AVAILABLE_MODELS,
        disabledModels: [],
        activeProvider: "groq",
        defaultModel: AVAILABLE_MODELS[0].id,
      },
    }),
  );
}

test("one settings button opens all five destinations and replaces the old onboarding panel", async ({
  page,
}) => {
  await mockSettings(page);
  await page.goto("/");
  const settings = page.getByRole("button", {
    name: "Pengaturan",
    exact: true,
  });
  await expect(page.locator("header").getByRole("button")).toHaveCount(1);
  await expect(page.getByTestId("preview-empty-state")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Belum ada pratinjau", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Dari kebutuhan menjadi pratinjau aplikasi", {
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expectFlatCards(page, 5);
  const inputBox = await page
    .getByRole("region", { name: "Panel desain", exact: true })
    .boundingBox();
  const emptyBox = await page.getByTestId("preview-workspace").boundingBox();
  expect(inputBox!.y + inputBox!.height).toBeLessThanOrEqual(emptyBox!.y);
  expect(Math.abs(inputBox!.width - emptyBox!.width)).toBeLessThanOrEqual(1);
  await page.screenshot({
    path: "test-results/empty-state-desktop.png",
    fullPage: true,
    animations: "disabled",
  });

  const destinations = [
    ["Cara kerja sistem", "Cara kerja sistem", "Alur End-to-End Sistem"],
    ["Panduan lengkap", "Panduan lengkap", "Pilih provider AI"],
    ["Pengaturan model", "Pengaturan model AI", "Groq Models"],
    ["Pengaturan API", "Pengaturan API Key", "Buat API key Groq"],
    ["Daftar design system", "Daftar design system", "14 komponen"],
  ];
  for (const [itemName, title, content] of destinations) {
    await settings.click();
    const menu = page.getByRole("menu", { name: "Pengaturan aplikasi" });
    await expect(menu.getByRole("menuitem")).toHaveCount(5);
    await expectFlatCards(page, 6);
    if (itemName === "Cara kerja sistem")
      await page.screenshot({
        path: "test-results/settings-menu-desktop.png",
        fullPage: true,
        animations: "disabled",
      });
    await menu.getByRole("menuitem", { name: itemName, exact: true }).click();
    await expect(menu).toHaveCount(0);
    const dialog = page.getByRole("dialog", { name: title, exact: true });
    await expect(dialog).toBeVisible();
    await expectFlatCards(page, 6);
    await expect(dialog.getByText(content, { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(settings).toBeFocused();
  }
});

test("settings supports keyboard navigation, focus restoration, and small screens", async ({
  page,
}) => {
  await mockSettings(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const settings = page.getByRole("button", {
    name: "Pengaturan",
    exact: true,
  });
  await settings.focus();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("menuitem", { name: "Cara kerja sistem", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("End");
  await expect(
    page.getByRole("menuitem", { name: "Daftar design system", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", {
    name: "Pengaturan API Key",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  const close = dialog.getByRole("button", {
    name: "Tutup modal",
    exact: true,
  });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    dialog.getByRole("button", { name: "Verifikasi & Pasang", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  const key = dialog.getByLabel("Masukkan Groq API Key");
  await key.fill("test-local-not-saved");
  await expect(key).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();

  for (const viewport of [
    { width: 375, height: 812 },
    { width: 812, height: 375 },
  ]) {
    await page.setViewportSize(viewport);
    await settings.click();
    const menu = page.getByRole("menu", { name: "Pengaturan aplikasi" });
    await expect(menu).toBeVisible();
    const box = (await menu.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    if (viewport.width === 375)
      await page.screenshot({
        path: "test-results/settings-menu-mobile.png",
        fullPage: true,
        animations: "disabled",
      });
    await page
      .getByRole("heading", { name: "KIN Design Automator", exact: true })
      .click();
    await expect(menu).toHaveCount(0);
  }
});

test("empty state example opens and focuses manual input without triggering AI, then disappears after generation", async ({
  page,
}) => {
  await mockSettings(page);
  await page.setViewportSize({ width: 375, height: 812 });
  let generations = 0;
  await page.route("**/api/parse-brd", (route) => {
    generations++;
    return route.fulfill({
      json: {
        prototype: {
          projectTitle: mobileDocument.project_title,
          generatedBy: "groq",
          summary: mobileDocument.summary,
          screensList: mobileDocument.screens.map((screen) => screen.title),
          usedComponents: [],
          tsxCode: exportPrototypeTsx(mobileDocument),
          document: mobileDocument,
          project_metadata: mobileDocument.project_metadata,
        },
        guardrail: { passed: true, checkedImports: 2, violations: [] },
      },
    });
  });
  await page.goto("/");
  const empty = page.getByTestId("preview-empty-state");
  await empty
    .getByRole("button", { name: "Gunakan contoh prompt", exact: true })
    .click();
  const prompt = page.getByLabel("Prompt kebutuhan aplikasi");
  await expect(prompt).toHaveValue(/Flow Registrasi/);
  await expect(prompt).toBeFocused();
  await expect(
    page.getByRole("radio", { name: "Prompt langsung", exact: true }),
  ).toBeChecked();
  expect(generations).toBe(0);
  const accordion = page.getByRole("button", {
    name: "Panel desain",
    exact: true,
  });
  await accordion.click();
  await expect(accordion).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByRole("region", { name: "Input kebutuhan desain", exact: true }),
  ).toBeHidden();
  await empty
    .getByRole("button", { name: "Gunakan contoh prompt", exact: true })
    .click();
  await expect(prompt).toBeFocused();
  await expect(accordion).toHaveAttribute("aria-expanded", "true");
  await expect(prompt).toHaveValue(/Flow Registrasi/);
  expect(generations).toBe(0);
  await page
    .getByRole("button", { name: "Buat pratinjau", exact: true })
    .click();
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  await expect(empty).toHaveCount(0);
  expect(generations).toBe(1);
});

test("mobile input accordion supports keyboard control and preserves file and prompt drafts", async ({
  page,
}) => {
  await mockSettings(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const accordion = page.getByRole("button", {
    name: "Panel desain",
    exact: true,
  });
  const content = page.getByRole("region", {
    name: "Input kebutuhan desain",
    exact: true,
    includeHidden: true,
  });
  await expect(accordion).toHaveAttribute("aria-expanded", "true");
  await expect(content).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: "kebutuhan-warga.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Aplikasi layanan warga"),
  });
  await accordion.click();
  await expect(accordion).toHaveAttribute("aria-expanded", "false");
  await expect(content).toBeHidden();
  await page.screenshot({
    path: "test-results/input-accordion-mobile-closed.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.keyboard.press("Enter");
  await expect(content).toBeVisible();
  await expect(
    page.getByText("kebutuhan-warga.txt", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Prompt langsung", { exact: true })
    .click();
  const prompt = page.getByLabel("Prompt kebutuhan aplikasi");
  await prompt.fill("Aplikasi layanan warga dengan pelaporan dan notifikasi.");
  await accordion.focus();
  await page.keyboard.press("Space");
  await expect(content).toBeHidden();
  await page.keyboard.press("Space");
  await expect(content).toBeVisible();
  await expect(prompt).toHaveValue(
    "Aplikasi layanan warga dengan pelaporan dan notifikasi.",
  );
  await expect(accordion).toBeFocused();
  await page.screenshot({
    path: "test-results/input-accordion-mobile-open.png",
    fullPage: true,
    animations: "disabled",
  });
});

test("design accordion stays accessible across screen sizes and uses horizontal desktop fields", async ({
  page,
}) => {
  await mockSettings(page);
  await page.goto("/");
  const panel = page.getByRole("region", { name: "Panel desain", exact: true });
  const accordion = panel.getByRole("button", {
    name: "Panel desain",
    exact: true,
  });
  const content = page.getByRole("region", {
    name: "Input kebutuhan desain",
    exact: true,
    includeHidden: true,
  });
  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Prompt langsung", { exact: true })
    .click();
  const prompt = page.getByLabel("Prompt kebutuhan aplikasi");
  await prompt.fill("Draft tetap tersedia setelah ukuran layar berubah.");
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1024 });
    await accordion.click();
    await expect(accordion).toHaveAttribute("aria-expanded", "false");
    await expect(content).toBeHidden();
    await expect(accordion).toBeVisible();
    await accordion.press("Enter");
    await expect(content).toBeVisible();
    await expect(prompt).toHaveValue(
      "Draft tetap tersedia setelah ukuran layar berubah.",
    );
    const panelBox = await panel.boundingBox();
    const workspaceBox = await page
      .getByTestId("preview-workspace")
      .boundingBox();
    expect(panelBox!.y + panelBox!.height).toBeLessThanOrEqual(workspaceBox!.y);
    if (width >= 1024) {
      const providerBox = await page
        .getByLabel("Provider AI", { exact: true })
        .boundingBox();
      const promptBox = await prompt.boundingBox();
      expect(promptBox!.x).toBeGreaterThan(providerBox!.x + providerBox!.width);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    if (width === 1440)
      await panel.screenshot({ path: "test-results/design-panel-desktop.png" });
    if (width === 768)
      await panel.screenshot({ path: "test-results/input-panel-tablet.png" });
  }
});
