"use client";

import { ArrowDown, ArrowUp, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { personName } from "@/lib/overview";
import { personAvatar } from "@/lib/seed";
import { cn, formatDurationHours } from "@/lib/utils";

/* KPI card and the small pieces shown inside the Overview figures. */

/** One project: hours and share of the week, a bar against its weekly budget, and a budget label. */
export function ProjectBudgetRow({ name, seconds, budget, total, scale }: { name: string; seconds: number; budget: number; total: number; scale: number }) {
  const within = budget > 0 ? Math.min(seconds, budget) : seconds;
  const over = budget > 0 ? Math.max(0, seconds - budget) : 0;
  const used = budget > 0 ? Math.round((seconds / budget) * 100) : null;
  const share = total > 0 ? Math.round((seconds / total) * 100) : 0;
  const pct = (value: number) => `${(value / scale) * 100}%`;
  return (
    <li className="grid min-w-0 grid-cols-1 gap-ds-xs">
      <div className="flex items-baseline gap-ds-xs">
        <span className="min-w-0 flex-1 truncate text-ds-base font-ds-strong text-ds-text">{name}</span>
        <span className="text-ds-base font-ds-strong tabular-nums text-ds-text">{formatDurationHours(seconds)}</span>
        <span className="min-w-ds-xl text-right text-ds-base tabular-nums text-ds-text-secondary">{share}%</span>
      </div>
      <div
        role="img"
        aria-label={`${name}: ${formatDurationHours(seconds)}, ${share}% of the week${budget ? `, ${used}% of a ${formatDurationHours(budget)} budget` : ""}`}
        className="relative h-ds-xs rounded-ds-full bg-ds-fill-secondary"
      >
        <span className="absolute inset-y-0 left-0 rounded-ds-full bg-ds-primary" style={{ width: pct(within) }} />
        {over > 0 ? (
          <span className="absolute inset-y-0 rounded-ds-full bg-ds-primary-border" style={{ left: pct(budget), width: pct(over) }} />
        ) : null}
        {budget > 0 ? (
          <span aria-hidden className="absolute -inset-y-ds-xxs w-0 border-l-2 border-ds-text" style={{ left: pct(budget) }} />
        ) : null}
      </div>
      {used !== null ? (
        <p className={cn("text-ds-sm", over > 0 ? "text-ds-primary-text-active" : "text-ds-text-secondary")}>
          {over > 0 ? `Over budget by ${compactHours(over)}` : `${used}% used`} of {compactHours(budget)}/week
        </p>
      ) : null}
    </li>
  );
}

export function PersonRow({ id, detail, tag }: { id: string; detail: string; tag?: ReactNode }) {
  const name = personName(id);
  return (
    <li className="flex items-center gap-ds-sm">
      <Avatar name={name} src={personAvatar(id)} decorative />
      <div className="min-w-0 flex-1">
        <p className="truncate text-ds-base font-ds-strong text-ds-text">{name}</p>
        <p className="truncate text-ds-base text-ds-text-secondary">{detail}</p>
      </div>
      {tag}
    </li>
  );
}

export type Trend = { direction: "up" | "down" | "flat"; text: string; tone?: "good" | "bad" | "neutral" };

export function TrendText({ trend }: { trend: Trend }) {
  const tone = trend.tone ?? (trend.direction === "up" ? "good" : trend.direction === "down" ? "bad" : "neutral");
  const Arrow = trend.direction === "up" ? ArrowUp : trend.direction === "down" ? ArrowDown : null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-ds-xxs text-ds-base font-ds-strong tabular-nums fit:text-ds-sm",
        tone === "good" ? "text-ds-green-8" : tone === "bad" ? "text-ds-red-7" : "text-ds-text-secondary",
      )}
    >
      {Arrow ? <Arrow aria-hidden className="size-ds-sm" /> : null}
      {trend.text}
    </span>
  );
}

/** Coordinates (0–100 on both axes, y down) of a series scaled between its own min and max. */
function scaleSeries(values: number[], max?: number, min?: number) {
  const top = max ?? Math.max(...values);
  const bottom = min ?? Math.min(...values);
  const span = top - bottom || 1;
  return values.map((value, index) => ({
    x: values.length === 1 ? 50 : (index / (values.length - 1)) * 100,
    y: 100 - ((value - bottom) / span) * 100,
  }));
}

/** A smooth path through the points (Catmull-Rom turned into cubic Béziers, without overshoot). */
export function smoothPath(points: { x: number; y: number }[]) {
  if (points.length === 0) return "";
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] ?? p2;
    // Keep control points between the two ends so the curve never overshoots (e.g. below 0h).
    const low = Math.min(p1.y, p2.y);
    const high = Math.max(p1.y, p2.y);
    const clamp = (value: number) => Math.min(high, Math.max(low, value));
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: clamp(p1.y + (p2.y - p0.y) / 6) };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: clamp(p2.y - (p3.y - p1.y) / 6) };
    d += ` C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

/** Small trend chart beside a KPI value: a purple line fading into a transparent purple fill.
 *  With `pointLabels`, hovering or focusing a point shows its value. */
function Sparkline({ values, label, pointLabels }: { values: number[]; label: string; pointLabels?: string[] }) {
  const gradientId = useId();
  const [hovered, setHovered] = useState<number | null>(null);
  const points = scaleSeries(values).map((point) => ({ x: point.x, y: 8 + point.y * 0.84 }));
  const line = smoothPath(points);
  const area = `${line} L ${points[points.length - 1].x} 100 L ${points[0].x} 100 Z`;
  const active = hovered === null ? null : points[hovered];
  return (
    <div className="relative h-ds-xxl w-full fit:h-ds-xl">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={label} className="absolute inset-0 size-full overflow-visible">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-ds-primary)" stopOpacity={0.24} />
            <stop offset="100%" stopColor="var(--color-ds-primary)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradientId})`} />
        <path d={line} fill="none" stroke="var(--color-ds-primary)" strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {active ? (
        <span
          aria-hidden
          className="pointer-events-none absolute size-ds-xs -translate-x-1/2 -translate-y-1/2 rounded-ds-full border-2 border-ds-primary bg-ds-bg-container"
          style={{ left: `${active.x}%`, top: `${active.y}%` }}
        />
      ) : null}
      {pointLabels ? (
        <div className="absolute inset-0 flex">
          {points.map((point, index) => (
            <button
              key={index}
              type="button"
              aria-label={pointLabels[index]}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(index)}
              onBlur={() => setHovered(null)}
              className="relative flex-1 rounded-ds-sm outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
            >
              {hovered === index ? (
                <span
                  role="tooltip"
                  className={cn(
                    "pointer-events-none absolute bottom-full z-10 mb-ds-xs whitespace-nowrap rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-ds-sm font-ds-strong text-ds-text shadow-ds-secondary",
                    index === 0 ? "left-0" : index === points.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2",
                  )}
                >
                  {pointLabels[index]}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Shows `content` in a small card under the trigger while it is hovered or focused. */
export function HoverCard({ label, content, children }: { label: string; content: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="relative">
      <div
        className="inline-flex"
        aria-describedby={open ? id : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
      >
        {children}
      </div>
      {open ? (
        <div
          id={id}
          role="tooltip"
          aria-label={label}
          className="pointer-events-none absolute right-0 top-full z-20 mt-ds-xs grid w-ds-screen-xs min-w-full grid-cols-1 gap-ds-sm rounded-ds-lg border border-ds-border bg-ds-bg-container p-ds-sm shadow-ds-secondary"
        >
          <p className="text-ds-sm font-ds-strong uppercase tracking-wide text-ds-text-secondary">{label}</p>
          {content}
        </div>
      ) : null}
    </div>
  );
}

/** "38h" for whole hours, "38h 30m" otherwise. */
export function compactHours(seconds: number) {
  const minutes = Math.round(seconds / 60);
  return minutes % 60 === 0 ? `${minutes / 60}h` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** People in a tooltip: one row each, avatar then name, with an optional detail below. */
export function PeopleTip({ people }: { people: { id: string; detail?: string }[] }) {
  if (people.length === 0) return <span>No one</span>;
  return (
    <span className="grid gap-ds-xs py-ds-xxs">
      {people.map(({ id, detail }, index) => (
        <span key={`${id}-${index}`} className="flex items-center gap-ds-xs">
          <Avatar name={personName(id)} src={personAvatar(id)} size="sm" decorative />
          <span className="grid min-w-0">
            <span className="truncate text-ds-base text-ds-text">{personName(id)}</span>
            {detail ? <span className="truncate text-ds-sm text-ds-text-secondary">{detail}</span> : null}
          </span>
        </span>
      ))}
    </span>
  );
}

/** A small amber note naming past workdays with no time logged. */
export function MissingDaysNote({ days }: { days: string[] }) {
  if (days.length === 0) return null;
  const names = days.map((day) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" }));
  return (
    <Link
      href={`/time?day=${days[0]}`}
      className="flex items-center gap-ds-xs self-start rounded-ds-base bg-ds-warning-bg px-ds-xs py-ds-xxs text-ds-sm fit:py-0 fit:text-ds-xs text-ds-gold-9 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
    >
      <TriangleAlert aria-hidden className="size-ds-sm shrink-0 text-ds-warning" />
      {names.join(", ")} not logged
    </Link>
  );
}

export function Kpi({
  title,
  value,
  trend,
  caption,
  series,
  seriesLabel,
  pointLabels,
  badge,
  note,
  children,
}: {
  /** Short warning after the trend. */
  note?: ReactNode;
  /** Small label beside the main number. */
  badge?: ReactNode;
  children?: ReactNode;
  title: string;
  value: string;
  trend?: Trend | null;
  caption?: string;
  series?: number[];
  seriesLabel: string;
  pointLabels?: string[];
}) {
  return (
    <Card className="flex min-w-0 flex-col border-0 gap-ds-xs p-ds-lg fit:min-h-0 fit:gap-ds-xxs fit:p-ds-sm roomy:gap-ds-xs roomy:p-ds-base">
      <p className="text-ds-sm font-ds-strong uppercase tracking-wide text-ds-text-secondary fit:shrink-0 fit:truncate fit:text-ds-xs">{title}</p>
      <div className="flex flex-wrap items-center gap-x-ds-base gap-y-ds-xs fit:flex-nowrap fit:gap-x-ds-xs">
        <div className="flex items-center gap-ds-xs">
          <p className="whitespace-nowrap text-ds-h1 fit:text-ds-h3 roomy:text-ds-h2 font-ds-strong text-ds-text tabular-nums">{value}</p>
          {badge}
        </div>
        {series && series.length > 1 ? (
          <div className="ml-auto min-w-ds-xxl max-w-ds-screen-xs flex-1 fit:min-w-0">
            <Sparkline values={series} label={seriesLabel} pointLabels={pointLabels} />
          </div>
        ) : null}
      </div>
      {trend || caption || note ? (
        <div className="flex flex-wrap items-center gap-ds-xs fit:gap-y-ds-xxs">
          {trend ? <TrendText trend={trend} /> : null}
          {caption ? <span className="text-ds-base text-ds-text-secondary fit:text-ds-sm">{caption}</span> : null}
          {note}
        </div>
      ) : null}
      {children}
    </Card>
  );
}
