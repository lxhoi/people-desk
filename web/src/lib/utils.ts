import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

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

/** Admin / HR and hiring managers can work on jobs and candidates; workflow settings stay admin-only. */
export function canManageHiring(role: string): boolean {
  return role === "admin" || role === "manager";
}
