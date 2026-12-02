import { NextResponse } from "next/server";
import { iterateDynamicPrototype } from "@/lib/codegen-generator";
import { validateGeneratedCode } from "@/lib/guardrails";
import type { GeneratedPrototype } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      prototype?: GeneratedPrototype;
      instruction?: string;
      model?: string;
    };

    if (!body.prototype || !body.instruction?.trim()) {
      return NextResponse.json(
        { error: "Prototype dan instruksi revisi wajib diisi." },
        { status: 400 }
      );
    }

    const result = await iterateDynamicPrototype(
      body.prototype,
      body.instruction.trim(),
      body.model
    );

    if (result.status === "token_limit") {
      return NextResponse.json(
        {
          error: result.error,
          tokenLimit: result.tokenLimit,
        },
        { status: 429 }
      );
    }

    const guardrail = validateGeneratedCode(result.prototype.tsxCode);

    return NextResponse.json({ prototype: result.prototype, guardrail });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menerapkan revisi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
