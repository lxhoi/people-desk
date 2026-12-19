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

export interface Segment {
  key: string;
  value: number;
  tone: SegmentTone;
  /** Short accessible name, e.g. "Billable: 15h". */
  label: string;
  /** Shown on hover or focus of the segment. */
  tip?: ReactNode;
}

function SegmentPart({ segment, align }: { segment: Segment; align: "start" | "end" }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span
      className="flex min-w-ds-xs"
      style={{ flexGrow: segment.value, flexBasis: 0 }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={segment.label}
        aria-describedby={open && segment.tip ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
        className="flex size-full rounded-ds-full outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2"
      >
        <span aria-hidden className={cn("size-full rounded-ds-full", TONE_FILL[segment.tone])} />
      </button>
      {open && segment.tip ? (
        <span
          role="tooltip"
          id={id}
          className={cn("pointer-events-none absolute bottom-full z-10 mb-ds-xs grid w-max max-w-ds-screen-xs gap-ds-xxs rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-left text-ds-sm text-ds-text-secondary shadow-ds-secondary", align === "start" ? "left-0" : "right-0")}
        >
          {segment.tip}
        </span>
      ) : null}
    </span>
  );
}

/** "15h billable, 11h non-billable" above a thin bar split into parts. The same block on every Overview KPI card. */
export function SegmentBar({ summary, segments }: { summary: ReactNode; segments: Segment[] }) {
  const visible = segments.filter((segment) => segment.value > 0);
  return (
    <div className="mt-auto grid gap-ds-base pt-ds-xs">
      <p className="text-ds-base text-ds-text-secondary">{summary}</p>
      <div className="relative flex h-ds-xs gap-ds-xxs">
        {visible.length === 0 ? (
          <span className="h-full flex-1 rounded-ds-full bg-ds-fill-secondary" />
        ) : (
          visible.map((segment, index) => (
            <SegmentPart
              key={segment.key}
              segment={segment}
              align={index === 0 ? "start" : "end"}
            />
          ))
        )}
      </div>
    </div>
  );
}

export function TipTitle({ children }: { children: ReactNode }) {
  return <span className="text-ds-base font-ds-strong text-ds-text">{children}</span>;
}
