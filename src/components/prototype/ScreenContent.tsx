"use client";
import React, { useId, useState } from "react";
import { ChevronRight, FileText, Search, UserRound } from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  Input,
  Modal,
} from "@/components/ds";
import { ensureMockData } from "@/lib/engine/normalize";
import type {
  BrdDocument,
  DeviceTarget,
  MockEntity,
  PrototypeSection,
} from "@/lib/engine/types";
import { resolveSectionComponent } from "./component-mapping";

interface SectionProps {
  section: PrototypeSection;
  device: DeviceTarget;
  onNavigate: (id: string) => boolean;
}

export function ListView({
  items,
  onSelect,
}: {
  items: MockEntity[];
  onSelect: (item: MockEntity) => void;
}) {
  return (
    <div className="divide-y divide-border-disable-secondary">
      {items.map((item, i) => (
        <button
          type="button"
          key={item.id}
          onClick={() => onSelect(item)}
          className="flex min-h-20 w-full items-center gap-3 py-4 text-left hover:bg-surface-secondary rounded-kin-md"
        >
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-kin-full bg-brand-primary-soft text-text-default font-bold"
          >
            {item.title.slice(0, 1).toUpperCase() || <UserRound size={20} />}
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold truncate">
              {item.title}
            </span>
            <span className="block text-xs text-text-secondary mt-1 line-clamp-2">
              {item.subtitle || "Ketuk untuk melihat detail"}
            </span>
            {item.value && (
              <span className="block text-xs text-text-secondary mt-1">
                {item.value}
              </span>
            )}
          </span>
          <ChevronRight
            size={18}
            className="text-text-secondary shrink-0"
            aria-hidden="true"
          />
        </button>
      ))}
    </div>
  );
}
export function MobileCard({
  items,
  onSelect,
}: {
  items: MockEntity[];
  onSelect: (item: MockEntity) => void;
}) {
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <button
          type="button"
          key={item.id}
          onClick={() => onSelect(item)}
          className="block w-full rounded-kin-lg border border-border-default p-4 text-left hover:bg-surface-secondary min-h-24"
        >
          <span className="flex items-center gap-2 mb-3">
            <span className="inline-flex items-center justify-center h-9 w-9 rounded-kin-full bg-brand-primary-soft">
              <FileText size={18} aria-hidden="true" />
            </span>
            <span className="flex-1 text-sm font-semibold">{item.title}</span>
            {item.status && <Badge variant="info">{item.status}</Badge>}
          </span>
          <span className="block text-sm text-text-secondary">
            {item.subtitle || "Ketuk kartu untuk melihat detail"}
          </span>
          {item.value && (
            <span className="block text-xs text-text-secondary mt-3">
              {item.value}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
function SectionForm({ section, onNavigate }: SectionProps) {
  const prefix = useId();
  const [feedback, setFeedback] = useState("");
  const fields = section.fields.length
    ? section.fields
    : [
        {
          name: "nama",
          label: "Nama lengkap",
          type: "text" as const,
          required: true,
        },
        {
          name: "nomor-hp",
          label: "Nomor HP",
          type: "tel" as const,
          required: true,
        },
      ];
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!onNavigate(section.actions[0]?.target_screen_id || ""))
          setFeedback("Data berhasil disimpan dalam pratinjau.");
      }}
    >
      {fields.map((field, i) => (
        <Input
          key={`${field.name}-${i}`}
          id={`${prefix}-${i}`}
          name={field.name}
          label={field.label}
          type={field.type}
          required={field.required}
          autoComplete={field.type === "password" ? "new-password" : undefined}
          className="!h-12 w-full"
        />
      ))}
      {feedback && (
        <p role="status" className="text-sm text-text-success">
          {feedback}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full min-h-12">
        {section.actions[0]?.label || "Simpan dan lanjutkan"}
      </Button>
      {section.actions.slice(1).map((action, i) => (
        <Button
          type="button"
          key={i}
          variant="tertiary"
          className="min-h-12 w-full"
          onClick={() => {
            if (!onNavigate(action.target_screen_id))
              setFeedback(`${action.label} berhasil dalam pratinjau.`);
          }}
        >
          {action.label}
        </Button>
      ))}
    </form>
  );
}
class SectionBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
function MappedSection({ section, device, onNavigate }: SectionProps) {
  const kind = resolveSectionComponent(section, device);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<MockEntity | null>(null);
  const [feedback, setFeedback] = useState("");
  const items = ensureMockData(section);
  const filtered = items.filter((item) =>
    `${item.title} ${item.subtitle} ${item.status} ${item.value}`
      .toLocaleLowerCase("id-ID")
      .includes(query.toLocaleLowerCase("id-ID")),
  );
  const listLike = kind === "ListView" || kind === "MobileCard";
  return (
    <Card
      title={section.title}
      subtitle={section.description || undefined}
      className="min-w-0"
    >
      {listLike && (
        <>
          <label className="flex items-center gap-2 rounded-kin-md border border-border-default px-3 mb-2">
            <Search
              size={18}
              className="text-text-secondary"
              aria-hidden="true"
            />
            <input
              aria-label={`Cari ${section.title}`}
              placeholder="Cari di sini..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-12 w-full min-w-0 bg-transparent text-sm outline-none"
            />
          </label>
          {section.items.length === 0 && (
            <p className="text-xs text-text-secondary mb-3">
              Data contoh untuk pratinjau
            </p>
          )}
        </>
      )}
      {kind === "Form" ? (
        <SectionForm
          section={section}
          device={device}
          onNavigate={onNavigate}
        />
      ) : kind === "Alert" ? (
        <Alert
          variant="info"
          title={section.title}
          description={section.description || items[0].subtitle}
        />
      ) : kind === "DataTable" ? (
        <>
          <p className="text-xs text-text-secondary mb-3">
            {section.items.length
              ? "Data dari dokumen"
              : "Data contoh untuk pratinjau"}
          </p>
          <DataTable
            columns={[
              { key: "title", label: "Nama" },
              { key: "subtitle", label: "Keterangan" },
              { key: "status", label: "Status", type: "badge" },
              { key: "value", label: "Informasi" },
            ]}
            rows={items.map((item) => ({ ...item }))}
            onRowClick={(row) =>
              setSelected(items.find((item) => item.id === row.id) || null)
            }
          />
        </>
      ) : kind === "MobileCard" ? (
        <MobileCard items={filtered} onSelect={setSelected} />
      ) : (
        <ListView items={filtered} onSelect={setSelected} />
      )}
      {listLike && !filtered.length && (
        <p
          role="status"
          className="py-6 text-center text-sm text-text-secondary"
        >
          Tidak ada hasil. Coba kata lain.
        </p>
      )}
      {kind !== "Form" &&
        section.actions.map((action, i) => (
          <Button
            key={i}
            size="lg"
            className="w-full mt-3 min-h-12"
            onClick={() => {
              if (!onNavigate(action.target_screen_id))
                setFeedback(`${action.label} berhasil dalam pratinjau.`);
            }}
          >
            {action.label}
          </Button>
        ))}
      {feedback && (
        <p role="status" className="mt-3 text-sm text-text-success">
          {feedback}
        </p>
      )}
      <Modal
        open={Boolean(selected)}
        title={selected?.title || "Detail"}
        onClose={() => setSelected(null)}
        footer={
          <Button size="lg" onClick={() => setSelected(null)}>
            Tutup
          </Button>
        }
      >
        <p className="text-sm text-text-secondary">{selected?.subtitle}</p>
        <p className="text-sm mt-3">{selected?.value}</p>
        {selected?.status && (
          <div className="mt-3">
            <Badge variant="info">{selected.status}</Badge>
          </div>
        )}
      </Modal>
    </Card>
  );
}
export function ScreenContent({
  document,
  activeId,
  onNavigate,
}: {
  document: BrdDocument;
  activeId: string;
  onNavigate: (id: string) => boolean;
}) {
  const screen =
    document.screens.find((s) => s.id === activeId) || document.screens[0];
  const device = document.project_metadata.device_target;
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold leading-7">{screen.title}</h2>
        {screen.description && (
          <p className="text-sm text-text-secondary mt-1">
            {screen.description}
          </p>
        )}
      </div>
      {document.layout_pattern === "form_stepper" && (
        <p className="text-xs text-text-secondary" role="status">
          Langkah {document.screens.indexOf(screen) + 1} dari{" "}
          {document.screens.length}
        </p>
      )}
      <div
        className={
          device === "desktop" && document.layout_pattern === "grid_dashboard"
            ? "prototype-section-grid"
            : "space-y-4"
        }
      >
        {screen.components.map((section) => (
          <SectionBoundary
            key={`${screen.id}-${section.id}`}
            fallback={
              <Card title={section.title}>
                <ListView items={ensureMockData(section)} onSelect={() => {}} />
              </Card>
            }
          >
            <MappedSection
              key={`${screen.id}-${section.id}`}
              section={section}
              device={device}
              onNavigate={onNavigate}
            />
          </SectionBoundary>
        ))}
      </div>
      {document.layout_pattern === "form_stepper" &&
        document.screens.indexOf(screen) < document.screens.length - 1 && (
          <Button
            size="lg"
            variant="secondary"
            className="w-full min-h-12"
            onClick={() =>
              onNavigate(
                document.screens[document.screens.indexOf(screen) + 1].id,
              )
            }
          >
            Lanjut ke{" "}
            {document.screens[document.screens.indexOf(screen) + 1].title}
          </Button>
        )}
    </div>
  );
}
