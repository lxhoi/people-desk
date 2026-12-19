"use client";

import { ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, Info, Plus, RotateCcw, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { AppShell, HeaderUtilities, QuickSearch } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DEMO_COMPANY, DEMO_USER } from "@/lib/demo-identity";
import {
  CELEBRATIONS,
  NEW_MEMBERS,
  WEEKLY_PROJECT_BUDGET_HOURS,
  WEEKLY_TARGET_HOURS,
  WORKING_FROM_HOME_TODAY,
  formatReadableDay,
  formatWeekRange,
  formatWeekdayLabel,
  inRange,
  personName,
  sumSeconds,
  workDays,
} from "@/lib/overview";
import { CURRENT_USER_ID, isProjectInScope } from "@/lib/permissions";
import { useAppState, useIsHydrated } from "@/lib/queries";
import { PEOPLE, personAvatar } from "@/lib/seed";
import { Avatar } from "@/components/ui/avatar";
import { LeaveBalanceCard } from "@/components/overview/leave-balance-card";
import { SegmentBar } from "@/components/overview/segment-bar";
import { addLocalDays, localDayKey, weekStartKey } from "@/lib/timesheet";
import { cn, formatDurationHours } from "@/lib/utils";

type Period = "this" | "last";

/* ---------- Small building blocks, mirroring the DS components used in Figma ---------- */

function OverviewCard({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn("flex flex-col", className)}>
      {title ? (
        <div className={cn("flex min-h-ds-xxl items-center justify-between gap-ds-base border-b border-ds-border-secondary pl-ds-lg", action ? "pr-ds-xs" : "pr-ds-lg")}>
          <h2 className="text-ds-lg font-ds-strong text-ds-text">{title}</h2>
          {action}
        </div>
      ) : null}
      <div className="flex flex-1 flex-col gap-ds-sm p-ds-lg">{children}</div>
    </Card>
  );
}

/** Icon-only "open" link for a card header; the old text stays as its accessible name and tooltip. */
function CardLink({ href, label }: { href: string; label: string }) {
  return (
    <span className="group/open relative shrink-0">
      <Button
        asChild
        variant="ghost"
        size="sm"
        className="size-ds-xl bg-ds-fill-tertiary p-0 text-ds-text hover:bg-ds-fill-secondary hover:text-ds-text"
      >
        <Link href={href} aria-label={label}>
          <ArrowUpRight aria-hidden className="size-ds-control-xs" />
        </Link>
      </Button>
      <span
        aria-hidden
        className="pointer-events-none absolute right-0 top-full z-10 mt-ds-xs hidden w-max rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-ds-sm text-ds-text shadow-ds-secondary group-hover/open:block group-has-[:focus-visible]/open:block"
      >
        {label}
      </span>
    </span>
  );
}

/** One project: hours and share of the week, a bar against its weekly budget, and a budget label. */
function ProjectBudgetRow({ name, seconds, budget, total, scale }: { name: string; seconds: number; budget: number; total: number; scale: number }) {
  const within = budget > 0 ? Math.min(seconds, budget) : seconds;
  const over = budget > 0 ? Math.max(0, seconds - budget) : 0;
  const used = budget > 0 ? Math.round((seconds / budget) * 100) : null;
  const share = total > 0 ? Math.round((seconds / total) * 100) : 0;
  const pct = (value: number) => `${(value / scale) * 100}%`;
  return (
    <li className="grid gap-ds-xs">
      <div className="flex items-baseline gap-ds-xs">
        <span className="min-w-0 flex-1 truncate text-ds-base text-ds-text">{name}</span>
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
          <span className="absolute inset-y-0 rounded-ds-full bg-ds-warning" style={{ left: pct(budget), width: pct(over) }} />
        ) : null}
        {budget > 0 ? (
          <span aria-hidden className="absolute -inset-y-ds-xxs w-0 border-l-2 border-ds-text" style={{ left: pct(budget) }} />
        ) : null}
      </div>
      {used !== null ? (
        <p className={cn("text-ds-sm", used >= 80 ? "text-ds-gold-9" : "text-ds-text-secondary")}>
          {over > 0 ? `Over budget by ${compactHours(over)}` : `${used}% used`} of {compactHours(budget)}/week
        </p>
      ) : null}
    </li>
  );
}

function EmptyState({ children, action, small }: { children: ReactNode; action?: ReactNode; small?: boolean }) {
  return (
    <div className={cn("flex flex-1 flex-col items-center justify-center gap-ds-xs text-center", small ? "py-ds-xs" : "py-ds-lg")}>
      <p className="max-w-ds-screen-xs text-ds-base text-ds-text-secondary">{children}</p>
      {action}
    </div>
  );
}

function SkeletonBar({ className }: { className?: string }) {
  return <div className={cn("h-ds-control-sm animate-pulse rounded-ds-base bg-ds-fill-secondary motion-reduce:animate-none", className)} />;
}

function PersonRow({ id, detail, tag }: { id: string; detail: string; tag?: ReactNode }) {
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

type Trend = { direction: "up" | "down" | "flat"; text: string; tone?: "good" | "bad" | "neutral" };

function TrendText({ trend }: { trend: Trend }) {
  const tone = trend.tone ?? (trend.direction === "up" ? "good" : trend.direction === "down" ? "bad" : "neutral");
  const Arrow = trend.direction === "up" ? ArrowUp : trend.direction === "down" ? ArrowDown : null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-ds-xxs text-ds-base font-ds-strong tabular-nums",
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
function smoothPath(points: { x: number; y: number }[]) {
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
    <div className="relative h-ds-xxl w-full">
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
function HoverCard({ label, content, children }: { label: string; content: ReactNode; children: ReactNode }) {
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
function compactHours(seconds: number) {
  const minutes = Math.round(seconds / 60);
  return minutes % 60 === 0 ? `${minutes / 60}h` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** People in a tooltip: one row each, avatar then name, with an optional detail below. */
function PeopleTip({ people }: { people: { id: string; detail?: string }[] }) {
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
function MissingDaysNote({ days }: { days: string[] }) {
  if (days.length === 0) return null;
  const names = days.map((day) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" }));
  return (
    <Link
      href={`/time?day=${days[0]}`}
      className="flex items-center gap-ds-xs self-start rounded-ds-base bg-ds-warning-bg px-ds-xs py-ds-xxs text-ds-sm text-ds-gold-9 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
    >
      <TriangleAlert aria-hidden className="size-ds-sm shrink-0 text-ds-warning" />
      {names.join(", ")} not logged
    </Link>
  );
}

function Kpi({
  title,
  hint,
  value,
  trend,
  caption,
  series,
  seriesLabel,
  pointLabels,
  badge,
  children,
}: {
  /** Small label beside the main number. */
  badge?: ReactNode;
  children?: ReactNode;
  title: string;
  hint: string;
  value: string;
  trend?: Trend | null;
  caption?: string;
  series?: number[];
  seriesLabel: string;
  pointLabels?: string[];
}) {
  return (
    <Card className="flex flex-col gap-ds-xs p-ds-lg">
      <p className="flex items-center gap-ds-xxs text-ds-sm font-ds-strong uppercase tracking-wide text-ds-text-secondary">
        {title}
        <span title={hint} aria-label={hint} className="inline-flex text-ds-text-secondary">
          <Info aria-hidden className="size-ds-sm" />
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-x-ds-base gap-y-ds-xs">
        <div className="flex items-center gap-ds-xs">
          <p className="whitespace-nowrap text-ds-h1 font-ds-strong text-ds-text tabular-nums">{value}</p>
          {badge}
        </div>
        {series && series.length > 1 ? (
          <div className="ml-auto min-w-ds-xxl max-w-ds-screen-xs flex-1">
            <Sparkline values={series} label={seriesLabel} pointLabels={pointLabels} />
          </div>
        ) : null}
      </div>
      {trend || caption ? (
        <p className="flex flex-wrap items-center gap-ds-xs">
          {trend ? <TrendText trend={trend} /> : null}
          {caption ? <span className="text-ds-base text-ds-text-secondary">{caption}</span> : null}
        </p>
      ) : null}
      {children}
    </Card>
  );
}

/** A gray filter button ("Period: This week"), opening a menu of options; × clears it back to the default. */
function FilterChip<T extends string>({
  label,
  value,
  defaultValue,
  options,
  onChange,
}: {
  label: string;
  value: T;
  defaultValue: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const current = options.find((option) => option.value === value)?.label ?? value;
  const changed = value !== defaultValue;
  return (
    <div className="inline-flex h-ds-control items-center rounded-ds-full bg-ds-fill-tertiary text-ds-text">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              "inline-flex h-full items-center gap-ds-xxs rounded-ds-full pl-ds-sm text-ds-base outline-none transition-colors hover:bg-ds-fill-secondary focus-visible:ring-2 focus-visible:ring-ds-primary",
              changed ? "pr-ds-xxs" : "pr-ds-xs",
            )}
          >
            <span>{label}:</span>
            <span className="font-ds-strong">{current}</span>
            <ChevronDown aria-hidden className="size-ds-sm" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" aria-label={label}>
          {options.map((option) => (
            <DropdownMenuItem
              key={option.value}
              role="menuitemradio"
              aria-checked={option.value === value}
              onSelect={() => onChange(option.value)}
              className="gap-ds-xs"
            >
              <Check aria-hidden className={cn("size-ds-sm text-ds-primary-text-active", option.value !== value && "invisible")} />
              {option.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {changed ? (
        <button
          type="button"
          aria-label={`Clear ${label.toLowerCase()} filter`}
          onClick={() => onChange(defaultValue)}
          className="mr-ds-xxs grid size-ds-control-sm place-items-center rounded-ds-full outline-none transition-colors hover:bg-ds-fill-secondary focus-visible:ring-2 focus-visible:ring-ds-primary"
        >
          <X aria-hidden className="size-ds-sm" />
        </button>
      ) : null}
    </div>
  );
}

/** Hours logged on each weekday: this week as a filled line, the week before as a dashed line. */
function HoursChart({
  days,
  current,
  previous,
  currentLabel,
  previousLabel,
  today,
}: {
  days: string[];
  current: (number | null)[];
  previous: number[];
  currentLabel: string;
  previousLabel: string;
  today: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const hours = (seconds: number) => seconds / 3600;
  const peak = Math.max(8, ...previous.map(hours), ...current.map((value) => hours(value ?? 0)));
  const max = Math.ceil(peak / 4) * 4;
  const ticks = Array.from({ length: max / 4 + 1 }, (_, index) => max - index * 4);
  const x = (index: number) => ((index + 0.5) / days.length) * 100;
  const y = (seconds: number) => 100 - (hours(seconds) / max) * 100;
  const currentPoints = current.flatMap((value, index) => (value === null ? [] : [{ x: x(index), y: y(value) }]));
  const previousPoints = previous.map((value, index) => ({ x: x(index), y: y(value) }));
  const currentPath = smoothPath(currentPoints);
  const areaPath = currentPoints.length
    ? `${currentPath} L ${currentPoints[currentPoints.length - 1].x} 100 L ${currentPoints[0].x} 100 Z`
    : "";

  return (
    <div className="flex flex-1 flex-col gap-ds-base">
      <ul className="flex flex-wrap items-center gap-ds-base text-ds-base text-ds-text-secondary" aria-label="Legend">
        <li className="flex items-center gap-ds-xs">
          <span aria-hidden className="size-ds-xs rounded-ds-full bg-ds-primary" />
          {currentLabel}
        </li>
        <li className="flex items-center gap-ds-xs">
          <span aria-hidden className="h-0 w-ds-base border-t-2 border-dashed border-ds-text-tertiary" />
          {previousLabel}
        </li>
      </ul>
      <div className="flex flex-1 gap-ds-xs">
        <div className="flex min-h-ds-steps-desc flex-col justify-between pb-ds-lg text-right text-ds-sm tabular-nums text-ds-text-secondary" aria-hidden>
          {ticks.map((tick) => (
            <span key={tick} className="-my-ds-xs">{tick}h</span>
          ))}
        </div>
        <div className="flex flex-1 flex-col">
          <div className="relative min-h-ds-steps-desc flex-1">
            {ticks.map((tick) => (
              <div key={tick} aria-hidden className="absolute inset-x-0 border-t border-ds-border-secondary" style={{ top: `${100 - (tick / max) * 100}%` }} />
            ))}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full overflow-visible">
              {areaPath ? <path d={areaPath} fill="var(--color-ds-primary-bg)" fillOpacity={0.7} /> : null}
              <path d={smoothPath(previousPoints)} fill="none" stroke="var(--color-ds-text-tertiary)" strokeWidth={1.5} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
              {currentPath ? <path d={currentPath} fill="none" stroke="var(--color-ds-primary)" strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" /> : null}
            </svg>
            {current.map((value, index) =>
              value === null ? null : (
                <span
                  key={days[index]}
                  aria-hidden
                  className={cn(
                    "absolute size-ds-xs -translate-x-1/2 -translate-y-1/2 rounded-ds-full border-2 border-ds-primary bg-ds-bg-container",
                    hovered === index && "bg-ds-primary",
                  )}
                  style={{ left: `${x(index)}%`, top: `${y(value)}%` }}
                />
              ),
            )}
            <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
              {days.map((day, index) => {
                const value = current[index];
                const description = `${formatWeekdayLabel(day)}: ${value === null ? "not yet" : formatDurationHours(value)} logged, ${formatDurationHours(previous[index])} the week before`;
                return (
                  <button
                    key={day}
                    type="button"
                    aria-label={description}
                    onMouseEnter={() => setHovered(index)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(index)}
                    onBlur={() => setHovered(null)}
                    className="relative rounded-ds-sm outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
                  >
                    {hovered === index ? (
                      <span
                        role="tooltip"
                        className="pointer-events-none absolute left-1/2 z-10 grid -translate-x-1/2 -translate-y-full gap-ds-xxs whitespace-nowrap rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-left shadow-ds-secondary"
                        style={{ top: `calc(${y(value ?? previous[index])}% - var(--spacing-ds-xs))` }}
                      >
                        <span className="text-ds-sm text-ds-text-secondary">{formatReadableDay(day)}</span>
                        <span className="text-ds-base font-ds-strong text-ds-text">{value === null ? "Not yet" : `${formatDurationHours(value)} logged`}</span>
                        <span className="text-ds-sm text-ds-text-secondary">{formatDurationHours(previous[index])} the week before</span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid pt-ds-xs" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} aria-hidden>
            {days.map((day) => (
              <span key={day} className={cn("text-center text-ds-sm text-ds-text-secondary", day === today && "font-ds-strong text-ds-text")}>
                {formatWeekdayLabel(day)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

export default function OverviewPage() {
  const hydrated = useIsHydrated();
  const { data: state, isError, refetch } = useAppState();
  const [period, setPeriod] = useState<Period>("this");
  const [project, setProject] = useState("all");

  const role = state.role;
  const today = localDayKey();
  const weekStart = period === "this" ? weekStartKey(today) : addLocalDays(weekStartKey(today), -7);
  const weekEnd = addLocalDays(weekStart, 6);
  const days = workDays(weekStart);
  const projects = state.projects.filter((p) => !p.deleted && isProjectInScope(role, p));
  const projectIds = new Set(projects.map((p) => p.id));

  const scopedEntries = state.entries.filter(
    (entry) =>
      projectIds.has(entry.project) &&
      (project === "all" || entry.project === project) &&
      entry.person === CURRENT_USER_ID,
  );
  const weekEntries = scopedEntries.filter((entry) => inRange(entry.day, weekStart, weekEnd));
  // Compare with the same number of elapsed days in the week before.
  const elapsedEnd = period === "this" ? today : weekEnd;
  const previousEntries = scopedEntries.filter((entry) =>
    inRange(entry.day, addLocalDays(weekStart, -7), addLocalDays(elapsedEnd, -7)),
  );
  const weekSeconds = sumSeconds(weekEntries);
  const billableProjects = new Set(projects.filter((p) => p.billable !== false).map((p) => p.id));
  const billableSeconds = sumSeconds(weekEntries.filter((entry) => billableProjects.has(entry.project)));
  const projectSplit = projects
    .map((p) => ({ id: p.id, name: p.name, billable: billableProjects.has(p.id), seconds: sumSeconds(weekEntries.filter((entry) => entry.project === p.id)) }))
    .filter((item) => item.seconds > 0)
    .sort((left, right) => right.seconds - left.seconds);
  const overSeconds = Math.max(0, weekSeconds - WEEKLY_TARGET_HOURS * 3600);
  const previousSeconds = sumSeconds(previousEntries);
  const change = previousSeconds > 0 ? Math.round(((weekSeconds - previousSeconds) / previousSeconds) * 100) : null;

  const myLeave = state.leave.filter((request) => request.person === CURRENT_USER_ID);
  const teamSize = Object.keys(PEOPLE).length;
  const joinedRecently = NEW_MEMBERS.filter((member) => member.joined >= addLocalDays(today, -30) && member.joined <= today);

  const secondsOn = (day: string) => sumSeconds(scopedEntries.filter((entry) => entry.day === day));
  // This week stops at today: days still ahead have nothing to plot yet.
  const hoursByDay = days.map((day) => (period === "this" && day > today ? null : secondsOn(day)));
  const previousHoursByDay = days.map((day) => secondsOn(addLocalDays(day, -7)));
  // Workdays already over (today is still in progress) with nothing logged.
  const missingDays = days.filter((day) => day < today && secondsOn(day) === 0);

  // Sparklines: the 8 weeks up to the selected one, and the year's months up to now.
  const recentWeeks = Array.from({ length: 8 }, (_, index) => addLocalDays(weekStart, (index - 7) * 7));
  // Hours: one point per workday of the selected week, up to today.
  const loggedDays = days.filter((_, index) => hoursByDay[index] !== null);
  const hoursSeries = loggedDays.map((day) => secondsOn(day));
  const hoursPointLabels = loggedDays.map((day) => `${formatWeekdayLabel(day)}: ${formatDurationHours(secondsOn(day))}`);
  const teamSeries = recentWeeks.map((start) => teamSize - NEW_MEMBERS.filter((member) => member.joined > addLocalDays(start, 6)).length);
  const shortDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const teamPointLabels = recentWeeks.map((start, index) => `Week of ${shortDay(start)}: ${teamSeries[index]} people`);
  const outToday = state.leave.filter((request) => request.status !== "Rejected" && request.from <= today && request.to >= today);
  const offIds = new Set(outToday.map((request) => request.person));
  const workingFromHome = WORKING_FROM_HOME_TODAY.filter((id) => !offIds.has(id));
  const inOffice = Object.keys(PEOPLE).filter((id) => !offIds.has(id) && !workingFromHome.includes(id));
  const projectTotals = projects
    .map((p) => ({ id: p.id, name: p.name, seconds: sumSeconds(weekEntries.filter((entry) => entry.project === p.id)) }))
    .filter((p) => p.seconds > 0)
    .sort((left, right) => right.seconds - left.seconds)
    .slice(0, 5)
    .map((p) => ({ ...p, budget: (WEEKLY_PROJECT_BUDGET_HOURS[p.id] ?? 0) * 3600 }));
  // Bars share one scale so they compare; it also fits each budget mark.
  const projectScale = Math.max(1, ...projectTotals.map((p) => Math.max(p.seconds, p.budget))) * 1.05;
  const offThisWeek = state.leave
    .filter((request) => request.status !== "Rejected" && request.from <= weekEnd && request.to >= weekStart)
    .sort((left, right) => left.from.localeCompare(right.from))
    .slice(0, 3);
  const celebrations = CELEBRATIONS.map((item) => ({ ...item, day: `${weekStart.slice(0, 4)}-${item.monthDay}` }))
    .filter((item) => inRange(item.day, weekStart, weekEnd))
    .slice(0, 3);
  const newMembers = NEW_MEMBERS.filter((member) => member.joined <= weekEnd).slice(0, 3);

  const resetFilters = () => {
    setPeriod("this");
    setProject("all");
  };
  const filtersChanged = period !== "this" || project !== "all";
  const loading = !hydrated;
  const hour = hydrated ? new Date().getHours() : 12;
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const hoursTrend: Trend =
    change === null || change === 0
      ? { direction: "flat", text: "0%" }
      : { direction: change > 0 ? "up" : "down", text: `${Math.abs(change)}%` };
  const periodOptions: { value: Period; label: string }[] = [
    { value: "this", label: "This week" },
    { value: "last", label: "Last week" },
  ];
  const projectOptions = [{ value: "all", label: "All projects" }, ...projects.map((p) => ({ value: p.id, label: p.name }))];

  return (
    <AppShell pageTitle="Overview">
      <div className="grid gap-ds-lg">
        <header className="flex flex-wrap items-center justify-between gap-ds-base pt-ds-lg">
          <div className="min-w-0">
            <h1 className="text-ds-h3 font-ds-strong text-ds-text">{greeting}, {DEMO_USER.name}</h1>
            <p className="text-ds-base text-ds-text-secondary">Here is how your week is going at {DEMO_COMPANY.name}.</p>
          </div>
          <div className="flex flex-wrap items-center gap-ds-sm">
            <QuickSearch />
            <HeaderUtilities />
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-ds-xs" role="group" aria-label="Filters">
          <FilterChip label="Period" value={period} defaultValue="this" options={periodOptions} onChange={setPeriod} />
          <FilterChip label="Project" value={project} defaultValue="all" options={projectOptions} onChange={setProject} />
          <p className="flex-1 text-right text-ds-base text-ds-text-secondary">Showing results for {formatWeekRange(weekStart, weekEnd)}</p>
          <Button variant="ghost" onClick={resetFilters} disabled={!filtersChanged}>
            <RotateCcw aria-hidden className="size-ds-control-xs" />Reset
          </Button>
        </div>

        {isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-ds-xs rounded-ds-lg border border-ds-error-border bg-ds-error-bg px-ds-base py-ds-xs">
            <TriangleAlert aria-hidden className="size-ds-base text-ds-red-7" />
            <p className="flex-1 text-ds-base text-ds-text">We couldn&apos;t load your dashboard. Check your connection, then try again.</p>
            <Button variant="ghost" size="sm" onClick={() => void refetch()}>Try again</Button>
          </div>
        ) : null}

        <section aria-label="Key figures" className="grid gap-ds-base lg:grid-cols-3 lg:has-[[aria-expanded=true]]:items-start">
          {loading ? (
            [0, 1, 2].map((key) => (
              <Card key={key} className="grid gap-ds-sm p-ds-lg">
                <SkeletonBar className="w-2/5" />
                <div className="flex items-center justify-between gap-ds-base">
                  <SkeletonBar className="h-ds-xxl w-2/5" />
                  <SkeletonBar className="h-ds-xxl w-2/5" />
                </div>
                <SkeletonBar className="w-3/5" />
              </Card>
            ))
          ) : (
            <>
              <Kpi
                title={period === "this" ? "Hours logged this week" : "Hours logged last week"}
                hint="Your hours in the selected week"
                value={isError ? "–" : formatDurationHours(weekSeconds)}
                trend={isError || change === null ? null : hoursTrend}
                caption={isError ? "Data unavailable" : change === null ? "Start tracking to see trends" : "vs last week"}
                series={isError ? undefined : hoursSeries}
                seriesLabel="Hours logged each day of the week"
                pointLabels={hoursPointLabels}
                badge={
                  !isError && overSeconds > 0 ? (
                    <Badge variant="warning" className="shrink-0 font-ds-strong tabular-nums" title={`Over the ${WEEKLY_TARGET_HOURS}h weekly target`}>
                      +{formatDurationHours(overSeconds)} over
                    </Badge>
                  ) : null
                }
              >
                {isError ? null : (
                  <>
                    <MissingDaysNote days={missingDays} />
                    <SegmentBar
                      label="Billable and non-billable hours"
                      segments={[
                        {
                          key: "billable",
                          value: billableSeconds,
                          tone: "strong",
                          figure: compactHours(billableSeconds),
                          name: "Billable",
                          tip: (
                            <>
                              {projectSplit.filter((item) => item.billable).map((item) => <span key={item.id}>{item.name}: {formatDurationHours(item.seconds)}</span>)}
                            </>
                          ),
                        },
                        {
                          key: "non-billable",
                          value: weekSeconds - billableSeconds,
                          tone: "soft",
                          figure: compactHours(weekSeconds - billableSeconds),
                          name: "Non-billable",
                          tip: (
                            <>
                              {projectSplit.filter((item) => !item.billable).map((item) => <span key={item.id}>{item.name}: {formatDurationHours(item.seconds)}</span>)}
                            </>
                          ),
                        },
                      ]}
                    />
                  </>
                )}
              </Kpi>
              <LeaveBalanceCard leave={myLeave} today={today} isError={isError} />
              <Kpi
                title="Team members"
                hint="People in your workspace"
                value={isError ? "–" : String(teamSize)}
                caption={isError ? "Data unavailable" : undefined}
                series={isError ? undefined : teamSeries}
                seriesLabel="Team size over the last 8 weeks"
                pointLabels={teamPointLabels}
              >
                {isError ? null : (
                  <>
                    <HoverCard
                      label="New joiners"
                      content={
                        joinedRecently.length === 0 ? (
                          <p className="text-ds-base text-ds-text-secondary">No one has joined in the last 30 days.</p>
                        ) : (
                          <ul className="grid grid-cols-1 gap-ds-sm">
                            {joinedRecently.map((member) => (
                              <PersonRow
                                key={member.person}
                                id={member.person}
                                detail={`Started ${shortDay(member.joined)}`}
                                tag={
                                  <Badge className="shrink-0" variant={member.onboarding === "Completed" ? "success" : member.onboarding === "In progress" ? "warning" : "muted"}>
                                    {member.onboarding}
                                  </Badge>
                                }
                              />
                            ))}
                          </ul>
                        )
                      }
                    >
                      <Link
                        href="/projects"
                        className="flex flex-wrap items-center gap-ds-xs rounded-ds-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
                      >
                        {joinedRecently.length ? (
                          <span className="flex -space-x-ds-xs" aria-hidden>
                            {joinedRecently.slice(0, 3).map((member) => (
                              <Avatar
                                key={member.person}
                                name={personName(member.person)}
                                src={personAvatar(member.person)}
                                size="sm"
                                decorative
                                className="ring-2 ring-ds-bg-container"
                              />
                            ))}
                          </span>
                        ) : null}
                        <span className="text-ds-base text-ds-text-secondary">
                          <span className={cn("font-ds-strong tabular-nums", joinedRecently.length ? "text-ds-green-8" : "text-ds-text")}>
                            +{joinedRecently.length}
                          </span>{" "}
                          new in 30 days
                        </span>
                      </Link>
                    </HoverCard>
                    <SegmentBar
                      label="Where the team is today"
                      segments={[
                        { key: "office", value: inOffice.length, tone: "strong", figure: String(inOffice.length), name: "In office", tip: <PeopleTip people={inOffice.map((id) => ({ id }))} /> },
                        { key: "wfh", value: workingFromHome.length, tone: "soft", figure: String(workingFromHome.length), name: "WFH", tip: <PeopleTip people={workingFromHome.map((id) => ({ id }))} /> },
                        {
                          key: "off",
                          value: outToday.length,
                          tone: "muted",
                          figure: String(outToday.length),
                          name: "Off",
                          tip: (
                            <PeopleTip
                              people={outToday.map((request) => ({
                                id: request.person,
                                detail: `${request.type}${request.status === "Pending" ? " (pending)" : ""}`,
                              }))}
                            />
                          ),
                        },
                      ]}
                    />
                  </>
                )}
              </Kpi>
            </>
          )}
        </section>

        <section aria-label="Time" className="grid gap-ds-base lg:grid-cols-3">
          <OverviewCard className="lg:col-span-2" title="Hours logged per day" action={<CardLink href="/time" label="Open timesheet" />}>
            {loading ? (
              <SkeletonBar className="min-h-ds-steps-desc flex-1" />
            ) : isError ? (
              <EmptyState small>Hours couldn&apos;t be loaded.</EmptyState>
            ) : weekSeconds === 0 && previousHoursByDay.every((seconds) => seconds === 0) ? (
              <EmptyState
                action={<Button asChild variant="secondary"><Link href="/time"><Plus aria-hidden className="size-ds-control-xs" />Log time manually</Link></Button>}
              >
                No time logged this week yet. Start a timer or add hours you already worked.
              </EmptyState>
            ) : (
              <HoursChart
                days={days}
                current={hoursByDay}
                previous={previousHoursByDay}
                currentLabel={period === "this" ? "This week" : "Last week"}
                previousLabel="Week before"
                today={today}
              />
            )}
          </OverviewCard>

          <OverviewCard title={period === "this" ? "Top projects this week" : "Top projects last week"} action={<CardLink href="/reports?scope=personal" label="View report" />}>
            {loading ? (
              [0, 1, 2].map((key) => <div key={key} className="grid gap-ds-xs"><SkeletonBar /><SkeletonBar /></div>)
            ) : isError ? (
              <EmptyState small>Projects couldn&apos;t be loaded.</EmptyState>
            ) : projectTotals.length === 0 ? (
              <EmptyState>Your projects appear here once you log time on them.</EmptyState>
            ) : (
              <ol className="grid gap-ds-base">
                {projectTotals.map((p) => (
                  <ProjectBudgetRow key={p.id} name={p.name} seconds={p.seconds} budget={p.budget} total={weekSeconds} scale={projectScale} />
                ))}
                {projectTotals.length === 1 ? (
                  <li className="text-ds-base text-ds-text-tertiary">No other projects logged</li>
                ) : null}
              </ol>
            )}
          </OverviewCard>
        </section>

        <section aria-label="People" className="grid gap-ds-base lg:grid-cols-3">
          <OverviewCard title="Who is off this week" action={<CardLink href="/leave" label="Leave calendar" />}>
            {loading ? <PeopleSkeleton /> : isError ? <EmptyState small>Leave couldn&apos;t be loaded.</EmptyState> : offThisWeek.length === 0 ? (
              <EmptyState small>Nobody on your team is off this week.</EmptyState>
            ) : (
              <ul className="grid gap-ds-sm">
                {offThisWeek.map((request) => (
                  <PersonRow
                    key={request.id}
                    id={request.person}
                    detail={`${request.type} · ${request.from === request.to ? formatReadableDay(request.from) : formatWeekRange(request.from, request.to)}`}
                    tag={<Badge variant={request.status === "Approved" ? "success" : "warning"}>{request.status}</Badge>}
                  />
                ))}
              </ul>
            )}
          </OverviewCard>

          <OverviewCard title="Welcome new members" action={<CardLink href="/projects" label="View team" />}>
            {loading ? <PeopleSkeleton /> : isError ? <EmptyState small>Team members couldn&apos;t be loaded.</EmptyState> : newMembers.length === 0 ? (
              <EmptyState small>No one new has joined recently.</EmptyState>
            ) : (
              <ul className="grid gap-ds-sm">
                {newMembers.map((member) => (
                  <PersonRow key={member.person} id={member.person} detail={`${member.role} · Joined ${formatReadableDay(member.joined)}`} />
                ))}
              </ul>
            )}
          </OverviewCard>

          <OverviewCard title="Celebrations" action={<CardLink href="/leave" label="View calendar" />}>
            {loading ? <PeopleSkeleton /> : isError ? <EmptyState small>Celebrations couldn&apos;t be loaded.</EmptyState> : celebrations.length === 0 ? (
              <EmptyState small>No birthdays or work anniversaries this week.</EmptyState>
            ) : (
              <ul className="grid gap-ds-sm">
                {celebrations.map((item) => (
                  <PersonRow
                    key={`${item.person}-${item.day}`}
                    id={item.person}
                    detail={`${item.label} · ${formatReadableDay(item.day)}`}
                    tag={item.day === today ? <Badge>Today</Badge> : undefined}
                  />
                ))}
              </ul>
            )}
          </OverviewCard>
        </section>
      </div>
    </AppShell>
  );
}

function PeopleSkeleton() {
  return (
    <div className="grid gap-ds-sm" aria-hidden>
      {[0, 1, 2].map((key) => (
        <div key={key} className="flex items-center gap-ds-sm">
          <div className="size-ds-control animate-pulse rounded-ds-full bg-ds-fill-secondary motion-reduce:animate-none" />
          <SkeletonBar className="flex-1" />
        </div>
      ))}
    </div>
  );
}
