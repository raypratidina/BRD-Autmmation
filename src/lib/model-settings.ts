import fs from "node:fs/promises";
import path from "node:path";

const SETTINGS_PATH = path.join(process.cwd(), ".model-settings.json");

export interface ModelSettings {
  disabledModels: string[];
}

export async function getModelSettings(): Promise<ModelSettings> {
  try {
    const raw = await fs.readFile(SETTINGS_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<ModelSettings>;
    return {
      disabledModels: Array.isArray(parsed.disabledModels)
        ? parsed.disabledModels.filter((x): x is string => typeof x === "string")
        : [],
    };
  } catch {
    return { disabledModels: [] };
  }
}

export async function saveModelSettings(settings: ModelSettings): Promise<ModelSettings> {
  const clean: ModelSettings = {
    disabledModels: Array.from(new Set(settings.disabledModels)),
  };
  await fs.writeFile(SETTINGS_PATH, JSON.stringify(clean, null, 2), "utf8");
  return clean;
}
