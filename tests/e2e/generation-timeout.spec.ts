import { test, expect, type Page } from "@playwright/test";
import { AVAILABLE_MODELS } from "../../src/lib/models";
import { exportPrototypeTsx } from "../../src/lib/codegen-generator";
import { mobileDocument } from "../fixtures";

async function setup(page: Page, mode: string) {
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
        defaultModel: "openai/gpt-oss-120b",
      },
    }),
  );
  await page.clock.install();
  const prototype = {
    projectTitle: "Pratinjau tersimpan",
    generatedBy: "groq",
    modelUsed: "openai/gpt-oss-120b",
    summary: "Hasil sementara.",
    screensList: [],
    usedComponents: [],
    detectedFlowType: "vertical_stack",
    tsxCode: exportPrototypeTsx(mobileDocument),
    document: mobileDocument,
    project_metadata: mobileDocument.project_metadata,
  };
  await page.addInitScript(
    ({ mode, prototype }) => {
      const original = window.fetch.bind(window);
      (window as any).__brdCalls = 0;
      window.fetch = async (input, init) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof Request
              ? input.url
              : input.href;
        if (!url.includes("/api/parse-brd") && !url.includes("/api/iterate"))
          return original(input, init);
        (window as any).__brdCalls++;
        init?.signal?.addEventListener("abort", () => {
          (window as any).__brdAborted = true;
        });
        const guardrail = { passed: true, checkedImports: 2, violations: [] };
        if (mode === "revision" && url.includes("/api/parse-brd"))
          return new Response(JSON.stringify({ prototype, guardrail }), {
            headers: { "content-type": "application/json" },
          });
        if (mode === "headers") return new Promise(() => {});
        const encoder = new TextEncoder();
        return new Response(
          new ReadableStream({
            start(c) {
              const send = (data: unknown) =>
                c.enqueue(encoder.encode(JSON.stringify(data) + "\n"));
              send({
                type: "progress",
                event: {
                  stage: "generate",
                  percent: 60,
                  status: "active",
                  label: "Menunggu respons AI",
                },
              });
              if (mode !== "revision")
                send({ type: "preview", prototype, guardrail });
              (window as any).__brdFailTimeout = () =>
                send({
                  type: "error",
                  statusCode: 504,
                  error: "The operation was aborted due to timeout",
                });
              // Deliberately leave the transport open after a terminal error.
            },
            cancel() {
              (window as any).__brdStreamCancelled = true;
            },
          }),
          { headers: { "content-type": "application/x-ndjson" } },
        );
      };
    },
    { mode, prototype },
  );
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "timeout.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Registrasi Android"),
  });
  await page
    .getByRole("button", { name: "Buat pratinjau", exact: true })
    .click();
}

for (const mode of ["terminal", "idle", "cancel", "headers"])
  test(`${mode}: timeout or cancellation exits loading and preserves available output`, async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await setup(page, mode);
    await expect(
      page.getByRole("button", { name: "Hentikan proses", exact: true }),
    ).toBeVisible();
    if (mode !== "headers")
      await expect(page.getByTestId("mobile-canvas")).toBeVisible();
    if (mode === "terminal")
      await page.evaluate(() => (window as any).__brdFailTimeout());
    else if (mode === "cancel")
      await page
        .getByRole("button", { name: "Hentikan proses", exact: true })
        .click();
    else await page.clock.fastForward(90001);
    await expect(
      page.getByRole("button", { name: "Buat pratinjau", exact: true }),
    ).toBeEnabled();
    await expect(
      page.getByRole("heading", {
        name: "Proses Generate Terhenti",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Hentikan proses", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole("timer")).toHaveCount(0);
    if (mode !== "headers") {
      await expect(page.getByTestId("mobile-canvas")).toBeVisible();
      await expect(
        page.getByText(
          "Proses telah berhenti. Pratinjau terakhir tetap tersedia dan belum dinyatakan lengkap.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("progressbar", {
          name: "Proses dihentikan",
          exact: true,
        }),
      ).toHaveAttribute("aria-valuenow", "60");
      expect(
        await page.evaluate(() => (window as any).__brdStreamCancelled),
      ).toBe(true);
    }
    expect(await page.evaluate(() => (window as any).__brdCalls)).toBe(1);
    expect(await page.evaluate(() => (window as any).__brdAborted)).toBe(true);
    expect(pageErrors).toEqual([]);
    if (mode === "terminal")
      await page.screenshot({
        path: "test-results/timeout-preserved-preview.png",
        fullPage: true,
      });
  });

test("revision timeout retains the original canvas and instruction and unlocks retry", async ({
  page,
}) => {
  await setup(page, "revision");
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  const input = page.getByPlaceholder(
    "Ketik instruksi revisi layout atau fitur untuk prototype ini...",
  );
  await input.fill("Tambahkan pencarian kegiatan");
  const apply = page.getByRole("button", { name: "Terapkan", exact: true });
  await apply.click();
  await expect(
    page.getByRole("button", { name: "Hentikan proses", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => (window as any).__brdFailTimeout());
  await expect(
    page.getByRole("heading", { name: "Revisi Terhenti", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("mobile-canvas")).toBeVisible();
  await expect(apply).toBeEnabled();
  await expect(input).toHaveValue("Tambahkan pencarian kegiatan");
  expect(await page.evaluate(() => (window as any).__brdCalls)).toBe(2);
});
