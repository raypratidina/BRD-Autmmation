import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeDocument,
  resolveProjectMetadata,
  generateMockData,
  ensureMockData,
  stripSectionNumber,
} from "../src/lib/engine/normalize";
import { validateBrdDocument } from "../src/lib/engine/validate";
import { resolveComponent } from "../src/components/prototype/component-mapping";
import { PrototypeCanvas } from "../src/components/prototype/PrototypeCanvas";
import { exportPrototypeTsx } from "../src/lib/codegen-generator";
import { validateGeneratedCode } from "../src/lib/guardrails";
import { mobileDocument, desktopDocument } from "./fixtures";

test("metadata controls canvas and reconciles contradictory width/navigation", () => {
  assert.deepEqual(
    resolveProjectMetadata({
      device_target: "mobile",
      viewport_width: 1440,
      primary_navigation: "sidebar",
    }),
    {
      device_target: "mobile",
      viewport_width: 390,
      primary_navigation: "bottom_navigation",
    },
  );
  assert.equal(
    resolveProjectMetadata(undefined, "Aplikasi Android").device_target,
    "mobile",
  );
  assert.equal(
    resolveProjectMetadata(undefined, "Portal web admin").device_target,
    "desktop",
  );
  assert.equal(
    resolveProjectMetadata({ device_target: "desktop" }, "Android")
      .device_target,
    "desktop",
  );
  assert.equal(
    resolveProjectMetadata({
      device_target: "mobile",
      primary_navigation: "topbar",
    }).primary_navigation,
    "topbar",
  );
});
test("unknown aliases and desktop tables fall back safely on mobile", () => {
  assert.equal(resolveComponent("WeirdFoo", "mobile"), "MobileCard");
  assert.equal(resolveComponent("WeirdFoo", "desktop"), "ListView");
  assert.equal(resolveComponent("constructor", "mobile"), "MobileCard");
  assert.equal(resolveComponent("__proto__", "mobile"), "MobileCard");
  assert.equal(resolveComponent("ds-data-table", "mobile"), "ListView");
  assert.equal(resolveComponent("ds-data-table", "desktop"), "DataTable");
  assert.equal(resolveComponent("FORM_STEPPER", "mobile"), "Form");
  assert.equal(resolveComponent("FancyInput", "mobile", true), "Form");
});
test("mock engine generates 3–5 localized entities and preserves supplied data", () => {
  for (const count of [0, 2, 4, 99, Number.NaN])
    assert.ok(
      generateMockData("Pesanan", count).length >= 3 &&
        generateMockData("Pesanan", count).length <= 5,
    );
  assert.match(generateMockData("Pesanan")[0].value, /Rp/);
  const supplied = mobileDocument.screens[2].components[0];
  assert.equal(ensureMockData(supplied).length, 1);
  assert.equal(ensureMockData(supplied)[0].title, "Pesanan Ayu");
  assert.equal(
    ensureMockData(mobileDocument.screens[0].components[0]).length,
    4,
  );
});
test("section numbers are removed without losing numeric business content", () => {
  for (const title of [
    "1. Beranda",
    "2.1. Beranda",
    "2.1 Beranda",
    "Bab III: Beranda",
    "IV. Beranda",
  ])
    assert.equal(stripSectionNumber(title), "Beranda");
  assert.equal(stripSectionNumber("OTP 6 digit"), "OTP 6 digit");
  assert.equal(stripSectionNumber("360 Rewards"), "360 Rewards");
});
test("malformed or empty screens normalize into a nonempty validated document", () => {
  for (const value of [
    null,
    {},
    { screens: [] },
    { screens: [null, { id: "same", components: null }, { id: "same" }] },
  ]) {
    const doc = normalizeDocument(value);
    validateBrdDocument(doc);
    assert.ok(
      doc.screens.length > 0 &&
        doc.screens.every((s) => s.components.length > 0),
    );
    assert.equal(
      new Set(doc.screens.map((s) => s.id)).size,
      doc.screens.length,
    );
  }
  assert.throws(() =>
    validateBrdDocument({ project_metadata: { device_target: "tablet" } }),
  );
});
test("real React canvas renders mobile, desktop, empty and unknown components", () => {
  const mobile = renderToStaticMarkup(
    <PrototypeCanvas document={mobileDocument} />,
  );
  assert.match(mobile, /data-testid="mobile-canvas"/);
  assert.doesNotMatch(
    mobile,
    /data-testid="desktop-canvas"|Sidebar|1\.1\. Kabar/,
  );
  assert.match(mobile, /Data contoh untuk pratinjau/);
  assert.match(mobile, /Cerita hari ini|Kabar komunitas 1/);
  assert.match(
    renderToStaticMarkup(<PrototypeCanvas document={desktopDocument} />),
    /data-testid="desktop-canvas"/,
  );
  assert.match(
    renderToStaticMarkup(<PrototypeCanvas document={{ screens: [] }} />),
    /Aktivitas terbaru/,
  );
  assert.match(
    renderToStaticMarkup(
      <PrototypeCanvas document={mobileDocument} viewport="desktop" />,
    ),
    /data-testid="desktop-canvas"/,
  );
  assert.equal(mobileDocument.project_metadata.device_target, "mobile");
});
test("exported TSX compiles and references the same structured renderer", () => {
  const code = exportPrototypeTsx(mobileDocument);
  assert.ok(validateGeneratedCode(code).passed);
  assert.match(code, /PrototypeCanvas document=\{document\}/);
});
