import { NextResponse } from "next/server";
import { parseBrdFile } from "@/lib/brd-parser";
import { generateDynamicPrototype } from "@/lib/codegen-generator";
import { validateGeneratedCode } from "@/lib/guardrails";

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let text = "";
    let fileName = "sample-brd.md";
    let pageCount = 1;
    let model: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      if (!file) {
        return NextResponse.json({ error: "File BRD wajib diupload." }, { status: 400 });
      }
      fileName = file.name;
      const modelVal = formData.get("model");
      model = typeof modelVal === "string" ? modelVal : undefined;
      const buffer = Buffer.from(await file.arrayBuffer());
      const parsed = await parseBrdFile(buffer, fileName);
      text = parsed.text;
      pageCount = parsed.pageCount;
    } else {
      const body = (await req.json()) as { text?: string; fileName?: string; model?: string };
      text = body.text?.trim() || "";
      fileName = body.fileName || "pasted-brd.md";
      const words = text ? text.split(/\s+/).length : 0;
      pageCount = Math.max(1, Math.ceil(words / 400));
      model = body.model;
    }

    if (!text) {
      return NextResponse.json({ error: "Isi dokumen BRD kosong." }, { status: 400 });
    }

    const result = await generateDynamicPrototype(text, fileName, model, pageCount);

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

    return NextResponse.json({
      prototype: result.prototype,
      guardrail,
      extractedPreview: text.slice(0, 600),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memproses BRD.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
