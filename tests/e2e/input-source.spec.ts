import { expectFlatCards } from "./assert-card-style";
import { test, expect, type Page } from "@playwright/test";
import { AVAILABLE_MODELS } from "../../src/lib/models";
import { exportPrototypeTsx } from "../../src/lib/codegen-generator";
import { mobileDocument } from "../fixtures";

async function configureProviders(page: Page, disabledModels: string[] = []) {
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
        disabledModels,
        activeProvider: "groq",
        defaultModel: "openai/gpt-oss-120b",
      },
    }),
  );
}

test("homepage shows provider, model, then an explicit source choice without opening settings", async ({
  page,
}) => {
  await configureProviders(page);
  await page.goto("/");
  const provider = page.getByLabel("Provider AI", { exact: true });
  const model = page.getByLabel("Model AI (Groq)");
  const source = page.getByRole("group", { name: "Sumber input", exact: true });
  await expect(provider).toBeVisible();
  await expect(model).toBeVisible();
  await expect(provider).toHaveValue("groq");
  await expect(model).toHaveValue("openai/gpt-oss-120b");
  await expect(model.locator("option:checked")).toHaveText(
    "Groq • GPT-OSS 120B (gratis)",
  );
  await expect(source).toBeVisible();
  await expect(
    page.getByText("Panduan desain UI UX Pro Max aktif", { exact: true }),
  ).toBeVisible();
  expect(
    await provider.evaluate((el) =>
      Boolean(
        el.compareDocumentPosition(
          document.getElementById("ai-model-select")!,
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ),
  ).toBe(true);
  expect(
    await model.evaluate((el) =>
      Boolean(
        el.compareDocumentPosition(document.querySelector("fieldset")!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ),
  ).toBe(true);
  await expect(
    page.getByRole("radio", { name: "Unggah dokumen", exact: true }),
  ).toBeChecked();
  const generate = page.getByRole("button", {
    name: "Buat pratinjau",
    exact: true,
  });
  await expect(generate).toBeDisabled();
  await expect(page.getByLabel("Prompt kebutuhan aplikasi")).toHaveCount(0);

  await provider.selectOption("openrouter");
  const openrouterModel = page.getByLabel("Model AI (OpenRouter)");
  await expect(openrouterModel).toHaveValue("openrouter/free");
  await expect(openrouterModel.locator("option")).toHaveCount(3);
  await expect(
    openrouterModel.locator('option[value="openai/gpt-oss-120b"]'),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Pengaturan/ })).toBeVisible();
  await page.screenshot({
    path: "test-results/homepage-inputs.png",
    fullPage: true,
  });

  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Prompt langsung", { exact: true })
    .click();
  const prompt = page.getByLabel("Prompt kebutuhan aplikasi");
  await expect(prompt).toHaveValue("");
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await prompt.fill("   ");
  await expect(generate).toBeDisabled();
  await page
    .getByRole("button", { name: "Gunakan contoh", exact: true })
    .click();
  await expect(prompt).toHaveValue(/Flow Registrasi/);
  await expect(generate).toBeEnabled();

  await page.setViewportSize({ width: 412, height: 915 });
  await openrouterModel.selectOption("deepseek/deepseek-v4.1-flash-1017");
  await expect(generate).toBeEnabled();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
  await page.screenshot({
    path: "test-results/homepage-prompt-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
});

test("generation uses only the selected source and preserves drafts when switching", async ({
  page,
}) => {
  await configureProviders(page);
  const sent: {
    contentType: string;
    provider: string;
    model: string;
    text?: string;
    fileName?: string;
    fileText?: string;
  }[] = [];
  await page.route("**/api/parse-brd", async (route) => {
    const request = route.request();
    const contentType = request.headers()["content-type"];
    if (contentType.includes("multipart/form-data")) {
      const form = await new Request(request.url(), {
        method: "POST",
        headers: { "content-type": contentType },
        body: new Uint8Array(request.postDataBuffer()!).buffer,
      }).formData();
      const file = form.get("file") as File;
      sent.push({
        contentType,
        provider: String(form.get("provider")),
        model: String(form.get("model")),
        fileName: file.name,
        fileText: await file.text(),
      });
      expect(form.has("text")).toBe(false);
    } else {
      sent.push({ contentType, ...request.postDataJSON() });
      expect(request.postDataJSON()).not.toHaveProperty("file");
    }
    await route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          type: "done",
          prototype: {
            projectTitle: mobileDocument.project_title,
            generatedBy: "openrouter",
            modelUsed: sent.at(-1)!.model,
            summary: mobileDocument.summary,
            screensList: mobileDocument.screens.map((screen) => screen.title),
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
  await page
    .getByLabel("Provider AI", { exact: true })
    .selectOption("openrouter");
  await page
    .getByLabel("Model AI (OpenRouter)")
    .selectOption("nvidia/nemotron-3.5-super-vl:free");
  const file = {
    name: "kebutuhan.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("BRD DOKUMEN: aplikasi inventori Android"),
  };
  await page.locator('input[type="file"]').setInputFiles(file);
  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Prompt langsung", { exact: true })
    .click();
  await page
    .getByLabel("Prompt kebutuhan aplikasi")
    .fill("PROMPT MANUAL: aplikasi komunitas Android dengan chat.");
  await page
    .getByRole("button", { name: "Buat pratinjau", exact: true })
    .click();
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  expect(sent[0]).toMatchObject({
    provider: "openrouter",
    model: "nvidia/nemotron-3.5-super-vl:free",
    text: "PROMPT MANUAL: aplikasi komunitas Android dengan chat.",
    fileName: "prompt-manual.md",
  });
  expect(sent[0].contentType).toContain("application/json");
  expect(sent[0]).not.toHaveProperty("fileText");

  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Unggah dokumen", { exact: true })
    .click();
  await expect(page.getByText("kebutuhan.txt", { exact: true })).toBeVisible();
  const generate = page.getByRole("button", {
    name: "Buat pratinjau",
    exact: true,
  });
  await generate.click();
  await expect(generate).toBeEnabled();
  expect(sent).toHaveLength(2);
  expect(sent[1]).toMatchObject({
    provider: "openrouter",
    model: "nvidia/nemotron-3.5-super-vl:free",
    fileName: "kebutuhan.txt",
    fileText: "BRD DOKUMEN: aplikasi inventori Android",
  });
  expect(sent[1].contentType).toContain("multipart/form-data");
  expect(sent[1]).not.toHaveProperty("text");

  const uploadCard = page.getByTestId("upload-card");
  const uploadTrigger = uploadCard.locator("label");
  const chooserPromise = page.waitForEvent("filechooser");
  await uploadTrigger.click();
  await (await chooserPromise).setFiles(file);
  await expect(uploadTrigger).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator('input[type="file"]')).toBeFocused();
  await expect(uploadTrigger).toHaveCSS("outline-width", "2px");
  await expect(uploadTrigger).toHaveCSS("outline-color", "rgb(0, 57, 212)");
  const removeFile = uploadCard.getByRole("button", {
    name: "Hapus file",
    exact: true,
  });
  await expect(removeFile).toHaveCSS("height", "32px");
  await expect(removeFile).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(removeFile).toHaveCSS("color", "rgb(225, 28, 35)");
  await expect(removeFile).toHaveCSS("border-top-color", "rgb(225, 28, 35)");
  await expect(removeFile).toHaveCSS("border-top-width", "1px");
  const formatBox = await uploadCard
    .getByText("PDF, DOCX, Markdown, atau TXT · Maks. 20 MB", { exact: true })
    .boundingBox();
  const removeBox = await removeFile.boundingBox();
  expect(removeBox!.y).toBeGreaterThanOrEqual(formatBox!.y + formatBox!.height);
  await uploadCard.screenshot({
    path: "test-results/upload-remove-button.png",
  });
  let fileChoosers = 0;
  page.on("filechooser", () => {
    fileChoosers++;
  });
  await removeFile.click();
  await expect(removeFile).toHaveCount(0);
  expect(fileChoosers).toBe(0);
  await expect(generate).toBeDisabled();
  await page.locator('input[type="file"]').setInputFiles(file);
  await expect(generate).toBeEnabled();
  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Prompt langsung", { exact: true })
    .click();
  await expect(page.getByLabel("Prompt kebutuhan aplikasi")).toHaveValue(
    "PROMPT MANUAL: aplikasi komunitas Android dengan chat.",
  );
});

test("a provider without enabled models cannot submit even with a filled prompt", async ({
  page,
}) => {
  await configureProviders(
    page,
    AVAILABLE_MODELS.filter((model) => model.provider === "groq").map(
      (model) => model.id,
    ),
  );
  await page.goto("/");
  await expect(page.getByLabel("Model AI (Groq)")).toBeDisabled();
  await page
    .getByRole("group", { name: "Sumber input", exact: true })
    .getByText("Prompt langsung", { exact: true })
    .click();
  await page
    .getByLabel("Prompt kebutuhan aplikasi")
    .fill("Buat aplikasi Android untuk komunitas.");
  const generate = page.getByRole("button", {
    name: "Buat pratinjau",
    exact: true,
  });
  await expect(generate).toBeDisabled();
  await page
    .getByLabel("Provider AI", { exact: true })
    .selectOption("openrouter");
  await expect(page.getByLabel("Model AI (OpenRouter)")).toHaveValue(
    "openrouter/free",
  );
  await expect(generate).toBeEnabled();
});

test("upload preview continues after one repair and labels the initial audit as unverified", async ({
  page,
}) => {
  await configureProviders(page);
  let attempts = 0;
  await page.route("**/api/parse-brd", async (route) => {
    const repaired = ++attempts > 1;
    const provisional = attempts > 2;
    const report = {
      status: provisional
        ? "audit_incomplete"
        : repaired
          ? "repaired_unverified"
          : "passed",
      ...(provisional
        ? {
            notes: [
              "Sebagian pemeriksaan belum selesai. Hasil ini perlu ditinjau.",
            ],
          }
        : {}),
      source: "extracted_text",
      chunksChecked: 1,
      sourceChars: 55,
      repairAttempts: repaired ? 1 : 0,
      ...(repaired ? { postRepairAudit: "skipped" } : {}),
      requirements: [
        {
          id: "chunk-1-req-1",
          aspect: "fields",
          requirement: "Formulir registrasi",
          source_quote: "Pengguna mengisi nama lengkap",
          status: repaired ? "missing" : "covered",
          target_ids: repaired ? [] : [mobileDocument.screens[0].id],
        },
      ],
    };
    await route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          type: "done",
          prototype: {
            projectTitle: mobileDocument.project_title,
            generatedBy: "groq",
            modelUsed: "openai/gpt-oss-120b",
            summary: mobileDocument.summary,
            screensList: [],
            usedComponents: [],
            tsxCode: exportPrototypeTsx(mobileDocument),
            document: mobileDocument,
            project_metadata: mobileDocument.project_metadata,
            documentValidation: report,
          },
          guardrail: { passed: true, checkedImports: 2, violations: [] },
        }) + "\n",
    });
  });
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "brd.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Pengguna mengisi nama lengkap"),
  });
  const generate = page.getByRole("button", {
    name: "Buat pratinjau",
    exact: true,
  });
  await generate.click();
  await expect(page.getByTestId("analysis-accordion")).not.toHaveAttribute(
    "open",
    "",
  );
  await page
    .getByTestId("analysis-accordion")
    .locator(":scope > summary")
    .click();
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  await page
    .getByText("Validasi kebutuhan: Lolos pemeriksaan", { exact: true })
    .click();
  await expect(
    page.getByText("Pengguna mengisi nama lengkap", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(`Layar/komponen: ${mobileDocument.screens[0].id}`, {
      exact: true,
    }),
  ).toBeVisible();
  await generate.click();
  await expect(page.getByTestId("analysis-accordion")).not.toHaveAttribute(
    "open",
    "",
  );
  await page
    .getByTestId("analysis-accordion")
    .locator(":scope > summary")
    .click();
  await expect(
    page.getByText(
      "Validasi kebutuhan: Diperbaiki sekali — belum diaudit ulang",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/Formulir registrasi · Audit awal: Perlu dilengkapi/),
  ).toBeVisible();
  await expect(
    page.getByText(/Catatan dan ID bukti di bawah berasal dari rancangan awal/),
  ).toBeVisible();
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  await expect(
    page.getByText("Validasi kebutuhan: Lolos pemeriksaan", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText(/Pratinjau ditahan/)).toHaveCount(0);
  await expect(
    page.getByText("Bukti pada rancangan awal: Belum ditemukan", {
      exact: true,
    }),
  ).toBeVisible();
  await generate.click();
  await expect(page.getByTestId("analysis-accordion")).not.toHaveAttribute(
    "open",
    "",
  );
  await page
    .getByTestId("analysis-accordion")
    .locator(":scope > summary")
    .click();
  await expect(
    page.getByText(
      "Validasi kebutuhan: Audit belum selesai — pratinjau sementara",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Sebagian pemeriksaan belum selesai. Hasil ini perlu ditinjau.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  await page.screenshot({
    path: "test-results/document-validation.png",
    fullPage: true,
  });
});

test("rate limits identify the failed validation stage without claiming all models were exhausted", async ({
  page,
}) => {
  await configureProviders(page);
  await page.route("**/api/parse-brd", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          type: "error",
          statusCode: 429,
          error:
            "Batas token per menit Groq tercapai (429). Batas: 8.000. Coba lagi setelah 55 detik.",
          tokenLimit: {
            hit: true,
            retryAfterSeconds: 55,
            tokenUsage: {
              requests: 1,
              inputTokens: 3198,
              outputTokens: 1536,
              totalTokens: 4734,
              reasoningTokens: 1000,
              cacheHits: 0,
              unreportedRequests: 0,
              stages: [
                {
                  stage: "generate",
                  requests: 1,
                  inputTokens: 3198,
                  outputTokens: 1536,
                  reasoningTokens: 1000,
                  cacheHits: 0,
                  unreportedRequests: 0,
                },
              ],
            },
            events: [
              {
                provider: "groq",
                modelId: "openai/gpt-oss-120b",
                stage: "validate",
                statusCode: 429,
                reason: "Batas token per menit Groq tercapai (429).",
              },
            ],
          },
        }) + "\n",
    }),
  );
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "synthetic.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Aplikasi Android"),
  });
  await page
    .getByRole("button", { name: "Buat pratinjau", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Batas Penggunaan AI — Pratinjau Belum Dibuat",
    }),
  ).toBeVisible();
  await expect(page.getByText(/Tahap: Validasi kebutuhan/)).toBeVisible();
  await page
    .getByText("Token dilaporkan: 4.734 · 1 permintaan", { exact: true })
    .click();
  await expect(page.getByText(/Input 3.198 · Output 1.536/)).toBeVisible();
  await expect(page.getByText(/Coba lagi setelah 55 detik/)).toBeVisible();
  await expect(page.getByText(/Sistem sudah mencoba semua model/)).toHaveCount(
    0,
  );
  await expect(page.getByTestId("mobile-canvas")).toHaveCount(0);
  await page.screenshot({
    path: "test-results/rate-limit-stage.png",
    fullPage: true,
  });
});

test("a streamed partial preview is visible while generation is still running", async ({
  page,
}) => {
  await configureProviders(page);
  await page.clock.install();
  const prototype = {
    projectTitle: "Ruang Kita — pratinjau sementara",
    generatedBy: "groq",
    modelUsed: "openai/gpt-oss-120b",
    summary: "Bagian lain masih diproses.",
    screensList: [],
    usedComponents: [],
    detectedFlowType: "vertical_stack",
    tsxCode: exportPrototypeTsx(mobileDocument),
    document: mobileDocument,
    project_metadata: mobileDocument.project_metadata,
    documentValidation: {
      status: "audit_incomplete",
      source: "extracted_text",
      sourceChars: 3000,
      chunksChecked: 0,
      repairAttempts: 0,
      requirements: [],
      notes: ["Generasi masih berjalan. Ini belum merupakan hasil akhir."],
    },
  };
  await page.addInitScript(
    ({ prototype }) => {
      const original = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof Request
              ? input.url
              : input.href;
        if (!url.includes("/api/parse-brd")) return original(input, init);
        const encoder = new TextEncoder();
        return new Response(
          new ReadableStream({
            start(controller) {
              const guardrail = {
                passed: true,
                checkedImports: 2,
                violations: [],
              };
              const progress = (completed: number, waiting: boolean) =>
                controller.enqueue(
                  encoder.encode(
                    JSON.stringify({
                      type: "progress",
                      event: {
                        stage: "generate",
                        status: "active",
                        percent: completed === 1 ? 50 : 60,
                        label: waiting
                          ? "Menunggu anggaran token per menit"
                          : "Menunggu respons AI",
                        work: { phase: "generation", completed, total: 3 },
                        wait: waiting
                          ? { reason: "token_budget", until: Date.now() + 5000 }
                          : undefined,
                      },
                    }) + "\n",
                  ),
                );
              progress(1, true);
              (window as any).__resumeBrdPreview = () => progress(2, false);
              controller.enqueue(
                encoder.encode(
                  JSON.stringify({ type: "preview", prototype, guardrail }) +
                    "\n",
                ),
              );
              (window as any).__finishBrdPreview = () => {
                controller.enqueue(
                  encoder.encode(
                    JSON.stringify({
                      type: "done",
                      prototype: {
                        ...prototype,
                        projectTitle: "Ruang Kita selesai",
                        documentValidation: undefined,
                      },
                      guardrail,
                    }) + "\n",
                  ),
                );
                controller.close();
              };
            },
          }),
          { headers: { "content-type": "application/x-ndjson" } },
        );
      };
    },
    { prototype },
  );
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "stream.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Kebutuhan Android"),
  });
  const generate = page.getByRole("button", {
    name: "Buat pratinjau",
    exact: true,
  });
  const workspace = page.getByTestId("preview-workspace");
  const workspaceStyle = () =>
    workspace.evaluate((element) => {
      const style = getComputedStyle(element);
      return [
        style.backgroundColor,
        style.borderTopColor,
        style.borderTopWidth,
        style.borderRadius,
        style.boxShadow,
      ];
    });
  const initialWorkspaceStyle = await workspaceStyle();
  await workspace.evaluate((element) =>
    element.setAttribute("data-original-workspace", "true"),
  );
  await generate.click();
  await expect(
    page.getByRole("heading", {
      name: "Ruang Kita — pratinjau sementara",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  await expect(workspace).toHaveAttribute("data-original-workspace", "true");
  expect(await workspaceStyle()).toEqual(initialWorkspaceStyle);
  await expect(workspace.getByTestId("mobile-canvas")).toBeVisible();
  await expect(workspace.getByTestId("analysis-accordion")).toBeVisible();
  await expect(workspace.getByRole("progressbar")).toBeVisible();

  const analysis = page.getByTestId("analysis-accordion");
  const analysisToggle = analysis.locator(":scope > summary");
  await expect(analysis).not.toHaveAttribute("open", "");
  await expect(
    analysis.getByText("Mode Engine", { exact: true }),
  ).not.toBeVisible();
  const progressBox = await page
    .getByRole("heading", {
      name: "Proses: 1 dari 3 bagian selesai",
      exact: true,
    })
    .locator("xpath=../../..")
    .boundingBox();
  const analysisBox = await analysis.boundingBox();
  const canvasBox = await page.getByTestId("mobile-canvas").boundingBox();
  expect(analysisBox!.y).toBeGreaterThanOrEqual(
    progressBox!.y + progressBox!.height,
  );
  expect(analysisBox!.y).toBeLessThan(canvasBox!.y);
  await expect(
    page
      .getByRole("region", { name: "Mulai desain", exact: true })
      .getByText("Hasil analisis", { exact: true }),
  ).toHaveCount(0);
  await analysisToggle.focus();
  await analysisToggle.press("Enter");
  await expect(analysis).toHaveAttribute("open", "");
  await expectFlatCards(page, 8);
  await expect(
    analysis.getByText("Mode Engine", { exact: true }),
  ).toBeVisible();

  await expect(
    page.getByText("Proses: 1 dari 3 bagian selesai", {
      exact: true,
    }),
  ).toBeVisible();
  const bar = page.getByRole("progressbar", {
    name: "Menunggu anggaran token per menit",
    exact: true,
  });
  await expect(bar).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByRole("timer")).toHaveText("Jeda kuota: 5 detik");
  const freeLimitNotice = page.getByText(
    "Versi gratis memiliki batas penggunaan. Proses akan dilanjutkan otomatis setelah jeda.",
    { exact: true },
  );
  await expect(freeLimitNotice).toBeVisible();
  const stopButton = page.getByRole("button", {
    name: "Hentikan proses",
    exact: true,
  });
  await expect(stopButton).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(stopButton).toHaveCSS("background-color", "rgb(225, 28, 35)");
  await expect(stopButton).toHaveCSS("height", "24px");
  const elapsedBox = await page.getByText(/^\d{2}:\d{2}$/).boundingBox();
  const stopBox = await stopButton.boundingBox();
  expect(elapsedBox!.x + elapsedBox!.width).toBeLessThanOrEqual(stopBox!.x);

  await expect(
    page.getByText(
      "Pratinjau sementara dapat ditinjau. Hasil akhir menunggu seluruh proses selesai.",
      { exact: true },
    ),
  ).toHaveCount(0);
  await expect(
    page.getByText(/Jeda ini berlaku untuk satu permintaan/),
  ).toHaveCount(0);
  await expect(page.getByText(/Log Aktivitas Sistem/)).toHaveCount(0);
  await page.clock.fastForward(2000);
  await expect(page.getByRole("timer")).toContainText("3 detik");
  await page.clock.fastForward(60000);
  await expect(page.getByRole("timer")).toHaveText("Melanjutkan proses…");
  await expect(freeLimitNotice).toHaveCount(0);
  await expect(bar).toHaveAttribute("aria-valuenow", "50");
  await analysisToggle.press("Space");
  await expect(analysis).not.toHaveAttribute("open", "");
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(analysisToggle).toBeVisible();
  await analysisToggle.click();
  await expect(
    analysis.getByText("Mode Engine", { exact: true }),
  ).toBeVisible();

  await expect(page.getByRole("timer")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.evaluate(() => (window as any).__resumeBrdPreview());
  await expect(page.getByRole("timer")).toHaveCount(0);
  await expect(
    page.getByText("Proses: 2 dari 3 bagian selesai", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("progressbar", { name: "Menunggu respons AI", exact: true }),
  ).toHaveAttribute("aria-valuenow", "60");
  await expect(
    page.getByText(
      "Generasi masih berjalan. Ini belum merupakan hasil akhir.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Membuat pratinjau/ }),
  ).toBeDisabled();
  await page.screenshot({
    path: "test-results/partial-stream.png",
    fullPage: true,
  });
  await page.evaluate(() => (window as any).__finishBrdPreview());
  await expect(
    page.getByRole("heading", { name: "Ruang Kita selesai", exact: true }),
  ).toBeVisible();
  await expect(generate).toBeEnabled();
  await expect(workspace).toHaveAttribute("data-original-workspace", "true");
  expect(await workspaceStyle()).toEqual(initialWorkspaceStyle);
  await expect(analysis).toHaveAttribute("open", "");
  await expect(page.getByRole("heading", { name: /Revisi Cepat/ })).toHaveCount(
    0,
  );
  await expect(
    page.getByPlaceholder(
      "Ketik instruksi revisi layout atau fitur untuk prototype ini...",
    ),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Terapkan", exact: true }),
  ).toHaveCount(0);
  const removedEndpoint = await page.request.post("/api/iterate", {
    data: { prototype, instruction: "Ubah judul" },
  });
  expect(removedEndpoint.status()).toBe(404);
});
