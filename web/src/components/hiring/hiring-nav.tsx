"use client";

import Link from "next/link";
import { useAppState } from "@/lib/queries";
import { cn } from "@/lib/utils";

export type HiringTab = "jobs" | "workflows" | "assessments" | "templates";
export const WORKFLOW_SETTINGS_HREF = "/hiring?tab=workflows";

const TABS: { key: HiringTab; label: string; href: string }[] = [
  { key: "jobs", label: "Job List", href: "/hiring" },
  { key: "workflows", label: "Workflow Settings", href: WORKFLOW_SETTINGS_HREF },
  { key: "assessments", label: "Assessments", href: "/hiring?tab=assessments" },
  { key: "templates", label: "Email Templates", href: "/hiring?tab=templates" },
];

export function HiringNav({ active }: { active: HiringTab }) {
  const { data: state } = useAppState();
  if (state.role !== "admin") return null;
  const tabs = TABS;
  return (
    <nav
      aria-label="Hiring sections"
      className="inline-flex flex-wrap gap-ds-xxs rounded-ds-xl border border-ds-border bg-ds-bg-container p-ds-xxs"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={cn(
            "rounded-ds-lg px-ds-base py-ds-xs text-ds-base font-ds-strong transition-colors",
            active === tab.key
              ? "bg-ds-primary text-ds-text-light-solid"
              : "text-ds-text-secondary hover:bg-ds-primary-bg hover:text-ds-text"
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
