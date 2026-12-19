"use client";

import { Info } from "lucide-react";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { SegmentBar, type Segment } from "@/components/overview/segment-bar";
import {
  ANNUAL_BALANCE_TYPES,
  ANNUAL_LEAVE_DAYS,
  CARRY_OVER_MAX_DAYS,
  COMP_OFF_EARNED_DAYS,
  SICK_LEAVE_DAYS,
  LEAVE_APPROVER,
  formatLeaveDays,
  leaveDaysInYear,
  personName,
} from "@/lib/overview";
import { personAvatar } from "@/lib/seed";
import type { LeaveRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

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
            "pointer-events-none absolute z-10 grid w-max max-w-[min(var(--spacing-ds-screen-xs),calc(100vw-var(--spacing-ds-xl)))] gap-ds-xxs whitespace-normal rounded-ds-lg bg-ds-bg-container px-ds-sm py-ds-xs text-left normal-case tracking-normal shadow-ds-secondary",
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

export function LeaveBalanceCard({ leave, today, isError, className }: { className?: string; leave: LeaveRequest[]; today: string; isError?: boolean }) {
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

  const sickLeft = Math.max(0, SICK_LEAVE_DAYS - daysOf(leave.filter((request) => request.type === "Sick leave" && request.status === "Approved")));
  const compOffLeft = COMP_OFF_EARNED_DAYS;
  const types: Segment[] = [
    {
      key: "annual",
      value: left,
      tone: "strong",
      figure: String(left),
      name: "Annual",
      tip: (
        <>
          <span className="flex flex-wrap items-center gap-x-ds-xxs">
            {daysLabel(used)} used, {daysLabel(pending)} waiting for
            <span className="inline-flex items-center gap-ds-xxs">
              <Avatar name={approver} src={personAvatar(LEAVE_APPROVER)} size="sm" decorative />
              <span className="font-ds-strong text-ds-text">{approver}</span>
            </span>
          </span>
          {pendingRequests.map((request) => (
            <span key={request.id}>Pending: {formatLeaveDays(request.from, request.to)}, {request.type.toLowerCase()}</span>
          ))}
          <span>Up to {daysLabel(CARRY_OVER_MAX_DAYS)} carry over to {nextYear}</span>
        </>
      ),
    },
    {
      key: "sick",
      value: sickLeft,
      tone: "soft",
      figure: String(sickLeft),
      name: "Sick",
      tip: (
        <>
          <span>{SICK_LEAVE_DAYS} paid sick days each year</span>
        </>
      ),
    },
    {
      key: "comp",
      value: compOffLeft,
      tone: "muted",
      figure: String(compOffLeft),
      name: "Comp off",
      tip: (
        <>
          <span>Earned from overtime this year</span>
        </>
      ),
    },
  ];

  return (
    <Card className={cn("flex min-w-0 flex-col gap-ds-base p-ds-lg fit:min-h-0 fit:gap-ds-xxs fit:p-ds-sm roomy:gap-ds-xs roomy:p-ds-base", className)}>
      <h2 className="flex items-center gap-ds-xxs whitespace-nowrap text-ds-sm fit:text-ds-xs font-ds-strong uppercase tracking-wide text-ds-text-secondary">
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

      <div className="grid gap-ds-xxs fit:gap-0">
        <p className="flex items-baseline gap-ds-xs font-ds-strong tabular-nums text-ds-text">
          {isError ? <span className="text-ds-h1">–</span> : <><span className="text-ds-h1 fit:text-ds-h3 roomy:text-ds-h2">{left}</span><span className="text-ds-h3 fit:text-ds-base">{left === 1 ? "day" : "days"} left</span></>}
        </p>
        <p className="text-ds-base text-ds-text-secondary fit:text-ds-sm">{isError ? "Data unavailable" : `of ${ANNUAL_LEAVE_DAYS} annual days in ${year}`}</p>
      </div>

      {isError ? null : (
        <SegmentBar label="Days left by leave type" segments={types} />
      )}
    </Card>
  );
}
