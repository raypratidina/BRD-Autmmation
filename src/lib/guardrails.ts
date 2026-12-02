import { transform } from "sucrase";
import type { GuardrailReport } from "./types";

const ALLOWED_IMPORTS = new Set(["react", "@/components/ds", "lucide-react"]);

export function validateGeneratedCode(tsxCode: string): GuardrailReport {
  const violations: string[] = [];
  let checkedImports = 0;

  // 1. Check imports whitelist
  const importRegex = /import\s+(?:[\s\S]*?)\s+from\s+["']([^"']+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = importRegex.exec(tsxCode)) !== null) {
    checkedImports++;
    const pkg = match[1];
    if (!ALLOWED_IMPORTS.has(pkg)) {
      violations.push(`Import tidak diizinkan (di luar Design System KIN): "${pkg}"`);
    }
  }

  // 2. Check arbitrary hex colors in Tailwind classes
  const arbitraryHexRegex = /(?:bg|text|border)-\[#[0-9a-fA-F]{3,8}\]/g;
  const hexMatches = tsxCode.match(arbitraryHexRegex);
  if (hexMatches && hexMatches.length > 0) {
    violations.push(
      `Ditemukan warna hardcoded di luar token Figma KIN: ${Array.from(new Set(hexMatches)).join(", ")}`
    );
  }

  // 3. Verify syntax with Sucrase transpiler
  try {
    transform(tsxCode, {
      transforms: ["typescript", "jsx", "imports"],
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Syntax error";
    violations.push(`JSX/TypeScript syntax error: ${msg}`);
  }

  return {
    passed: violations.length === 0,
    checkedImports,
    violations,
  };
}
