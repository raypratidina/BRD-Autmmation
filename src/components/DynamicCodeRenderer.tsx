"use client";

import React, { useMemo } from "react";
import { transform } from "sucrase";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  DollarSign,
  Download,
  Edit,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  Globe,
  Home,
  Info,
  Key,
  LayoutDashboard,
  Link,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  MoreHorizontal,
  MoreVertical,
  Package,
  Paperclip,
  Phone,
  PieChart,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Star,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import { MobileCard } from "./prototype/ScreenContent";
import { generateMockData } from "@/lib/engine/normalize";
import { PrototypeCanvas } from "./prototype/PrototypeCanvas";
import * as DS from "@/components/ds";

const LUCIDE_ICON_MAP = {
  Activity,
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  DollarSign,
  Download,
  Edit,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  Globe,
  Home,
  Info,
  Key,
  LayoutDashboard,
  Link,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  MoreHorizontal,
  MoreVertical,
  Package,
  Paperclip,
  Phone,
  PieChart,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Star,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
};

const LUCIDE_ICON_PROXY = new Proxy(
  LUCIDE_ICON_MAP as Record<
    string,
    React.ComponentType<{ className?: string; size?: number }>
  >,
  {
    get(target, prop) {
      if (typeof prop === "symbol") return undefined;
      if (prop === "__esModule") return true;
      if (prop in target) return target[prop];
      return target.FileText;
    },
  },
);

const DS_PROXY = new Proxy(DS as Record<string, unknown>, {
  get(target, prop) {
    if (typeof prop === "symbol") return undefined;
    if (prop === "__esModule") return true;
    if (prop in target) return target[prop];
    return function FallbackBox({
      children,
      className = "",
      title,
    }: {
      children?: React.ReactNode;
      className?: string;
      title?: string;
    }) {
      return (
        <DS.Card title={title || "Aktivitas"} className={className}>
          {children || (
            <MobileCard
              items={generateMockData(title || "Aktivitas")}
              onSelect={() => {}}
            />
          )}
        </DS.Card>
      );
    };
  },
});

interface DynamicCodeRendererProps {
  tsxCode: string;
  viewport: "desktop" | "mobile";
}

class PrototypeErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey: string },
  { error: string | null }
> {
  constructor(props: { children: React.ReactNode; resetKey: string }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(err: Error) {
    return { error: err.message };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="p-5">
          <DS.Alert
            variant="danger"
            title="Runtime Error pada Prototype"
            description={this.state.error}
          />
          <DS.Card title="Aktivitas">
            <MobileCard
              items={generateMockData("Aktivitas")}
              onSelect={() => {}}
            />
          </DS.Card>
        </div>
      );
    }
    return this.props.children;
  }
}

const SANDBOX_GLOBALS: Record<string, unknown> = {
  ...LUCIDE_ICON_MAP,
  ...DS,
  useState: React.useState,
  useEffect: React.useEffect,
  useMemo: React.useMemo,
  useCallback: React.useCallback,
};

function buildMissingPrelude(compiled: string): string {
  const lines: string[] = [];
  for (const key of Object.keys(SANDBOX_GLOBALS)) {
    const usedRegex = new RegExp(`\\b${key}\\b`);
    const declaredRegex = new RegExp(
      `\\b(?:const|let|var|function)\\s+${key}\\b`,
    );
    if (usedRegex.test(compiled) && !declaredRegex.test(compiled)) {
      lines.push(`var ${key} = __globals[${JSON.stringify(key)}];`);
    }
  }
  return lines.join("\n");
}

export function DynamicCodeRenderer({
  tsxCode,
  viewport,
}: DynamicCodeRendererProps) {
  const { Component, compileError } = useMemo(() => {
    try {
      const compiled = transform(tsxCode, {
        transforms: ["typescript", "jsx", "imports"],
      }).code;

      const customRequire = (pkg: string) => {
        if (pkg === "react") return React;
        if (pkg === "@/components/prototype/PrototypeCanvas")
          return { PrototypeCanvas };
        if (pkg === "@/components/ds") return DS_PROXY;
        if (pkg === "lucide-react") return LUCIDE_ICON_PROXY;
        throw new Error(
          `Module "${pkg}" tidak diizinkan di sandbox Design System KIN.`,
        );
      };

      const prelude = buildMissingPrelude(compiled);
      const exportsObj: { default?: React.ComponentType } = {};
      const moduleObj = { exports: exportsObj };

      const fn = new Function(
        "require",
        "module",
        "exports",
        "React",
        "__globals",
        `${prelude}\n${compiled}`,
      );
      fn(customRequire, moduleObj, exportsObj, React, SANDBOX_GLOBALS);

      const Resolved = moduleObj.exports.default || exportsObj.default;
      if (!Resolved) {
        return {
          Component: null,
          compileError:
            "Kode yang di-generate tidak memiliki export default component.",
        };
      }

      return { Component: Resolved, compileError: null };
    } catch (err) {
      return {
        Component: null,
        compileError:
          err instanceof Error ? err.message : "Gagal meng-compile JSX.",
      };
    }
  }, [tsxCode]);

  return (
    <div
      className={[
        "mx-auto bg-surface-secondary border border-border-default rounded-kin-lg overflow-hidden shadow-kin-1 transition-all min-h-[420px]",
        viewport === "mobile" ? "max-w-[390px]" : "w-full",
      ].join(" ")}
    >
      {compileError ? (
        <div className="p-5">
          <DS.Alert
            variant="danger"
            title="Gagal Render Prototype"
            description={compileError}
          />
          <DS.Card title="Aktivitas">
            <MobileCard
              items={generateMockData("Aktivitas")}
              onSelect={() => {}}
            />
          </DS.Card>
        </div>
      ) : Component ? (
        <PrototypeErrorBoundary resetKey={tsxCode}>
          <Component />
        </PrototypeErrorBoundary>
      ) : (
        <DS.Card title="Aktivitas">
          <MobileCard
            items={generateMockData("Aktivitas")}
            onSelect={() => {}}
          />
        </DS.Card>
      )}
    </div>
  );
}
