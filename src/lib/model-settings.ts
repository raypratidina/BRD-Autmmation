import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const LOCAL_SETTINGS_PATH = path.join(process.cwd(), ".model-settings.json");
const TMP_SETTINGS_PATH = path.join(os.tmpdir(), "kin-model-settings.json");

export interface ModelSettings {
  disabledModels: string[];
}

async function readSettingsFrom(filePath: string): Promise<ModelSettings | null> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<ModelSettings>;
    return {
      disabledModels: Array.isArray(parsed.disabledModels)
        ? parsed.disabledModels.filter((x): x is string => typeof x === "string")
        : [],
    };
  } catch {
    return null;
  }
}

export async function getModelSettings(): Promise<ModelSettings> {
  return (
    (await readSettingsFrom(LOCAL_SETTINGS_PATH)) ??
    (await readSettingsFrom(TMP_SETTINGS_PATH)) ?? { disabledModels: [] }
  );
}

export async function saveModelSettings(settings: ModelSettings): Promise<ModelSettings> {
  const clean: ModelSettings = {
    disabledModels: Array.from(new Set(settings.disabledModels)),
  };
  const payload = JSON.stringify(clean, null, 2);
  try {
    await fs.writeFile(LOCAL_SETTINGS_PATH, payload, "utf8");
  } catch {
    // Fallback to /tmp on read-only serverless filesystems (e.g. Vercel Functions)
    try {
      await fs.writeFile(TMP_SETTINGS_PATH, payload, "utf8");
    } catch {
      // Ignore if ephemeral storage is unavailable
    }
  }
  return clean;
}
