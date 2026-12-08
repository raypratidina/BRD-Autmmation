import test from "node:test";
import assert from "node:assert/strict";
import {
  ASPECTS,
  auditDocument,
  verifyCoverage,
  DocumentCoverageError,
} from "../src/lib/engine/document-coverage";
import { generateDynamicPrototype } from "../src/lib/codegen-generator";
import { mobileDocument } from "./fixtures";

const source = "Aplikasi Android wajib memiliki formulir pendaftaran.";
const requirement = {
  id: "r1",
  aspect: "fields",
  requirement: "Formulir pendaftaran",
  source_quote: "formulir pendaftaran",
  status: "covered",
  target_ids: [mobileDocument.screens[0].id],
};
const response = (rows: unknown[]) => ({
  assessed_aspects: ASPECTS,
  requirements: rows,
});

test("coverage rejects invented source evidence and never accepts unknown target IDs", async () => {
  assert.throws(
    () =>
      verifyCoverage(
        response([{ ...requirement, source_quote: "Tidak ada dalam dokumen" }]),
        source,
        mobileDocument,
        1,
      ),
    DocumentCoverageError,
  );
  const result = await auditDocument(source, mobileDocument, async () =>
    response([{ ...requirement, target_ids: ["ghost"] }]),
  );
  assert.equal(result.status, "blocked");
  assert.throws(
    () =>
      verifyCoverage(
        { assessed_aspects: ["fields"], requirements: [requirement] },
        source,
        mobileDocument,
        1,
      ),
    DocumentCoverageError,
  );
});

test("all original text chunks including the tail are audited without summarization", async () => {
  const original = "Kebutuhan Android. ".repeat(1500) + "KEBUTUHAN_TERAKHIR";
  let tail = false;
  const report = await auditDocument(
    original,
    mobileDocument,
    async (chunk) => {
      tail ||= chunk.includes("KEBUTUHAN_TERAKHIR");
      return response([{ ...requirement, source_quote: chunk.slice(-24) }]);
    },
  );
  assert.ok(tail);
  assert.ok(report.chunksChecked > 1);
  assert.equal(report.sourceChars, original.length);
  assert.equal(report.status, "passed");
});

test("re-audit cannot delete or rewrite a requirement from the frozen inventory", async () => {
  const previous = await auditDocument(source, mobileDocument, async () =>
    response([{ ...requirement, status: "missing", target_ids: [] }]),
  );
  await assert.rejects(
    auditDocument(
      source,
      mobileDocument,
      async () => response([requirement]),
      previous,
    ),
    DocumentCoverageError,
  );
});

for (const repairFails of [false, true])
  test(`upload ${repairFails ? "preserves the initial preview after one failed repair request without retry or fallback" : "maps a valid repair without a second audit or completeness gate"}`, async () => {
    const oldFetch = global.fetch;
    const oldKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = "test";
    let calls = 0;
    let audits = 0;
    global.fetch = async (_url, options) => {
      calls++;
      const body = JSON.parse(String(options?.body));
      if (calls === 3 && repairFails)
        return new Response(
          JSON.stringify({
            error: {
              message: "Rate limit reached on requests per minute (RPM)",
            },
          }),
          { status: 429, headers: { "retry-after": "1" } },
        );
      let result: unknown =
        calls === 3
          ? { ...mobileDocument, project_title: "Rancangan diperbaiki" }
          : mobileDocument;
      if (body.response_format?.json_schema?.name === "brd_document_coverage") {
        audits++;
        assert.equal(audits, 1, "there must be no audit after repair");
        result = response([
          { ...requirement, status: "missing", target_ids: [] },
        ]);
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(result) } }],
        }),
      );
    };
    try {
      const result = await generateDynamicPrototype(
        source,
        "brd.pdf",
        undefined,
        1,
        undefined,
        [],
        "groq",
        "docling",
        "2.156.0",
        true,
      );
      if (repairFails) {
        assert.equal(result.status, "ok");
        if (result.status === "ok") {
          assert.equal(
            result.prototype.documentValidation?.status,
            "repair_failed",
          );
          assert.equal(
            result.prototype.projectTitle,
            mobileDocument.project_title,
          );
          assert.equal(result.prototype.tokenLimit?.events[0].stage, "repair");
        }
      } else {
        assert.equal(result.status, "ok");
        if (result.status === "ok") {
          assert.equal(
            result.prototype.projectTitle,
            mobileDocument.project_title,
          );
          assert.equal(
            result.prototype.documentValidation?.status,
            "repaired_unverified",
          );
          assert.equal(result.prototype.documentValidation?.repairAttempts, 1);
          assert.equal(
            result.prototype.documentValidation?.postRepairAudit,
            "skipped",
          );
          assert.equal(
            result.prototype.documentValidation?.requirements[0].status,
            "missing",
          );
          assert.equal(
            result.prototype.tokenUsage?.stages.find(
              (s) => s.stage === "validate",
            )?.requests,
            1,
          );
          assert.equal(
            result.prototype.tokenUsage?.stages.find(
              (s) => s.stage === "repair",
            )?.requests,
            1,
          );
          assert.ok(result.prototype.document!.screens.length);
        }
      }
      assert.equal(calls, 3);
      assert.equal(audits, 1);
    } finally {
      global.fetch = oldFetch;
      if (oldKey === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = oldKey;
    }
  });
