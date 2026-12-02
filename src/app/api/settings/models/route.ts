import { NextResponse } from "next/server";
import { getModelSettings, saveModelSettings } from "@/lib/model-settings";

export async function GET() {
  const settings = await getModelSettings();
  return NextResponse.json(settings);
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      disabledModels?: string[];
      modelId?: string;
      enabled?: boolean;
    };

    const current = await getModelSettings();

    if (Array.isArray(body.disabledModels)) {
      const saved = await saveModelSettings({ disabledModels: body.disabledModels });
      return NextResponse.json(saved);
    }

    if (body.modelId && typeof body.enabled === "boolean") {
      const set = new Set(current.disabledModels);
      if (body.enabled) {
        set.delete(body.modelId);
      } else {
        set.add(body.modelId);
      }
      const saved = await saveModelSettings({ disabledModels: Array.from(set) });
      return NextResponse.json(saved);
    }

    return NextResponse.json(
      { error: "Kirim disabledModels[] atau { modelId, enabled }." },
      { status: 400 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyimpan pengaturan model.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
