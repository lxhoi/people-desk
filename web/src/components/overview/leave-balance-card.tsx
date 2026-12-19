"use client";

import { ChevronDown, Clock, Info } from "lucide-react";
import Link from "next/link";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  ANNUAL_BALANCE_TYPES,
  ANNUAL_LEAVE_DAYS,
  CARRY_OVER_MAX_DAYS,
  COMP_OFF_EARNED_DAYS,
  LEAVE_APPROVER,
  SICK_LEAVE_DAYS,
  formatLeaveDays,
  leaveDaysInYear,
  personName,
} from "@/lib/overview";
import { addLocalDays } from "@/lib/timesheet";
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

/** The thin bar under a leave type: used, pending and left as three parts. */
function MiniBar({ used, pending = 0, total, label }: { used: number; pending?: number; total: number; label: string }) {
  const left = Math.max(0, total - used - pending);
  return (
    <div role="img" aria-label={label} className="flex h-ds-xxs w-full gap-ds-xxs overflow-hidden rounded-ds-full">
      {used > 0 ? <span className={cn("rounded-ds-full", SEGMENT_FILL.used)} style={{ flexGrow: used }} /> : null}
      {pending > 0 ? <span className={cn("rounded-ds-full", SEGMENT_FILL.pending)} style={{ flexGrow: pending, ...PENDING_STRIPES }} /> : null}
      {left > 0 || total === 0 ? <span className={cn("rounded-ds-full", SEGMENT_FILL.left)} style={{ flexGrow: left || 1 }} /> : null}
    </div>
  );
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

function OtherLeaveRow({ name, value, detail, bar }: { name: string; value: string; detail: string; bar: ReactNode }) {
  return (
    <li className="grid gap-ds-xxs">
      <div className="flex items-baseline gap-ds-xs">
        <span className="flex-1 text-ds-base text-ds-text">{name}</span>
        <span className="text-ds-base font-ds-strong tabular-nums text-ds-text">{value}</span>
        <span className="text-ds-sm text-ds-text-secondary">{detail}</span>
      </div>
      {bar}
    </li>
  );
}

export function LeaveBalanceCard({ leave, today, isError }: { leave: LeaveRequest[]; today: string; isError?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const year = today.slice(0, 4);
  const nextYear = String(Number(year) + 1);
  const yearEnd = `${year}-12-31`;

  const fromAnnual = leave.filter((request) => ANNUAL_BALANCE_TYPES.includes(request.type));
  const usedRequests = fromAnnual.filter((request) => request.status === "Approved" && leaveDaysInYear(request, year) > 0);
  const pendingRequests = fromAnnual.filter((request) => request.status === "Pending" && leaveDaysInYear(request, year) > 0);
  const daysOf = (requests: LeaveRequest[]) => requests.reduce((sum, request) => sum + leaveDaysInYear(request, year), 0);
  const used = Math.min(ANNUAL_LEAVE_DAYS, daysOf(usedRequests));
  const pending = Math.min(ANNUAL_LEAVE_DAYS - used, daysOf(pendingRequests));
  const left = ANNUAL_LEAVE_DAYS - used - pending;

  // Days to the end of the year, counting today.
  let daysToYearEnd = 0;
  for (let day = today; day <= yearEnd && daysToYearEnd <= 30; day = addLocalDays(day, 1)) daysToYearEnd += 1;
  const expiring = Math.max(0, left - CARRY_OVER_MAX_DAYS);
  const showExpiry = !isError && daysToYearEnd < 30 && expiring > 0;

  const sickUsed = Math.min(
    SICK_LEAVE_DAYS,
    daysOf(leave.filter((request) => request.type === "Sick leave" && request.status === "Approved")),
  );
  const unpaidTaken = daysOf(leave.filter((request) => request.type === "Unpaid leave" && request.status === "Approved"));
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

      {showExpiry ? (
        <p className="flex items-start gap-ds-xs rounded-ds-base bg-ds-warning-bg px-ds-sm py-ds-xs text-ds-base text-ds-gold-9">
          <Clock aria-hidden className="mt-ds-xxs size-ds-sm shrink-0 text-ds-warning" />
          <span>{daysLabel(expiring)} expire on 31 Dec. Max {CARRY_OVER_MAX_DAYS} carry over to {nextYear}.</span>
        </p>
      ) : null}

      {isError ? null : (
        <div className="mt-auto grid gap-ds-sm border-t border-ds-border-secondary pt-ds-sm">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => setExpanded((value) => !value)}
            className="inline-flex items-center gap-ds-xxs justify-self-start rounded-ds-sm text-ds-base text-ds-text-secondary outline-none hover:text-ds-text focus-visible:ring-2 focus-visible:ring-ds-primary"
          >
            Other leave types
            <ChevronDown aria-hidden className={cn("size-ds-sm transition-transform motion-reduce:transition-none", expanded && "rotate-180")} />
          </button>
          {expanded ? (
            <div id={panelId} className="grid gap-ds-sm">
              <ul className="grid gap-ds-sm">
                <OtherLeaveRow
                  name="Sick leave"
                  detail="left"
                  value={`${SICK_LEAVE_DAYS - sickUsed}/${SICK_LEAVE_DAYS}`}
                  bar={<MiniBar used={sickUsed} total={SICK_LEAVE_DAYS} label={`Sick leave: ${SICK_LEAVE_DAYS - sickUsed} of ${SICK_LEAVE_DAYS} days left`} />}
                />
                <OtherLeaveRow
                  name="Comp off"
                  detail="earned"
                  value={daysLabel(COMP_OFF_EARNED_DAYS)}
                  bar={<MiniBar used={0} total={COMP_OFF_EARNED_DAYS} label={`Comp off: ${COMP_OFF_EARNED_DAYS} days earned, none used`} />}
                />
                <OtherLeaveRow
                  name="Unpaid"
                  detail="taken, no limit"
                  value={daysLabel(unpaidTaken)}
                  bar={<MiniBar used={0} total={0} label={`Unpaid leave: no limit, ${unpaidTaken} days taken`} />}
                />
              </ul>
              <Link
                href="/leave"
                className="justify-self-start rounded-ds-sm text-ds-base text-ds-primary-text-active hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
              >
                View history
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}
