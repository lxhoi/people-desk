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

type TipAlign = "start" | "center" | "end";

function SegmentTooltip({ id, align, children }: { id: string; align: TipAlign; children: ReactNode }) {
  return (
    <span
      role="tooltip"
      id={id}
      className={cn(
        "pointer-events-none absolute bottom-full z-20 mb-ds-xs grid w-max max-w-[min(var(--spacing-ds-screen-xs),calc(100vw-var(--spacing-ds-xl)))] gap-ds-xxs whitespace-normal rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-left text-ds-sm text-ds-text-secondary shadow-ds-secondary",
        align === "start" ? "left-0" : align === "end" ? "right-0" : "left-1/2 -translate-x-1/2",
      )}
    >
      {children}
    </span>
  );
}

function segmentAlign(index: number, count: number): TipAlign {
  if (index === 0) return "start";
  if (index === count - 1) return "end";
  return "center";
}

function SegmentPart({ segment, align }: { segment: Segment; align: TipAlign }) {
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
      <span aria-hidden className="flex h-ds-xs w-full rounded-ds-full">
        <span className={cn("size-full rounded-ds-full", TONE_FILL[segment.tone])} />
      </span>
      {showTip ? (
        <SegmentTooltip id={id} align={align}>
          {segment.tip}
        </SegmentTooltip>
      ) : null}
    </span>
  );
}

function SegmentLegendItem({ segment, align }: { segment: Segment; align: TipAlign }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const hasTip = Boolean(segment.tip);
  const showTip = open && hasTip;

  const content = (
    <>
      <span aria-hidden className={cn("size-ds-xs shrink-0 self-center rounded-ds-full", DOT_FILL[segment.tone])} />
      <span className="text-ds-base font-ds-strong tabular-nums text-ds-text fit:text-ds-xs roomy:text-ds-sm">{segment.figure}</span>
      <span className="text-ds-sm text-ds-text-secondary fit:text-ds-xs">{segment.name}</span>
    </>
  );

  if (!hasTip) {
    return (
      <li className="flex min-h-ds-control-sm items-baseline gap-ds-xxs whitespace-nowrap">
        {content}
      </li>
    );
  }

  return (
    <li
      className="relative"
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
        className="-mx-ds-xs flex min-h-ds-control-sm cursor-default items-baseline gap-ds-xxs whitespace-nowrap rounded-ds-base px-ds-xs outline-none transition-colors hover:bg-ds-fill-tertiary focus-visible:ring-2 focus-visible:ring-ds-primary"
      >
        {content}
      </button>
      {showTip ? (
        <SegmentTooltip id={id} align={align}>
          {segment.tip}
        </SegmentTooltip>
      ) : null}
    </li>
  );
}

/** A thin bar split into parts with every label visible underneath. The same block on every Overview KPI card. */
export function SegmentBar({ segments, label }: { segments: Segment[]; label: string }) {
  const visible = segments.filter((segment) => segment.value > 0);
  return (
    <div role="group" aria-label={label} className="mt-auto grid gap-ds-xs pt-ds-xs fit:gap-ds-xxs fit:pt-0">
      <div className="relative flex gap-ds-xxs">
        {visible.length === 0 ? (
          <span className="h-ds-xs flex-1 rounded-ds-full bg-ds-fill-secondary" />
        ) : (
          visible.map((segment, index) => (
            <SegmentPart key={segment.key} segment={segment} align={segmentAlign(index, visible.length)} />
          ))
        )}
      </div>
      {visible.length > 0 ? (
        <ul className="flex flex-wrap items-center justify-between gap-x-ds-base fit:flex-nowrap fit:gap-x-ds-xxs gap-y-ds-xxs">
          {visible.map((segment, index) => (
            <SegmentLegendItem key={segment.key} segment={segment} align={segmentAlign(index, visible.length)} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
