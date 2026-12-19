"use client";

import { Info } from "lucide-react";
import Link from "next/link";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  ANNUAL_BALANCE_TYPES,
  ANNUAL_LEAVE_DAYS,
  CARRY_OVER_MAX_DAYS,
  LEAVE_APPROVER,
  formatLeaveDays,
  leaveDaysInYear,
  personName,
} from "@/lib/overview";
import type { LeaveRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

type SegmentKind = "used" | "pending" | "left";

const SEGMENT_FILL: Record<SegmentKind, string> = {
  used: "bg-ds-primary",
  pending: "bg-ds-primary-bg",
  left: "bg-ds-fill-secondary",
};

/** Diagonal stripes for "pending", built from DS colors only. */
const PENDING_STRIPES = {
  backgroundImage:
    "repeating-linear-gradient(135deg, var(--color-ds-primary-border) 0 var(--spacing-ds-xxs), transparent var(--spacing-ds-xxs) var(--spacing-ds-xs))",
};

const daysLabel = (days: number) => `${days} ${days === 1 ? "day" : "days"}`;

/** A small popover shown on hover or keyboard focus of its trigger. */
function HoverTip({ label, content, children, className, style, align = "center", side = "above" }: {
  label: string;
  style?: CSSProperties;
  content: ReactNode;
  children: ReactNode;
  className?: string;
  align?: "center" | "start";
  /** "below" for triggers near the top of the page. */
  side?: "above" | "below";
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span
      className={cn("relative", className)}
      style={style}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
        className="flex size-full items-center justify-center rounded-ds-sm outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
      >
        {children}
      </button>
      {open ? (
        <span
          role="tooltip"
          id={id}
          className={cn(
            "pointer-events-none absolute z-10 grid w-max max-w-ds-screen-xs gap-ds-xxs rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-left normal-case tracking-normal shadow-ds-secondary",
            align === "center" ? "left-1/2 -translate-x-1/2" : "left-0",
            side === "above" ? "bottom-full mb-ds-xs" : "top-full mt-ds-xs",
          )}
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}

function TipLine({ strong, children }: { strong?: boolean; children: ReactNode }) {
  return <span className={cn(strong ? "text-ds-base font-ds-strong text-ds-text" : "text-ds-sm font-normal text-ds-text-secondary")}>{children}</span>;
}

function LegendItem({ kind, label, value }: { kind: SegmentKind; label: string; value: string }) {
  return (
    <li className="flex items-center justify-between gap-ds-xs @[14rem]/leave:grid @[14rem]/leave:justify-start @[14rem]/leave:gap-ds-xxs">
      <span className="flex items-center gap-ds-xxs text-ds-sm text-ds-text-secondary">
        <span
          aria-hidden
          className={cn("size-ds-xs shrink-0 rounded-ds-full", SEGMENT_FILL[kind], kind === "left" && "bg-ds-text-tertiary")}
          style={kind === "pending" ? { ...PENDING_STRIPES, boxShadow: "inset 0 0 0 1px var(--color-ds-primary-border)" } : undefined}
        />
        {label}
      </span>
      <span className="whitespace-nowrap text-ds-base font-ds-strong tabular-nums text-ds-text">{value}</span>
    </li>
  );
}

export function LeaveBalanceCard({ leave, today, isError }: { leave: LeaveRequest[]; today: string; isError?: boolean }) {
  const year = today.slice(0, 4);
  const nextYear = String(Number(year) + 1);

  const fromAnnual = leave.filter((request) => ANNUAL_BALANCE_TYPES.includes(request.type));
  const usedRequests = fromAnnual.filter((request) => request.status === "Approved" && leaveDaysInYear(request, year) > 0);
  const pendingRequests = fromAnnual.filter((request) => request.status === "Pending" && leaveDaysInYear(request, year) > 0);
  const daysOf = (requests: LeaveRequest[]) => requests.reduce((sum, request) => sum + leaveDaysInYear(request, year), 0);
  const used = Math.min(ANNUAL_LEAVE_DAYS, daysOf(usedRequests));
  const pending = Math.min(ANNUAL_LEAVE_DAYS - used, daysOf(pendingRequests));
  const left = ANNUAL_LEAVE_DAYS - used - pending;
  const approver = personName(LEAVE_APPROVER);

  const segments: { kind: SegmentKind; days: number; tip: ReactNode; label: string }[] = [
    {
      kind: "used",
      days: used,
      label: `Used: ${daysLabel(used)}`,
      tip: (
        <>
          <TipLine strong>{daysLabel(used)} used</TipLine>
          {usedRequests.map((request) => (
            <TipLine key={request.id}>{formatLeaveDays(request.from, request.to)}, {request.type.toLowerCase()}</TipLine>
          ))}
        </>
      ),
    },
    {
      kind: "pending",
      days: pending,
      label: `Pending approval: ${daysLabel(pending)}`,
      tip: (
        <>
          <TipLine strong>{daysLabel(pending)} pending</TipLine>
          {pendingRequests.map((request) => (
            <TipLine key={request.id}>{formatLeaveDays(request.from, request.to)}, {request.type.toLowerCase()}</TipLine>
          ))}
          <TipLine>Waiting for {approver} to approve</TipLine>
        </>
      ),
    },
    {
      kind: "left",
      days: left,
      label: `Left: ${daysLabel(left)}`,
      tip: (
        <>
          <TipLine strong>{daysLabel(left)} left</TipLine>
          <TipLine>Up to {daysLabel(CARRY_OVER_MAX_DAYS)} carry over to {nextYear}</TipLine>
        </>
      ),
    },
  ];

  return (
    <Card className="@container/leave flex flex-col gap-ds-base p-ds-lg">
      <div className="flex flex-wrap items-center justify-between gap-ds-xs">
        <h2 className="flex items-center gap-ds-xxs whitespace-nowrap text-ds-sm font-ds-strong uppercase tracking-wide text-ds-text-secondary">
          Leave balance
          <HoverTip
            label="How leave balance is calculated"
            align="start"
            side="below"
            className="inline-flex size-ds-md"
            content={
              <>
                <TipLine strong>How it is calculated</TipLine>
                <TipLine>You get {ANNUAL_LEAVE_DAYS} annual days each year. Approved and pending annual or personal leave is taken from them. Pending days come back if a request is rejected.</TipLine>
                <TipLine>Up to {CARRY_OVER_MAX_DAYS} unused days carry over to {nextYear}. The rest expire on 31 Dec.</TipLine>
              </>
            }
          >
            <Info aria-hidden className="size-ds-sm text-ds-text-secondary" />
          </HoverTip>
        </h2>
        <Button asChild variant="secondary" size="sm" className="shrink-0">
          <Link href={`/leave?day=${today}`}>Request leave</Link>
        </Button>
      </div>

      <div className="grid gap-ds-xxs">
        <p className="flex items-baseline gap-ds-xs font-ds-strong tabular-nums text-ds-text">
          {isError ? <span className="text-ds-h1">–</span> : <><span className="text-ds-h1">{left}</span><span className="text-ds-h3">{left === 1 ? "day" : "days"} left</span></>}
        </p>
        <p className="text-ds-base text-ds-text-secondary">{isError ? "Data unavailable" : `of ${ANNUAL_LEAVE_DAYS} annual days in ${year}`}</p>
      </div>

      {isError ? null : (
        <div className="grid gap-ds-sm">
          <div className="flex h-ds-xs gap-ds-xxs">
            {segments
              .filter((segment) => segment.days > 0)
              .map((segment) => (
                <HoverTip
                  key={segment.kind}
                  label={segment.label}
                  content={segment.tip}
                  className="flex min-w-ds-xs"
                  style={{ flexGrow: segment.days, flexBasis: 0 }}
                >
                  <span
                    aria-hidden
                    className={cn("h-full w-full rounded-ds-full", SEGMENT_FILL[segment.kind])}
                    style={segment.kind === "pending" ? PENDING_STRIPES : undefined}
                  />
                </HoverTip>
              ))}
          </div>
          <ul className="grid gap-ds-xxs @[14rem]/leave:grid-cols-3 @[14rem]/leave:gap-ds-sm" aria-label="Annual leave breakdown">
            <LegendItem kind="used" label="Used" value={daysLabel(used)} />
            <LegendItem kind="pending" label="Pending" value={daysLabel(pending)} />
            <LegendItem kind="left" label="Left" value={daysLabel(left)} />
          </ul>
        </div>
      )}
    </Card>
  );
}
