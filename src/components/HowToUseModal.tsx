"use client";

import React from "react";
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Cpu,
  FileText,
  KeyRound,
  Layers,
  MessageSquare,
  Palette,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Alert, Badge, Button, Modal, Tabs } from "@/components/ds";
import registry from "@/design-system/component-registry.json";

export type HowToUseTabId = "how-to-use" | "how-it-works";

interface HowToUseModalProps {
  open: boolean;
  activeTab: HowToUseTabId;
  onTabChange: (tab: HowToUseTabId) => void;
  onClose: () => void;
  onOpenApiKey?: () => void;
}

const USAGE_STEPS = [
  {
    step: "01",
    title: "Pilih provider AI",
    icon: KeyRound,
    description:
      'Pilih Groq atau OpenRouter pada field "Provider AI" di halaman awal. Untuk memasang atau mengganti API key, buka "Pengaturan" → "Pengaturan API", lalu klik "Verifikasi & Pasang".',
  },
  {
    step: "02",
    title: "Pilih model AI",
    icon: Cpu,
    description:
      'Field "Model AI" tampil langsung di bawah provider dan hanya menampilkan model aktif dari provider tersebut. Pilihan gratis dan berbayar OpenRouter diberi keterangan. Model aktif dapat dikelola melalui "Pengaturan" → "Pengaturan model".',
  },
  {
    step: "03",
    title: "Pilih sumber: dokumen atau prompt langsung",
    icon: Upload,
    description:
      'Pada "Sumber input", pilih "Unggah dokumen" untuk PDF, DOCX, Markdown, atau TXT, atau pilih "Prompt langsung" dan tulis kebutuhan aplikasi. Hanya sumber yang dipilih yang dikirim ke AI. Gambar dokumen tetap diabaikan.',
  },
  {
    step: "04",
    title: "Buat pratinjau, uji interaksi, dan ambil kode React",
    icon: Code2,
    description:
      'Setelah mengisi sumber input, klik "Buat pratinjau". Hasil prototype langsung interaktif dalam mode Desktop atau Mobile. Pindah ke tab "Kode React" lalu klik "Copy Kode" untuk handover ke tim Frontend.',
  },
  {
    step: "05",
    title: "Revisi Cepat lewat Chat-to-Iterate",
    icon: MessageSquare,
    description:
      'Ingin ubah layout atau tambah fitur? Ketik instruksi di kotak "Revisi Cepat" di bagian bawah preview (contoh: "Tambahkan filter tanggal di tabel", "Ubah navigasi jadi Sidebar", atau "Tambahkan modal konfirmasi approve").',
  },
];

const PIPELINE_STAGES = [
  {
    stage: "1",
    title: "Pembacaan Document Penuh (Document Parser)",
    badge: "Teks saja",
    badgeVariant: "success" as const,
    icon: FileText,
    detail:
      "Docling mengambil teks PDF serta struktur teks dan tabel DOCX. Gambar diabaikan, tanpa rendering halaman atau OCR. Parser teks bawaan digunakan jika runtime Docling belum tersedia. Markdown, TXT, dan prompt langsung tetap dibaca sebagai teks. PDF hasil scan tanpa teks ditolak. PDF maksimal 30 halaman dan file maksimal 20 MB.",
  },
  {
    stage: "2",
    title: "Ekstraksi JSON & pemilihan perangkat",
    badge: "Multi-Model Failover",
    badgeVariant: "info" as const,
    icon: Cpu,
    detail:
      "Provider AI mengubah teks BRD menjadi JSON dengan panduan UI UX Pro Max untuk label, formulir, navigasi, dan feedback. Panduan dipilih dari data lokal dan juga digunakan saat revisi. Kebutuhan tertulis dan token KIN tetap menjadi acuan. JSON divalidasi sebelum memilih canvas mobile 390px atau desktop.",
  },
  {
    stage: "3",
    title: "Arsitektur Foundation KIN + Flowbite-First",
    badge: "Token-Driven",
    badgeVariant: "primary" as const,
    icon: Palette,
    detail:
      "Foundation (warna, spacing, sizing, font, radius, shadow) memakai token KIN yang sudah tersimpan di repositori. Komponen UI diambil dari Flowbite (Flowbite-first) yang seluruh visualnya diikat ke token KIN — dan hanya memakai komponen KIN Fallback (seperti PageHeader) jika tidak tersedia di Flowbite.",
  },
  {
    stage: "4",
    title: "Validasi schema & fallback komponen",
    badge: "Fallback otomatis",
    badgeVariant: "warning" as const,
    icon: ShieldCheck,
    detail:
      "JSON diperiksa menggunakan schema. Nama komponen yang tidak dikenal dipetakan ke kartu atau daftar aman; formulir mempertahankan field. Jika data contoh tidak tersedia, engine membuat 3–5 entitas tiruan berlabel.",
  },
  {
    stage: "5",
    title: "Canvas React & ekspor TSX",
    badge: "Instant Preview",
    badgeVariant: "success" as const,
    icon: Layers,
    detail:
      "Canvas React menampilkan JSON dengan komponen KIN yang tersedia di repositori. Navigasi, pencarian, detail dan formulir dapat diuji. Kode TSX diekspor sebagai pemanggil PrototypeCanvas dengan dokumen terstruktur.",
  },
];

export function HowToUseModal({
  open,
  activeTab,
  onTabChange,
  onClose,
  onOpenApiKey,
}: HowToUseModalProps) {
  const flowbiteCount = registry.components.filter(
    (c) => c.source === "flowbite-mcp",
  ).length;
  const fallbackCount = registry.components.filter(
    (c) => c.source !== "flowbite-mcp",
  ).length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={
        activeTab === "how-to-use" ? "Panduan lengkap" : "Cara kerja sistem"
      }
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <span className="text-kin-caption text-text-secondary">
            Foundation Figma KIN ({registry.foundation.colorVariables} warna,{" "}
            {registry.foundation.spacingSizingVariables} spacing/sizing) •{" "}
            {flowbiteCount} Flowbite + {fallbackCount} KIN Fallback
          </span>
          <div className="flex items-center gap-2">
            {onOpenApiKey && (
              <Button
                variant="tertiary"
                size="sm"
                onClick={() => {
                  onClose();
                  onOpenApiKey();
                }}
              >
                <KeyRound className="w-3.5 h-3.5" />
                Cek API Key
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={onClose}>
              Mengerti, Mulai Gunakan
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-kin-16 max-h-[68vh] overflow-y-auto pr-1">
        <Tabs
          items={[
            {
              id: "how-to-use",
              label: "Cara Pakai (How to Use)",
              count: USAGE_STEPS.length,
            },
            {
              id: "how-it-works",
              label: "Cara Kerja Sistem",
              count: PIPELINE_STAGES.length,
            },
          ]}
          activeId={activeTab}
          onChange={(id) => onTabChange(id as HowToUseTabId)}
        />

        {activeTab === "how-to-use" ? (
          <div className="flex flex-col gap-kin-12">
            <div className="grid grid-cols-1 gap-kin-10">
              {USAGE_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="flex items-start gap-kin-12 p-kin-12 rounded-kin-md bg-surface-secondary border border-border-disable-secondary"
                  >
                    <div className="w-9 h-9 rounded-kin-md bg-brand-primary text-text-default font-bold text-kin-caption flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-kin-8">
                        <Icon className="w-4 h-4 text-text-default shrink-0" />
                        <h4 className="text-kin-subtitle-secondary font-bold text-text-default">
                          {item.title}
                        </h4>
                      </div>
                      <p className="text-kin-caption text-text-secondary mt-kin-4 leading-5">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <Alert
              variant="info"
              title="Tips agar hasil prototype paling akurat"
              description="Cantumkan tujuan bisnis, aktor/role pengguna, daftar halaman/langkah alur (step), nama field form, status data (mis. Draft/Menunggu/Disetujui), serta aturan validasi di dalam Document kamu."
            />
          </div>
        ) : (
          <div className="flex flex-col gap-kin-16">
            {/* Compact visual pipeline strip */}
            <div className="p-kin-12 rounded-kin-md bg-brand-secondary text-text-inverse">
              <p className="text-kin-overline uppercase tracking-wider text-brand-primary font-bold mb-kin-8">
                Alur End-to-End Sistem
              </p>
              <div className="flex flex-wrap items-center gap-kin-8 text-kin-caption font-semibold">
                <span className="px-2.5 py-1 rounded-kin-sm bg-brand-navy-900">
                  Dokumen / prompt
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-brand-primary" />
                <span className="px-2.5 py-1 rounded-kin-sm bg-brand-navy-900">
                  Ekstraksi teks
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-brand-primary" />
                <span className="px-2.5 py-1 rounded-kin-sm bg-brand-navy-900">
                  Ekstraksi JSON
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-brand-primary" />
                <span className="px-2.5 py-1 rounded-kin-sm bg-brand-navy-900">
                  Schema & Fallback
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-brand-primary" />
                <span className="px-2.5 py-1 rounded-kin-sm bg-brand-primary text-text-default">
                  Canvas & TSX
                </span>
              </div>
            </div>

            {/* Design System Layer Architecture */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-kin-10">
              <div className="p-kin-12 rounded-kin-md border border-border-warning bg-surface-warning/50">
                <Badge variant="warning">Layer 1 • Foundation</Badge>
                <h5 className="text-kin-subtitle-secondary font-bold text-text-default mt-kin-8">
                  Token KIN repositori
                </h5>
                <p className="text-kin-caption text-text-secondary mt-kin-4 leading-5">
                  Warna ({registry.foundation.colorVariables} vars), Spacing &
                  Sizing ({registry.foundation.spacingSizingVariables} vars),
                  Font ({registry.foundation.fonts.join(" & ")}),{" "}
                  {registry.foundation.textStyles} Text Styles, Radius &
                  Elevation.
                </p>
              </div>
              <div className="p-kin-12 rounded-kin-md border border-border-info/30 bg-surface-info/60">
                <Badge variant="info">Layer 2 • Komponen Utama</Badge>
                <h5 className="text-kin-subtitle-secondary font-bold text-text-default mt-kin-8">
                  Flowbite-First ({flowbiteCount})
                </h5>
                <p className="text-kin-caption text-text-secondary mt-kin-4 leading-5">
                  Navbar, Sidebar, Breadcrumb, Pagination, Button, Badge, Card,
                  Input, DataTable, Alert, Modal, Tabs — struktur Flowbite
                  dengan styling 100% token KIN.
                </p>
              </div>
              <div className="p-kin-12 rounded-kin-md border border-border-default bg-surface-secondary">
                <Badge variant="primary">Layer 3 • Fallback</Badge>
                <h5 className="text-kin-subtitle-secondary font-bold text-text-default mt-kin-8">
                  KIN Fallback ({fallbackCount})
                </h5>
                <p className="text-kin-caption text-text-secondary mt-kin-4 leading-5">
                  Jika Flowbite tidak menyediakan komponen tertentu (seperti
                  komposit <strong>PageHeader</strong>), sistem mengambil
                  komponen resmi dari KIN.
                </p>
              </div>
            </div>

            {/* Detailed 5 pipeline stages */}
            <div className="flex flex-col gap-kin-10">
              {PIPELINE_STAGES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.stage}
                    className="flex items-start gap-kin-12 p-kin-12 rounded-kin-md border border-border-disable-secondary bg-surface-default"
                  >
                    <div className="w-8 h-8 rounded-kin-md bg-surface-secondary border border-border-default flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4 text-text-default" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-kin-subtitle-secondary font-bold text-text-default">
                          {item.title}
                        </h4>
                        <Badge variant={item.badgeVariant}>{item.badge}</Badge>
                      </div>
                      <p className="text-kin-caption text-text-secondary mt-kin-4 leading-5">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-kin-8 p-kin-12 rounded-kin-md bg-surface-success border border-border-success/30 text-kin-caption text-text-default">
              <CheckCircle2 className="w-4 h-4 text-text-success shrink-0" />
              <span>
                Setiap hasil generate menampilkan bukti{" "}
                <strong>Parameter Pembacaan Dokumen</strong> dan status{" "}
                <strong>Guardrail</strong> di panel kiri sehingga transparan dan
                mudah diverifikasi.
              </span>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
