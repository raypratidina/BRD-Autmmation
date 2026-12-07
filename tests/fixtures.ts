import { normalizeDocument } from "../src/lib/engine/normalize";
export const mobileDocument = normalizeDocument({
  project_title: "Ruang Kita",
  summary: "Aplikasi komunitas Android dengan chat dan pesanan.",
  project_metadata: {
    device_target: "mobile",
    viewport_width: 390,
    primary_navigation: "bottom_navigation",
  },
  layout_pattern: "vertical_stack",
  screens: [
    {
      id: "beranda",
      title: "1. Beranda",
      description: "Kabar dan aktivitas untuk Anda",
      components: [
        {
          component: "UnregisteredCommunityFeed",
          title: "1.1. Kabar komunitas",
          items: [],
          fields: [],
          actions: [],
        },
      ],
    },
    {
      id: "pesan",
      title: "2. Pesan",
      description: "Tetap terhubung",
      components: [
        {
          component: "ListView",
          title: "Percakapan",
          items: [],
          fields: [],
          actions: [],
        },
      ],
    },
    {
      id: "pesanan",
      title: "3. Pesanan",
      components: [
        {
          component: "DataTable",
          title: "Pesanan terbaru",
          items: [
            {
              id: "asli",
              title: "Pesanan Ayu",
              subtitle: "Batik Nusantara",
              status: "Selesai",
              value: "Rp150.000",
            },
          ],
          fields: [],
          actions: [],
        },
      ],
    },
    {
      id: "profil",
      title: "4. Profil",
      components: [
        {
          component: "Form",
          title: "Informasi profil",
          items: [],
          fields: [
            {
              name: "nama",
              label: "Nama lengkap",
              type: "text",
              required: true,
            },
            { name: "email", label: "Email", type: "email", required: true },
          ],
          actions: [{ label: "Simpan profil", target_screen_id: "" }],
        },
      ],
    },
  ],
});
export const desktopDocument = normalizeDocument({
  ...mobileDocument,
  project_title: "Ruang Kerja",
  project_metadata: {
    device_target: "desktop",
    viewport_width: 1440,
    primary_navigation: "sidebar",
  },
  layout_pattern: "grid_dashboard",
});
