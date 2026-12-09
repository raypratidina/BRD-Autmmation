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
    .getByRole("region", { name: "Mulai desain", exact: true })
    .boundingBox();
  const emptyBox = await page.getByTestId("preview-workspace").boundingBox();
  expect(Math.abs(inputBox!.y - emptyBox!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(inputBox!.height - emptyBox!.height)).toBeLessThanOrEqual(1);
  await expect(
    page.getByRole("button", { name: "Panel desain", exact: true }),
  ).toHaveCount(0);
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
  await expect(
    page.getByRole("button", { name: "Panel desain", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Buat pratinjau", exact: true })
    .click();
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  await expect(empty).toHaveCount(0);
  expect(generations).toBe(1);
});

test("initial design form stays open without accordion across screen sizes and preserves drafts", async ({
  page,
}) => {
  await mockSettings(page);
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "kebutuhan.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Aplikasi layanan warga"),
  });
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 1024 });
    await expect(
      page.getByRole("button", { name: "Panel desain", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByLabel("Provider AI", { exact: true })).toBeVisible();
    await expect(
      page.getByText("kebutuhan.txt", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
  }
});

test("only desktop preview gets a horizontal accordion while preserving source drafts", async ({
  page,
}) => {
  await mockSettings(page);
  await page.route("**/api/parse-brd", (route) =>
    route.fulfill({
      json: {
        prototype: {
          projectTitle: mobileDocument.project_title,
          generatedBy: "groq",
          summary: mobileDocument.summary,
          screensList: mobileDocument.screens.map((s) => s.title),
          usedComponents: [],
          tsxCode: exportPrototypeTsx(mobileDocument),
          document: mobileDocument,
          project_metadata: mobileDocument.project_metadata,
          documentMetrics: {
            totalChars: 3000,
            totalWords: 500,
            pageCount: 6,
            charsReadByModel: 3000,
            coveragePercent: 100,
            chunksProcessed: 1,
            readMode: "full-context",
            readSource: "text_only",
          },
        },
        guardrail: { passed: true, checkedImports: 2, violations: [] },
      },
    }),
  );
  await page.goto("/");
  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Prompt langsung", { exact: true })
    .click();
  const prompt = page.getByLabel("Prompt kebutuhan aplikasi");
  await prompt.fill("Draft tetap tersedia ketika mode perangkat berubah.");
  await page
    .getByRole("button", { name: "Buat pratinjau", exact: true })
    .click();
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  const accordion = page.getByRole("button", {
    name: "Panel desain",
    exact: true,
  });
  await expect(accordion).toHaveCount(0);
  const mobileInputBox = await page
    .getByTestId("design-input-card")
    .boundingBox();
  await page
    .getByLabel("Ukuran pratinjau", { exact: true })
    .selectOption("desktop");
  const panel = page.getByRole("region", { name: "Panel desain", exact: true });
  const content = page.getByRole("region", {
    name: "Input kebutuhan desain",
    exact: true,
    includeHidden: true,
  });
  await expect(accordion).toHaveAttribute("aria-expanded", "false");
  await expect(content).toBeHidden();
  await accordion.click();
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 1024 });
    await accordion.click();
    await expect(content).toBeHidden();
    await expect(accordion).toBeVisible();
    await accordion.press("Enter");
    await expect(prompt).toBeVisible();
    await expect(prompt).toHaveValue(
      "Draft tetap tersedia ketika mode perangkat berubah.",
    );
    const panelBox = await panel.boundingBox();
    const workspaceBox = await page
      .getByTestId("preview-workspace")
      .boundingBox();
    expect(panelBox!.y + panelBox!.height).toBeLessThanOrEqual(workspaceBox!.y);
    if (width === 1440) {
      const inputCard = panel.getByTestId("design-input-card");
      const documentCard = panel.getByTestId("design-document-card");
      await expect(
        inputCard.getByRole("heading", { name: "Mulai desain", exact: true }),
      ).toBeVisible();
      await expect(
        documentCard.getByRole("heading", {
          name: "Parameter Pembacaan Dokumen",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        documentCard.getByText("100% (Full Document)", { exact: true }),
      ).toBeVisible();
      const inputBox = await inputCard.boundingBox();
      const documentBox = await documentCard.boundingBox();
      expect(documentBox!.x).toBeGreaterThan(inputBox!.x + inputBox!.width);
      expect(Math.abs(documentBox!.y - inputBox!.y)).toBeLessThanOrEqual(1);
      expect(
        Math.abs(inputBox!.width - mobileInputBox!.width),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(inputBox!.height - mobileInputBox!.height),
      ).toBeLessThanOrEqual(1);
      await panel.screenshot({ path: "test-results/design-panel-desktop.png" });
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
  }
  await accordion.click();
  await page
    .getByLabel("Ukuran pratinjau", { exact: true })
    .selectOption("mobile");
  await expect(accordion).toHaveCount(0);
  await expect(prompt).toBeVisible();
  await expect(prompt).toHaveValue(
    "Draft tetap tersedia ketika mode perangkat berubah.",
  );
  await page
    .getByLabel("Ukuran pratinjau", { exact: true })
    .selectOption("desktop");
  await expect(accordion).toHaveAttribute("aria-expanded", "false");
  await accordion.click();
  await expect(prompt).toHaveValue(
    "Draft tetap tersedia ketika mode perangkat berubah.",
  );
  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Unggah dokumen", { exact: true })
    .click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "kebutuhan-pratinjau.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Contoh kebutuhan aplikasi"),
  });
  const desktopUploadBox = await page
    .getByTestId("design-input-card")
    .boundingBox();
  await panel.screenshot({
    path: "test-results/design-panel-upload-desktop.png",
  });
  await page
    .getByLabel("Ukuran pratinjau", { exact: true })
    .selectOption("mobile");
  const mobileUploadBox = await page
    .getByTestId("design-input-card")
    .boundingBox();
  expect(
    Math.abs(desktopUploadBox!.width - mobileUploadBox!.width),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(desktopUploadBox!.height - mobileUploadBox!.height),
  ).toBeLessThanOrEqual(1);
});
