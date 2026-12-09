import assert from "node:assert/strict";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PDFDocument } from "pdf-lib";

// Exercise the actual compiled route using only files selected for deployment.
// Never copy local credentials or send requests to an AI provider.
const root = process.cwd();
const routePath = ".next/server/app/api/parse-brd/route.js";
const tracePath = `${routePath}.nft.json`;
const trace = JSON.parse(await readFile(tracePath, "utf8"));
const deployment = await mkdtemp(path.join(tmpdir(), "brd-pdf-deployment-"));
try {
  const files = new Set([
    path.resolve(root, routePath),
    ...trace.files.map((file) => path.resolve(path.dirname(tracePath), file)),
  ]);
  for (const source of files) {
    const relative = path.relative(root, source);
    assert(!relative.startsWith("..") && !path.isAbsolute(relative));
    if (
      /^\.env(?:\.|$)/.test(path.basename(source)) ||
      path.basename(source) === ".model-settings.json"
    )
      continue;
    const target = path.join(deployment, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(source, target);
  }
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText("BRD Android deployment text fixture");
  await writeFile(path.join(deployment, "fixture.pdf"), await pdf.save());
  const empty = await PDFDocument.create();
  empty.addPage();
  await writeFile(path.join(deployment, "empty.pdf"), await empty.save());
  await writeFile(
    path.join(deployment, "check.mjs"),
    `
    import assert from 'node:assert/strict';
    import { readFile } from 'node:fs/promises';
    let providerCalls = 0;
    globalThis.fetch = async () => { providerCalls++; throw new Error('Network disabled in deployment check'); };
    const built = await import('./${routePath}');
    const { POST } = (built.routeModule || built.default.routeModule).userland;
    async function upload(name) {
      const form = new FormData();
      form.set('file', new File([await readFile(name)], name, { type: 'application/pdf' }));
      form.set('provider', 'groq');
      const response = await POST(new Request('http://deployment.test/api/parse-brd', { method: 'POST', body: form }));
      return { status: response.status, body: await response.json() };
    }
    const text = await upload('fixture.pdf');
    assert.match(text.body.error || '', /GROQ_API_KEY belum dipasang/, JSON.stringify(text));
    const empty = await upload('empty.pdf');
    assert.equal(empty.status, 400, JSON.stringify(empty));
    assert.match(empty.body.error || '', /tidak memiliki teks/, JSON.stringify(empty));
    assert.equal(providerCalls, 0);
    console.log(JSON.stringify({ passed: true, textPdfRead: true, emptyPdfRejected: true, providerCalls }));
  `,
  );
  const result = spawnSync(process.execPath, ["check.mjs"], {
    cwd: deployment,
    encoding: "utf8",
    timeout: 30000,
    env: {
      PATH: process.env.PATH || "",
      NODE_ENV: "production",
      AI_PROVIDER: "groq",
      BRD_PARSER: "builtin",
      GROQ_API_KEY: "",
      OPENROUTER_API_KEY: "",
      BRD_RATE_LIMIT_PACING: "off",
    },
  });
  assert.equal(
    result.status,
    0,
    result.stderr || result.stdout || String(result.error),
  );
  console.log(result.stdout.trim());
} finally {
  await rm(deployment, { recursive: true, force: true });
}
