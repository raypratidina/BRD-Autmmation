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
  await expect(source).toBeVisible();
  await expect(
    page.getByText("Panduan desain UI UX Pro Max aktif", { exact: true }),
  ).toBeVisible();
  expect((await provider.boundingBox())!.y).toBeLessThan(
    (await model.boundingBox())!.y,
  );
  expect((await model.boundingBox())!.y).toBeLessThan(
    (await source.boundingBox())!.y,
  );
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

  await page.getByRole("button", { name: "Hapus file", exact: true }).click();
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
