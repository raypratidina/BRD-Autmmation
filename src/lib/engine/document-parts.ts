import type { BrdDocument, PrototypeSection } from "./types";
import { normalizeDocument } from "./normalize";

export function splitSource(text: string, size = 2400): string[] {
  if (!Number.isInteger(size) || size < 128)
    throw new Error("Ukuran bagian tidak valid.");
  const parts: string[] = [];
  for (let offset = 0; offset < text.length;) {
    let end = Math.min(text.length, offset + size);
    if (end < text.length) {
      const boundary = text.lastIndexOf("\n", end - 1);
      if (boundary > offset + size / 2) end = boundary + 1;
      if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    }
    parts.push(text.slice(offset, end));
    offset = end;
  }
  return parts;
}
const identity = (text: string) =>
  text.trim().toLocaleLowerCase().replace(/\s+/g, " ");
const unique = <T>(items: T[]) => [
  ...new Map(items.map((item) => [JSON.stringify(item), item])).values(),
];

export function mergeDocuments(documents: BrdDocument[]) {
  if (!documents.length)
    throw new Error("Belum ada bagian rancangan yang berhasil dibuat.");
  const result = structuredClone(documents[0]);
  result.screens = [];
  const maps = documents.map(() => new Map<string, string>());
  const screenByTitle = new Map<string, number>();
  const usedIds = new Set<string>();
  for (const [pi, doc] of documents.entries())
    for (const screen of doc.screens) {
      const key = identity(screen.title);
      if (!screenByTitle.has(key)) {
        let id = screen.id;
        let suffix = 1;
        while (usedIds.has(id)) id = `${screen.id}-${++suffix}`;
        usedIds.add(id);
        screenByTitle.set(key, result.screens.length);
        result.screens.push({ ...structuredClone(screen), id, components: [] });
      }
      maps[pi].set(screen.id, result.screens[screenByTitle.get(key)!].id);
    }
  const globalTargets = new Map<string, Set<string>>();
  for (const [pi, doc] of documents.entries())
    for (const screen of doc.screens) {
      const ids = globalTargets.get(screen.id) || new Set();
      ids.add(maps[pi].get(screen.id)!);
      globalTargets.set(screen.id, ids);
    }
  for (const [pi, doc] of documents.entries())
    for (const screen of doc.screens) {
      const si = screenByTitle.get(identity(screen.title))!;
      const destination = result.screens[si];
      destination.description = [
        ...new Set(
          [destination.description, screen.description].filter(Boolean),
        ),
      ].join("\n");
      for (const original of screen.components) {
        const section: PrototypeSection = structuredClone(original);
        section.actions = section.actions.map((action) => ({
          ...action,
          target_screen_id:
            maps[pi].get(action.target_screen_id) ||
            (globalTargets.get(action.target_screen_id)?.size === 1
              ? [...globalTargets.get(action.target_screen_id)!][0]
              : ""),
        }));
        let ci = destination.components.findIndex(
          (c) =>
            identity(c.title) === identity(section.title) &&
            identity(c.component) === identity(section.component),
        );
        if (ci < 0) {
          ci = destination.components.length;
          destination.components.push(section);
        } else {
          const existing = destination.components[ci];
          existing.description = [
            ...new Set(
              [existing.description, section.description].filter(Boolean),
            ),
          ].join("\n");
          for (const field of section.fields) {
            const same = existing.fields.find(
              (f) =>
                f.name === field.name &&
                f.type === field.type &&
                f.label === field.label,
            );
            if (same) same.required ||= field.required;
            else {
              const value = { ...field };
              while (existing.fields.some((f) => f.name === value.name))
                value.name += "_tambahan";
              existing.fields.push(value);
            }
          }
          existing.items = unique(
            [...existing.items, ...section.items].map(
              ({ id: _id, ...item }) => item,
            ),
          ).map((item, i) => ({ ...item, id: `item-${i}` }));
          existing.actions = unique([...existing.actions, ...section.actions]);
        }
        maps[pi].set(original.id, `section-${si}-${ci}`);
      }
    }
  return { document: normalizeDocument(result), targetMaps: maps };
}
