import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  getActiveProvider,
  getProviderConfig,
  verifyProviderKey,
} from "@/lib/ai-provider";
import { isAiProvider } from "@/lib/models";
function maskKey(value: string): string | null {
  return value
    ? value.length <= 10
      ? "••••"
      : `${value.slice(0, 4)}...${value.slice(-4)}`
    : null;
}
async function persistEnvVar(name: string, value: string): Promise<boolean> {
  const envPath = path.join(process.cwd(), ".env.local");
  try {
    let content = await fs.readFile(envPath, "utf8").catch(() => "");
    const lineRegex = new RegExp(`^${name}=.*$`, "m");
    content = lineRegex.test(content)
      ? content.replace(lineRegex, () => `${name}=${value}`)
      : `${content.trimEnd()}\n${name}=${value}\n`.trimStart();
    await fs.writeFile(envPath, content, { encoding: "utf8", mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}
function getKeyStatusPayload() {
  const status = (provider: "groq" | "openrouter") => {
    const key = getProviderConfig(provider).apiKey;
    return { configured: Boolean(key), masked: maskKey(key) };
  };
  return {
    activeProvider: getActiveProvider(),
    groq: status("groq"),
    openrouter: status("openrouter"),
  };
}
export async function GET() {
  return NextResponse.json(getKeyStatusPayload());
}
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { provider?: unknown; apiKey?: unknown };
    if (body.provider !== undefined && !isAiProvider(body.provider))
      return NextResponse.json(
        { error: "Provider AI tidak didukung." },
        { status: 400 },
      );
    const provider = isAiProvider(body.provider)
      ? body.provider
      : getActiveProvider();
    const config = getProviderConfig(provider);
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    if (!apiKey || !/^[a-zA-Z0-9._-]+$/.test(apiKey))
      return NextResponse.json(
        { error: `API key ${config.label} kosong atau formatnya tidak valid.` },
        { status: 400 },
      );
    if (!(await verifyProviderKey(provider, apiKey)))
      return NextResponse.json(
        { error: `API key ${config.label} ditolak atau tidak valid.` },
        { status: 401 },
      );
    const persistedKey = await persistEnvVar(config.keyEnv, apiKey);
    const persistedProvider = await persistEnvVar("AI_PROVIDER", provider);
    process.env[config.keyEnv] = apiKey;
    process.env.AI_PROVIDER = provider;
    return NextResponse.json({
      ok: true,
      provider,
      persisted: persistedKey && persistedProvider,
      masked: maskKey(apiKey),
      ...getKeyStatusPayload(),
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "Gagal memverifikasi API key. Periksa koneksi ke provider dan coba lagi.",
      },
      { status: 500 },
    );
  }
}
