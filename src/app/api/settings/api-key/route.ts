import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

function maskKey(val?: string): string | null {
  const v = val?.trim();
  if (!v) return null;
  if (v.length <= 10) return "••••";
  return `${v.slice(0, 4)}...${v.slice(-4)}`;
}

async function verifyGroqKey(apiKey: string): Promise<boolean> {
  const res = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  return res.ok;
}

async function persistEnvVar(envName: string, value: string): Promise<void> {
  const envPath = path.join(process.cwd(), ".env.local");
  let content = "";
  try {
    content = await fs.readFile(envPath, "utf8");
  } catch {
    content = "";
  }

  const lineRegex = new RegExp(`^${envName}=.*$`, "m");
  if (lineRegex.test(content)) {
    content = content.replace(lineRegex, `${envName}=${value}`);
  } else {
    content = `${content.trimEnd()}\n${envName}=${value}\n`.trimStart();
  }

  await fs.writeFile(envPath, content, "utf8");
}

function getKeyStatusPayload() {
  return {
    groq: {
      configured: Boolean(process.env.GROQ_API_KEY?.trim()),
      masked: maskKey(process.env.GROQ_API_KEY),
    },
  };
}

export async function GET() {
  return NextResponse.json(getKeyStatusPayload());
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { apiKey?: string };

    const apiKey = body.apiKey?.trim();
    if (!apiKey) {
      return NextResponse.json({ error: "API Key Groq tidak boleh kosong." }, { status: 400 });
    }

    const valid = await verifyGroqKey(apiKey);
    if (!valid) {
      return NextResponse.json(
        { error: "API Key GROQ ditolak atau tidak valid." },
        { status: 401 }
      );
    }

    process.env.GROQ_API_KEY = apiKey;
    await persistEnvVar("GROQ_API_KEY", apiKey);

    return NextResponse.json({
      ok: true,
      provider: "groq",
      masked: maskKey(apiKey),
      ...getKeyStatusPayload(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyimpan API Key.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
