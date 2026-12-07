import { transform } from "sucrase";
import type { GuardrailReport } from "./types";

const ALLOWED_IMPORTS = new Set([
  "react",
  "@/components/ds",
  "lucide-react",
  "@/components/prototype/PrototypeCanvas",
  "@/lib/engine/types",
]);

// Disallow default Tailwind color palette classes (e.g. bg-blue-600, text-gray-500)
// so prototypes strictly use Figma KIN Foundation & Flowbite-KIN semantic tokens.
const DEFAULT_TAILWIND_PALETTE_REGEX =
  /\b(?:bg|text|border|ring|from|to)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;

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
      violations.push(
        `Import tidak diizinkan (di luar Design System KIN / Flowbite): "${pkg}"`,
      );
    }
  }

  // 2. Check arbitrary hex colors in Tailwind classes
  const arbitraryHexRegex = /(?:bg|text|border|ring)-\[#[0-9a-fA-F]{3,8}\]/g;
  const hexMatches = tsxCode.match(arbitraryHexRegex);
  if (hexMatches && hexMatches.length > 0) {
    violations.push(
      `Ditemukan warna hex hardcoded di luar Foundation Figma KIN: ${Array.from(new Set(hexMatches)).join(", ")}`,
    );
  }

  // 3. Check default Tailwind color palettes outside KIN Foundation tokens
  const paletteMatches = tsxCode.match(DEFAULT_TAILWIND_PALETTE_REGEX);
  if (paletteMatches && paletteMatches.length > 0) {
    violations.push(
      `Ditemukan warna Tailwind default di luar Foundation Figma KIN (${Array.from(new Set(paletteMatches)).slice(0, 8).join(", ")}). Ganti dengan token KIN: bg-brand-primary, bg-brand-secondary, bg-surface-default, bg-surface-secondary, text-text-default, text-text-secondary, border-border-default.`,
    );
  }

  // 4. Verify syntax with Sucrase transpiler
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
