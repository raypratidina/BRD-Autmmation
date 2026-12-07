import type { DeviceTarget, PrototypeSection } from "@/lib/engine/types";
export type ComponentKind =
  "MobileCard" | "ListView" | "DataTable" | "Form" | "Alert";
const aliases: Record<string, ComponentKind> = {
  mobilecard: "MobileCard",
  card: "MobileCard",
  dscard: "MobileCard",
  feed: "MobileCard",
  feedcard: "MobileCard",
  videocard: "MobileCard",
  listview: "ListView",
  list: "ListView",
  chatlist: "ListView",
  activitylist: "ListView",
  datatable: "DataTable",
  dsdatatable: "DataTable",
  table: "DataTable",
  form: "Form",
  formstepper: "Form",
  input: "Form",
  dsinput: "Form",
  alert: "Alert",
  dsalert: "Alert",
};
export function resolveComponent(
  name: unknown,
  device: DeviceTarget,
  hasFields = false,
): ComponentKind {
  const key =
    typeof name === "string"
      ? name.toLowerCase().replace(/[^a-z0-9]/g, "")
      : "";
  // Own-property lookup prevents names like `constructor` from escaping the registry.
  const mapped = Object.hasOwn(aliases, key) ? aliases[key] : undefined;
  if (mapped === "DataTable" && device === "mobile") return "ListView";
  return (
    mapped ??
    (hasFields ? "Form" : device === "mobile" ? "MobileCard" : "ListView")
  );
}
export function resolveSectionComponent(
  section: PrototypeSection,
  device: DeviceTarget,
): ComponentKind {
  return resolveComponent(section.component, device, section.fields.length > 0);
}
