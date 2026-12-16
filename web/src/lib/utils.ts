import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teach tailwind-merge the peopleDesk DS token names from globals.css,
// so e.g. a font-size token and a colour token on the same element are both kept.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      spacing: ["ds-xxs", "ds-xs", "ds-sm", "ds-base", "ds-md", "ds-lg", "ds-xl", "ds-xxl", "ds-control-xs", "ds-control-sm", "ds-control", "ds-control-lg", "ds-screen-xs", "ds-screen-sm", "ds-screen-md", "ds-screen-lg", "ds-screen-xl", "ds-sidebar-sm", "ds-sidebar", "ds-sidebar-lg", "ds-layout-header", "ds-modal-dialog", "ds-modal", "ds-modal-md", "ds-modal-lg", "ds-modal-icon", "ds-notification", "ds-dropdown", "ds-menu-collapsed", "ds-input-number", "ds-steps-desc", "ds-cascader", "ds-list-content"],
      radius: ["ds-xs", "ds-sm", "ds-base", "ds-lg", "ds-xl", "ds-xxl", "ds-full"],
      text: ["ds-xxs", "ds-xs", "ds-sm", "ds-base", "ds-lg", "ds-xl", "ds-h3", "ds-h2", "ds-h1"],
      shadow: ["ds-tertiary", "ds-secondary", "ds-card"],
      "font-weight": ["ds-strong"],
      color: ["ds-bg-container", "ds-bg-layout", "ds-bg-mask", "ds-bg-spotlight", "ds-bg-text-hover", "ds-border", "ds-border-secondary", "ds-error", "ds-error-bg", "ds-error-border", "ds-error-hover", "ds-error-text", "ds-error-text-active", "ds-fill-alter", "ds-fill-quaternary", "ds-fill-secondary", "ds-fill-tertiary", "ds-info", "ds-info-bg", "ds-info-border", "ds-primary", "ds-primary-bg", "ds-primary-bg-hover", "ds-primary-border", "ds-primary-hover", "ds-primary-text", "ds-primary-text-active", "ds-success", "ds-success-bg", "ds-success-border", "ds-success-text-active", "ds-text", "ds-text-light-solid", "ds-tag-default-bg", "ds-text-placeholder", "ds-text-secondary", "ds-text-tertiary", "ds-warning", "ds-warning-bg", "ds-warning-text-active", "ds-red-7", "ds-green-8", "ds-gold-9"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const countFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const nameSuffixes = new Set(["jr", "jr.", "sr", "sr.", "ii", "iii", "iv", "v"]);
const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function formatCount(value: number): string {
  return countFormatter.format(Number.isFinite(value) ? value : 0);
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "";

  const lastWord = words.at(-1) ?? "";
  if (words.length > 1 && nameSuffixes.has(lastWord.toLocaleLowerCase())) words.pop();

  const selectedWords = words.length > 1 ? [words[0], words.at(-1) ?? ""] : [words[0]];

  return selectedWords
    .map((word) => Array.from(graphemeSegmenter.segment(word))[0]?.segment.toLocaleUpperCase() ?? "")
    .join("");
}

export const DAILY_TIME_TARGET_SECONDS = 8 * 3600;

export function formatDurationHours(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes === 0 && seconds > 0) return "<1m";
  const hrs = Math.floor(minutes / 60);
  const mins = String(minutes % 60).padStart(2, "0");
  return `${hrs}h ${mins}m`;
}

export function formatDecimalHours(seconds: number): string {
  return `${(Math.max(0, seconds) / 3600).toFixed(2)}h`;
}

export function formatDateDMY(isoDay: string): string {
  const parts = isoDay.split("-");
  if (parts.length !== 3) return isoDay;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatShortDateDM(isoDay: string): string {
  const parts = isoDay.split("-");
  if (parts.length !== 3) return isoDay;
  return `${parts[2]}/${parts[1]}`;
}

export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function uid(): string {
  return globalThis.crypto?.randomUUID?.() ?? `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

