export type DeviceTarget = "mobile" | "desktop";
export type LayoutPattern =
  "vertical_stack" | "grid_dashboard" | "form_stepper";
export interface ProjectMetadata {
  device_target: DeviceTarget;
  viewport_width: 390 | 1440;
  primary_navigation: "bottom_navigation" | "sidebar" | "topbar";
}
export interface MockEntity {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  value: string;
}
export interface PrototypeField {
  name: string;
  label: string;
  type: "text" | "email" | "tel" | "number" | "date" | "password";
  required: boolean;
}
export interface PrototypeSection {
  id: string;
  component: string;
  title: string;
  description: string;
  fields: PrototypeField[];
  items: MockEntity[];
  actions: { label: string; target_screen_id: string }[];
}
export interface PrototypeScreen {
  id: string;
  title: string;
  description: string;
  components: PrototypeSection[];
}
export interface BrdDocument {
  project_title: string;
  summary: string;
  project_metadata: ProjectMetadata;
  layout_pattern: LayoutPattern;
  screens: PrototypeScreen[];
}
export interface BrdVisual {
  source: string;
  dataUrl: string;
  width: number;
  height: number;
}
