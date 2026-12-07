import { NextResponse } from "next/server";
import { getModelSettings } from "@/lib/model-settings";
import { getActiveProvider, resolveProviderModel } from "@/lib/ai-provider";
import { AVAILABLE_MODELS } from "@/lib/models";

export async function GET() {
  const settings = await getModelSettings();

  return NextResponse.json({
    disabledModels: settings.disabledModels,
    models: AVAILABLE_MODELS,
    activeProvider: getActiveProvider(),
    defaultModel: resolveProviderModel(getActiveProvider()),
  });
}
