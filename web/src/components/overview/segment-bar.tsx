"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Fills shared by every Overview KPI bar, strongest first. */
export type SegmentTone = "strong" | "soft" | "muted";

const TONE_FILL: Record<SegmentTone, string> = {
  strong: "bg-ds-primary",
  soft: "bg-ds-primary-border",
  muted: "bg-ds-fill-secondary",
};

const DOT_FILL: Record<SegmentTone, string> = {
  strong: "bg-ds-primary",
  soft: "bg-ds-primary-border",
  muted: "bg-ds-text-tertiary",
};

export interface Segment {
  key: string;
  value: number;
  tone: SegmentTone;
  /** Bold figure under the segment, e.g. "9" or "15h". */
  figure: string;
  /** Small gray name next to the figure, e.g. "Annual". */
  name: string;
  /** Details shown on hover or focus, without repeating the figure and name. */
  tip?: ReactNode;
}

function SegmentPart({ segment, align }: { segment: Segment; align: "start" | "end" }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const showTip = open && Boolean(segment.tip);

  return (
    <span
      className="flex min-w-ds-xs"
      style={{ flexGrow: segment.value, flexBasis: 0 }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`${segment.figure} ${segment.name}`}
        aria-describedby={showTip ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
        className="flex h-ds-xs w-full rounded-ds-full outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2"
      >
        <span aria-hidden className={cn("size-full rounded-ds-full", TONE_FILL[segment.tone])} />
      </button>
      {showTip ? (
        <span
          role="tooltip"
          id={id}
          className={cn(
            "pointer-events-none absolute bottom-full z-10 mb-ds-xs grid w-max max-w-[min(var(--spacing-ds-screen-xs),calc(100vw-var(--spacing-ds-xl)))] gap-ds-xxs whitespace-normal rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-left text-ds-sm text-ds-text-secondary shadow-ds-secondary",
            align === "start" ? "left-0" : "right-0",
          )}
        >
          {segment.tip}
        </span>
      ) : null}
    </span>
  );
}

/** A thin bar split into parts with every label visible underneath. The same block on every Overview KPI card. */
export function SegmentBar({ segments, label }: { segments: Segment[]; label: string }) {
  const visible = segments.filter((segment) => segment.value > 0);
  return (
    <div role="group" aria-label={label} className="mt-auto grid gap-ds-xs pt-ds-xs">
      <div className="relative flex gap-ds-xxs">
        {visible.length === 0 ? (
          <span className="h-ds-xs flex-1 rounded-ds-full bg-ds-fill-secondary" />
        ) : (
          visible.map((segment, index) => (
            <SegmentPart key={segment.key} segment={segment} align={index === 0 ? "start" : "end"} />
          ))
        )}
      </div>
      {visible.length > 0 ? (
        <ul aria-hidden className="flex flex-wrap items-center justify-between gap-x-ds-base gap-y-ds-xxs">
          {visible.map((segment) => (
            <li key={segment.key} className="flex items-baseline gap-ds-xxs whitespace-nowrap">
              <span className={cn("size-ds-xs shrink-0 self-center rounded-ds-full", DOT_FILL[segment.tone])} />
              <span className="text-ds-base font-ds-strong tabular-nums text-ds-text">{segment.figure}</span>
              <span className="text-ds-sm text-ds-text-secondary">{segment.name}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
