"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Fills shared by every Overview KPI bar, strongest first. */
export type SegmentTone = "strong" | "soft" | "muted";

const TONE_FILL: Record<SegmentTone, string> = {
  strong: "bg-ds-primary",
  soft: "bg-ds-primary-border",
  muted: "bg-ds-fill-secondary",
};

export interface Segment {
  key: string;
  value: number;
  tone: SegmentTone;
  /** Bold figure under the segment, e.g. "9" or "15h". */
  figure: string;
  /** Small gray name under the figure, e.g. "Annual". */
  name: string;
  /** Details shown on hover or focus, without repeating the figure and name. */
  tip?: ReactNode;
}

function SegmentPart({ segment, align }: { segment: Segment; align: "start" | "end" }) {
  const [open, setOpen] = useState(false);
  const [fits, setFits] = useState(true);
  const columnRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const id = useId();

  // Hide the label when the segment is narrower than its text; it then shows on hover.
  useLayoutEffect(() => {
    const column = columnRef.current;
    const label = labelRef.current;
    if (!column || !label) return;
    const measure = () => setFits(label.offsetWidth <= column.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(column);
    return () => observer.disconnect();
  }, [segment.figure, segment.name]);

  const showTip = open && (segment.tip || !fits);
  return (
    <span
      ref={columnRef}
      className="grid min-w-ds-xs grid-cols-1 content-start gap-ds-xs"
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
        className="flex h-ds-xs rounded-ds-full outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2"
      >
        <span aria-hidden className={cn("size-full rounded-ds-full", TONE_FILL[segment.tone])} />
      </button>
      <span ref={labelRef} aria-hidden className={cn("flex w-max items-baseline gap-ds-xxs whitespace-nowrap", !fits && "invisible")}>
        <span className="text-ds-base font-ds-strong tabular-nums text-ds-text">{segment.figure}</span>
        <span className="text-ds-sm text-ds-text-secondary">{segment.name}</span>
      </span>
      {showTip ? (
        <span
          role="tooltip"
          id={id}
          className={cn(
            "pointer-events-none absolute bottom-full z-10 mb-ds-xs grid w-max max-w-ds-screen-xs gap-ds-xxs rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-left text-ds-sm text-ds-text-secondary shadow-ds-secondary",
            align === "start" ? "left-0" : "right-0",
          )}
        >
          {fits ? null : (
            <span className="text-ds-base text-ds-text">
              <span className="font-ds-strong tabular-nums">{segment.figure}</span> {segment.name}
            </span>
          )}
          {segment.tip}
        </span>
      ) : null}
    </span>
  );
}

/** A thin bar split into parts, each labelled underneath. The same block on every Overview KPI card. */
export function SegmentBar({ segments, label }: { segments: Segment[]; label: string }) {
  const visible = segments.filter((segment) => segment.value > 0);
  return (
    <div role="group" aria-label={label} className="relative mt-auto flex gap-ds-xxs pt-ds-xs">
      {visible.length === 0 ? (
        <span className="h-ds-xs flex-1 rounded-ds-full bg-ds-fill-secondary" />
      ) : (
        visible.map((segment, index) => (
          <SegmentPart key={segment.key} segment={segment} align={index === 0 ? "start" : "end"} />
        ))
      )}
    </div>
  );
}
