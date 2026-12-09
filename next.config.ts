import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "mammoth"],
  outputFileTracingIncludes: {
    "/api/parse-brd": [
      ".agents/skills/docling/scripts/convert_text.py",
      // PDF.js loads these at runtime, so static tracing does not find them.
      "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
      "node_modules/pdfjs-dist/cmaps/**/*",
      "node_modules/pdfjs-dist/standard_fonts/**/*",
      "node_modules/pdfjs-dist/wasm/**/*",
      "node_modules/@napi-rs/canvas*/**/*",
    ],
  },
};

export default nextConfig;
