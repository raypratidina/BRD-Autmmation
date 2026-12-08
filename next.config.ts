import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "mammoth"],
  outputFileTracingIncludes: {
    "/api/parse-brd": [".agents/skills/docling/scripts/convert_text.py"],
  },
};

export default nextConfig;
