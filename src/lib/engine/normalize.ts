import type {
  BrdDocument,
  DeviceTarget,
  MockEntity,
  ProjectMetadata,
  PrototypeSection,
} from "./types";

type Obj = Record<string, unknown>;
const object = (value: unknown): Obj =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Obj)
    : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const str = (value: unknown, fallback = ""): string =>
  typeof value === "string" && value.trim() ? value.trim() : fallback;

export function stripSectionNumber(value: string): string {
  return value
    .replace(
      /^\s*(?:(?:bab|bagian|section)\s+(?:\d+(?:\.\d+)*|[ivxlcdm]+)\s*[.:)\-–]?\s*|\d+(?:\.\d+)*[.)\-:]\s+|\d+(?:\.\d+)+\s+|[ivxlcdm]+[.)]\s+)/i,
      "",
    )
    .trim();
}
export function inferDeviceTarget(text: string): DeviceTarget {
  const mobile =
    /\b(mobile|android|ios|iphone|ponsel|smartphone|handphone|aplikasi seluler)\b/i.test(
      text,
    );
  const desktop =
    /\b(desktop|back[- ]?office|web admin|admin panel|dashboard admin)\b/i.test(
      text,
    );
  if (mobile) return "mobile";
  return desktop ? "desktop" : "mobile";
}
export function resolveProjectMetadata(
  value: unknown,
  context = "",
): ProjectMetadata {
  const meta = object(value);
  const device =
    meta.device_target === "mobile" || meta.device_target === "desktop"
      ? meta.device_target
      : inferDeviceTarget(context);
  return {
    device_target: device,
    viewport_width: device === "mobile" ? 390 : 1440,
    primary_navigation:
      meta.primary_navigation === "topbar"
        ? "topbar"
        : device === "mobile"
          ? "bottom_navigation"
          : "sidebar",
  };
}
export function generateMockData(title: string, count = 4): MockEntity[] {
  const names = [
    "Ayu Putri",
    "Budi Santoso",
    "Citra Dewi",
    "Dimas Pratama",
    "Eka Sari",
  ];
  const messages = /\b(chat|pesan|percakapan)\b/i.test(title);
  const orders = /pesanan|transaksi|pembayaran/i.test(title);
  const videos = /video|konten|feed|beranda/i.test(title);
  return Array.from(
    { length: Math.max(3, Math.min(5, Math.floor(count) || 4)) },
    (_, i) => ({
      id: `contoh-${i + 1}`,
      title: messages
        ? names[i]
        : orders
          ? `Pesanan ${names[i]}`
          : videos
            ? [
                "Cerita hari ini",
                "Temukan inspirasi",
                "Kabar komunitas",
                "Pilihan untuk Anda",
                "Tips praktis",
              ][i]
            : `${title || "Aktivitas"} ${i + 1}`,
      subtitle: messages
        ? [
            "Halo, bisa dibantu?",
            "Terima kasih, sudah diterima.",
            "Sampai bertemu besok!",
            "Informasinya sudah saya kirim.",
            "Baik, saya tunggu.",
          ][i]
        : `Contoh aktivitas ${names[i]} · Jakarta`,
      status: ["Baru", "Diproses", "Selesai", "Aktif", "Baru"][i],
      value: orders
        ? new Intl.NumberFormat("id-ID", {
            style: "currency",
            currency: "IDR",
            maximumFractionDigits: 0,
          }).format(75000 + i * 25000)
        : `${i + 1} jam lalu`,
    }),
  );
}
export function ensureMockData(section: PrototypeSection): MockEntity[] {
  return section.items.length ? section.items : generateMockData(section.title);
}
export function normalizeDocument(raw: unknown, context = ""): BrdDocument {
  const root = object(raw);
  const metadata = resolveProjectMetadata(root.project_metadata, context);
  const cleanTitle = (v: unknown, fallback: string) =>
    stripSectionNumber(str(v, fallback)) || fallback;
  const screens = list(root.screens).map((rawScreen, si) => {
    const screen = object(rawScreen);
    const screenTitle = cleanTitle(
      screen.title,
      si === 0 ? "Beranda" : "Aktivitas",
    );
    const components = list(screen.components).map(
      (rawSection, ci): PrototypeSection => {
        const section = object(rawSection);
        return {
          id: `section-${si}-${ci}`,
          component: str(section.component, "ListView"),
          title: cleanTitle(section.title, screenTitle),
          description: str(section.description),
          fields: list(section.fields).map((rawField, fi) => {
            const field = object(rawField);
            const type = str(field.type);
            return {
              name: str(field.name, `field-${fi}`),
              label: str(field.label, "Informasi"),
              type: ([
                "text",
                "email",
                "tel",
                "number",
                "date",
                "password",
              ].includes(type)
                ? type
                : "text") as PrototypeSection["fields"][number]["type"],
              required: field.required === true,
            };
          }),
          items: list(section.items)
            .filter((v) => Object.keys(object(v)).length > 0)
            .map((rawItem, ii) => {
              const item = object(rawItem);
              return {
                id: `item-${ii}`,
                title: str(
                  item.title,
                  str(item.name, `${screenTitle} ${ii + 1}`),
                ),
                subtitle: str(item.subtitle),
                status: str(item.status),
                value:
                  typeof item.value === "number"
                    ? String(item.value)
                    : str(item.value),
              };
            }),
          actions: list(section.actions).map((rawAction) => {
            const action = object(rawAction);
            return {
              label: str(action.label, "Lanjutkan"),
              target_screen_id: str(action.target_screen_id),
            };
          }),
        };
      },
    );
    return {
      id: str(screen.id, `screen-${si}`),
      title: screenTitle,
      description: str(screen.description),
      components: components.length
        ? components
        : [
            {
              id: `section-${si}`,
              component: "ListView",
              title: screenTitle,
              description: "",
              fields: [],
              items: [],
              actions: [],
            },
          ],
    };
  });
  // Ensure IDs remain unique, while retaining valid action references supplied by the extractor.
  const used = new Set<string>();
  for (const screen of screens) {
    const base = screen.id;
    let suffix = 1;
    while (used.has(screen.id)) screen.id = `${base}-${suffix++}`;
    used.add(screen.id);
  }
  return {
    project_title: cleanTitle(root.project_title, "Aplikasi Anda"),
    summary: str(root.summary),
    project_metadata: metadata,
    layout_pattern:
      root.layout_pattern === "form_stepper"
        ? "form_stepper"
        : root.layout_pattern === "grid_dashboard" &&
            metadata.device_target === "desktop"
          ? "grid_dashboard"
          : "vertical_stack",
    screens: screens.length
      ? screens
      : [
          {
            id: "beranda",
            title: "Beranda",
            description: "Aktivitas terbaru Anda",
            components: [
              {
                id: "activity",
                component: "ListView",
                title: "Aktivitas terbaru",
                description: "",
                fields: [],
                items: [],
                actions: [],
              },
            ],
          },
        ],
  };
}
