import { expectFlatCards } from "./assert-card-style";
import { test, expect, type Page } from "@playwright/test";
import { mobileDocument, desktopDocument } from "../fixtures";
import { exportPrototypeTsx } from "../../src/lib/codegen-generator";
import type { BrdDocument } from "../../src/lib/engine/types";
import { buildUiUxGuidance } from "../../src/lib/engine/ui-ux-pro-max";
async function generate(page: Page, document: BrdDocument) {
  await page.route("**/api/parse-brd", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          type: "done",
          prototype: {
            projectTitle: document.project_title,
            sourceFileName: "test.md",
            generatedBy: "groq",
            modelUsed: "test-fixture",
            detectedFlowType: document.layout_pattern,
            summary: document.summary,
            screensList: document.screens.map((s) => s.title),
            usedComponents: ["ds-card"],
            tsxCode: exportPrototypeTsx(document),
            document,
            project_metadata: document.project_metadata,
            layout_pattern: document.layout_pattern,
            documentMetrics: {
              totalChars: 120,
              totalWords: 20,
              pageCount: 1,
              charsReadByModel: 120,
              coveragePercent: 100,
              chunksProcessed: 1,
              readMode: "full-context",
              readSource: "text_only",
              parser: "docling",
              parserVersion: "2.156.0",
            },
            designGuidance: buildUiUxGuidance(document.summary).info,
          },
          guardrail: { passed: true, checkedImports: 2, violations: [] },
        }) + "\n",
    }),
  );
  await page.goto("/");
  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Prompt langsung", { exact: true })
    .click();
  await page
    .getByRole("button", { name: "Gunakan contoh", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Buat pratinjau", exact: true })
    .click();
}

test("mobile autoselect, unknown component fallback, search, details, navigation and form work", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await generate(page, mobileDocument);
  const canvas = page.getByTestId("mobile-canvas");
  await expect(canvas).toBeVisible();
  await expectFlatCards(page, 5);
  expect((await canvas.boundingBox())?.width).toBe(390);
  await expect(page.getByTestId("desktop-canvas")).toHaveCount(0);
  await expect(canvas.getByText("Data contoh untuk pratinjau")).toBeVisible();
  const analysis = page.getByTestId("analysis-accordion");
  await expect(analysis).not.toHaveAttribute("open", "");
  await analysis.locator(":scope > summary").click();
  await expect(
    page.getByText("Mode baca: teks saja", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("UI UX Pro Max", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Docling 2.156.0", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Unggah dokumen", { exact: true })
    .click();
  await expect(page.locator('input[type="file"]')).toHaveAttribute(
    "accept",
    ".pdf,.docx,.md,.txt",
  );
  await canvas.getByRole("button", { name: /Kabar komunitas 1/ }).click();
  await expect(
    page.getByRole("dialog", { name: "Kabar komunitas 1" }),
  ).toBeVisible();
  await expectFlatCards(page, 6);
  await page
    .getByRole("dialog", { name: "Kabar komunitas 1" })
    .getByRole("button", { name: "Tutup", exact: true })
    .click();
  await canvas.getByRole("button", { name: "Pesan", exact: true }).click();
  await canvas.getByRole("textbox", { name: "Cari Percakapan" }).fill("Budi");
  await expect(
    canvas.getByRole("button", { name: /Budi Santoso/ }),
  ).toBeVisible();
  await expect(canvas.getByRole("button", { name: /Ayu Putri/ })).toHaveCount(
    0,
  );
  await canvas.getByRole("button", { name: "Pesanan", exact: true }).click();
  await expect(canvas.getByRole("table")).toHaveCount(0);
  await expect(canvas.getByText("Pesanan Ayu", { exact: true })).toBeVisible();
  await canvas.getByRole("button", { name: "Profil", exact: true }).click();
  await canvas.getByLabel("Nama lengkap").fill("Ayu Putri");
  await canvas.getByLabel("Email", { exact: true }).fill("ayu@example.com");
  await canvas.getByRole("button", { name: "Simpan profil" }).click();
  await expect(canvas.getByRole("status")).toHaveText(
    "Data berhasil disimpan dalam pratinjau.",
  );
  await canvas.getByRole("button", { name: "Beranda", exact: true }).click();
  await expect(
    canvas.getByRole("heading", { name: "Beranda", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: /^\d+\./ })).toHaveCount(0);
  await page.screenshot({
    path: "test-results/mobile-editor.png",
    fullPage: true,
  });
  await canvas.screenshot({ path: "test-results/mobile-canvas.png" });
  await page
    .getByLabel("Ukuran pratinjau", { exact: true })
    .selectOption("desktop");
  await expect(page.getByTestId("desktop-canvas")).toBeVisible();
  await page
    .getByLabel("Ukuran pratinjau", { exact: true })
    .selectOption("auto");
  await expect(canvas).toBeVisible();
  await expectFlatCards(page, 5);
  const toolbar = page.getByRole("region", { name: "Kontrol pratinjau" });
  const modes = toolbar.getByRole("group", { name: "Mode tampilan" });
  await expect(
    modes.getByRole("button", { name: "Pratinjau", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await modes.getByRole("button", { name: "Kode React", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(
    modes.getByRole("button", { name: "Kode React", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    toolbar.getByLabel("Ukuran pratinjau", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", {
      name: "Generated React + Tailwind (.tsx)",
      exact: true,
    }),
  ).toBeVisible();
  await modes.getByRole("button", { name: "Pratinjau", exact: true }).click();
  await expect(
    toolbar.getByLabel("Ukuran pratinjau", { exact: true }),
  ).toHaveValue("auto");
  await expect(
    toolbar.getByRole("button", { name: "Perluas area", exact: true }),
  ).toHaveCount(0);
  await toolbar.screenshot({
    path: "test-results/preview-toolbar-desktop.png",
  });
  expect(errors).toEqual([]);
});
test("desktop autoselect renders sidebar and table, manual mobile is reversible", async ({
  page,
}) => {
  await generate(page, desktopDocument);
  const toolbar = page.getByRole("region", { name: "Kontrol pratinjau" });
  await expect(
    page.getByRole("button", { name: "Panel desain", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel("Provider AI", { exact: true })).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Panel desain", exact: true }),
  ).toBeVisible();
  await toolbar
    .getByRole("button", { name: "Tampilkan panel", exact: true })
    .click();
  await expect(page.getByLabel("Provider AI", { exact: true })).toBeVisible();

  const canvas = page.getByTestId("desktop-canvas");
  await expect(canvas).toBeVisible();
  await expect(
    canvas.getByRole("complementary", { name: "Sidebar" }),
  ).toBeVisible();
  await canvas.getByRole("button", { name: "Pesanan", exact: true }).click();
  await expect(canvas.getByRole("table")).toBeVisible();
  await expectFlatCards(page, 5);
  await canvas.screenshot({
    path: "test-results/desktop-canvas.png",
    animations: "disabled",
  });
  await page
    .getByLabel("Ukuran pratinjau", { exact: true })
    .selectOption("mobile");
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  await page
    .getByLabel("Ukuran pratinjau", { exact: true })
    .selectOption("auto");
  await expect(canvas).toBeVisible();
});
test("all screens remain reachable beyond five tabs", async ({ page }) => {
  const document = {
    ...mobileDocument,
    screens: [
      ...mobileDocument.screens,
      ...Array.from({ length: 3 }, (_, i) => ({
        ...mobileDocument.screens[0],
        id: `extra-${i}`,
        title: `Layanan ${i + 1}`,
      })),
    ],
  };
  await generate(page, document);
  const canvas = page.getByTestId("mobile-canvas");
  await canvas.getByRole("button", { name: "Lainnya" }).click();
  await canvas.getByRole("button", { name: "Layanan 3" }).click();
  await expect(
    canvas.getByRole("heading", { name: "Layanan 3", exact: true }),
  ).toBeVisible();
});
test("mobile editor stays within a narrow Android viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await generate(page, mobileDocument);
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflows).toBe(false);
  await page
    .getByRole("region", { name: "Kontrol pratinjau" })
    .screenshot({ path: "test-results/preview-toolbar-mobile.png" });
});

test("topbar metadata and form stepper actions navigate to the next screen", async ({
  page,
}) => {
  const document = {
    ...mobileDocument,
    project_metadata: {
      ...mobileDocument.project_metadata,
      primary_navigation: "topbar" as const,
    },
    layout_pattern: "form_stepper" as const,
    screens: [mobileDocument.screens[3], mobileDocument.screens[0]],
  };
  await generate(page, document);
  const canvas = page.getByTestId("mobile-canvas");
  const nav = await canvas
    .getByRole("navigation", { name: "Navigasi aplikasi" })
    .boundingBox();
  const heading = await canvas
    .getByRole("heading", { name: "Profil", exact: true })
    .boundingBox();
  expect(nav!.y).toBeLessThan(heading!.y);
  await canvas.getByRole("button", { name: "Lanjut ke Beranda" }).click();
  await expect(
    canvas.getByRole("heading", { name: "Beranda", exact: true }),
  ).toBeVisible();
});

test("production server extracts PDF and DOCX text before requesting an API key", async ({
  request,
}) => {
  const { PDFDocument } = await import("pdf-lib");
  const { createDocxFixture } = await import("../docx-fixture");
  const pdf = await PDFDocument.create();
  pdf.addPage([390, 800]).drawText("BRD Aplikasi Android dengan formulir");
  for (const file of [
    {
      name: "wireframe.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await pdf.save()),
    },
    {
      name: "wireframe.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer: await createDocxFixture(),
    },
  ]) {
    const response = await request.post("/api/parse-brd", {
      multipart: { file },
    });
    expect(response.status()).toBe(500);
    expect((await response.json()).error).toContain(
      "GROQ_API_KEY belum dipasang",
    );
  }
});

test("OpenRouter can be selected, its key verified, and generation uses the selected provider", async ({
  page,
}) => {
  let savedProvider = "";
  let generationProvider = "";
  let generationModel = "";
  await page.route("**/api/settings/api-key", (route) => {
    if (route.request().method() === "POST")
      savedProvider = route.request().postDataJSON().provider;
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        provider: "openrouter",
        activeProvider: savedProvider || "groq",
        persisted: true,
        masked: "sk-o...1234",
        groq: { configured: false, masked: null },
        openrouter: {
          configured: Boolean(savedProvider),
          masked: savedProvider ? "sk-o...1234" : null,
        },
      }),
    });
  });
  await page.route("**/api/parse-brd", (route) => {
    generationProvider = route.request().postDataJSON().provider;
    generationModel = route.request().postDataJSON().model;
    return route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          type: "done",
          prototype: {
            projectTitle: mobileDocument.project_title,
            generatedBy: "openrouter",
            modelUsed: generationModel,
            summary: mobileDocument.summary,
            screensList: mobileDocument.screens.map((s) => s.title),
            usedComponents: [],
            tsxCode: exportPrototypeTsx(mobileDocument),
            document: mobileDocument,
            project_metadata: mobileDocument.project_metadata,
          },
          guardrail: { passed: true, checkedImports: 2, violations: [] },
        }) + "\n",
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: /^Pengaturan/ }).click();
  await page
    .getByRole("menuitem", { name: "Pengaturan API", exact: true })
    .click();
  const modal = page.getByRole("dialog", { name: "Pengaturan API Key" });
  await modal
    .getByLabel("Provider AI", { exact: true })
    .selectOption("openrouter");
  await modal
    .getByLabel("Masukkan OpenRouter API Key")
    .fill("sk-or-v1-ui-fixture-1234");
  await modal.getByRole("button", { name: "Verifikasi & Pasang" }).click();
  await expect(modal.getByText(/terverifikasi dan aktif/)).toBeVisible();
  expect(savedProvider).toBe("openrouter");
  await expect(modal.getByLabel("Masukkan OpenRouter API Key")).toHaveValue("");
  await modal.getByRole("button", { name: "Tutup", exact: true }).click();
  await expect(page.getByLabel("Provider AI", { exact: true })).toHaveValue(
    "openrouter",
  );
  await expect(page.getByLabel("Model AI (OpenRouter)")).toHaveValue(
    "openrouter/free",
  );
  await page
    .getByLabel("Model AI (OpenRouter)")
    .selectOption("deepseek/deepseek-v4.1-flash-1017");
  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Prompt langsung", { exact: true })
    .click();
  await page
    .getByLabel("Prompt kebutuhan aplikasi")
    .fill("Buat aplikasi komunitas Android dengan beranda dan pesan.");
  await page
    .getByRole("button", { name: "Buat pratinjau", exact: true })
    .click();
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  expect(generationProvider).toBe("openrouter");
  expect(generationModel).toBe("deepseek/deepseek-v4.1-flash-1017");
});

test("production upload rejects image files and PDFs without readable text", async ({
  request,
}) => {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.addPage([390, 800]);
  for (const file of [
    {
      name: "image.png",
      mimeType: "image/png",
      buffer: Buffer.from("not-decoded"),
    },
    {
      name: "scan.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await pdf.save()),
    },
  ]) {
    const response = await request.post("/api/parse-brd", {
      multipart: { file },
    });
    expect(response.status()).toBe(400);
    expect((await response.json()).error).toMatch(/teks|gambar/i);
  }
});
