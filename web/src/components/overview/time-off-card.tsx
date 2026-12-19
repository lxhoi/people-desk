"use client";

import { CalendarPlus, PartyPopper, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { CardLink, OverviewCard } from "@/components/overview/card-parts";
import { PeopleTip } from "@/components/overview/kpi";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { HOLIDAYS, personName } from "@/lib/overview";
import { CURRENT_USER_ID, canApproveLeave, teamOf } from "@/lib/permissions";
import { personAvatar } from "@/lib/seed";
import { absencesOn, currentOrNextWorkday, isWorkday } from "@/lib/team-overview";
import { addLocalDays, weekStartKey } from "@/lib/timesheet";
import type { AppState } from "@/lib/types";
import { cn } from "@/lib/utils";

/*
 * Time off and holidays as a calendar heat map: one row per week, darker when more people are off.
 * Who is off, or the holiday, is written under the date in the day itself, so there is no separate list.
 */

/** Share of the team that must be in before a day counts as short-staffed. */
const LOW_COVER = 0.75;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Lines under a date; more people than this become "+2". */
const NAME_LINES = 2;

const asDate = (day: string) => new Date(`${day}T12:00:00`);
const shortDay = (day: string) => asDate(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const fullDay = (day: string) => asDate(day).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const holidayOn = (day: string) => HOLIDAYS.find((holiday) => holiday.from <= day && holiday.to >= day);

/** One hue, light to dark: 1, 2, then 3 or more people off. */
const LEVELS = ["bg-ds-primary-border text-ds-text", "bg-ds-primary-hover text-ds-text", "bg-ds-primary text-ds-bg-container"];

/* A day is its own size container: names need 4rem of width, and a second line of people needs 4rem of height. */
const ONE_NAME = "hidden min-w-0 @min-[4rem]:line-clamp-2 [@container(min-width:4rem)_and_(max-height:4rem)]:line-clamp-1!";
const WHEN_TALL = "[@container(max-height:4rem)]:hidden";
const WHEN_LOW = "hidden shrink-0 font-ds-strong [@container(max-height:4rem)]:block";

function DayCell({ day, column, first, today, off, low }: { day: string; column: number; first: boolean; today: string; off: ReturnType<typeof absencesOn>; low: boolean }) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const holiday = holidayOn(day);
  const workday = isWorkday(day);
  // One line per person; on weekends and holidays nobody counts as off.
  const people = workday && !holiday ? off.filter((request, index) => off.findIndex((item) => item.person === request.person) === index) : [];
  const shown = people.length > NAME_LINES ? people.slice(0, NAME_LINES - 1) : people;
  const name = (id: string) => (id === CURRENT_USER_ID ? "You" : personName(id));
  const number = first || asDate(day).getDate() === 1 ? shortDay(day) : String(asDate(day).getDate());
  const cell = cn(
    "absolute inset-0 grid grid-cols-1 content-start [container-type:size] gap-ds-xxs overflow-hidden rounded-ds-sm p-ds-xxs text-left text-ds-xs fit:gap-0",
    holiday
      ? "bg-ds-success-bg text-ds-green-8"
      : people.length
        ? LEVELS[Math.min(people.length, LEVELS.length) - 1]
        : workday
          ? "bg-ds-fill-tertiary text-ds-text-secondary"
          : "text-ds-text-tertiary",
  );
  const date = (
    <span className="flex items-center justify-between gap-ds-xxs">
      <span className={cn("whitespace-nowrap tabular-nums", day === today && "font-ds-strong underline underline-offset-2")}>{number}</span>
      {low ? <TriangleAlert aria-hidden className="size-ds-sm shrink-0" /> : null}
    </span>
  );
  const box = "relative h-ds-menu-collapsed p-0 fit:h-auto";
  if (!holiday && !people.length) {
    return <td className={box}><span className={cell} aria-current={day === today ? "date" : undefined}>{date}</span></td>;
  }
  return (
    <td className={box} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={`${fullDay(day)}: ${holiday ? holiday.name : `${people.map((request) => name(request.person)).join(", ")} off${low ? ", short-staffed" : ""}`}`}
        aria-describedby={open ? tipId : undefined}
        aria-current={day === today ? "date" : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
        className={cn(cell, "cursor-default outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ds-primary")}
      >
        {date}
        {holiday ? (
          <span className="flex min-w-0 items-start gap-ds-xxs font-ds-strong">
            <PartyPopper aria-hidden className="size-ds-control-xs shrink-0" />
            <span className={ONE_NAME}>{holiday.name}</span>
          </span>
        ) : null}
        {shown.map((request, index) => (
          <span key={request.person} className={cn("flex min-w-0 gap-ds-xxs", people.length > 1 ? "items-center" : "items-start", index > 0 && WHEN_TALL)}>
            <Avatar name={personName(request.person)} src={personAvatar(request.person)} size="sm" decorative className="size-ds-control-xs shrink-0" />
            <span className={people.length > 1 ? "hidden min-w-0 truncate @min-[4rem]:block" : ONE_NAME}>{name(request.person)}</span>
            {index === 0 && people.length > 1 ? <span className={WHEN_LOW}>+{people.length - 1}</span> : null}
          </span>
        ))}
        {people.length > shown.length ? <span className={cn("whitespace-nowrap", WHEN_TALL)}>+{people.length - shown.length}</span> : null}
      </button>
      {open ? (
        <span
          role="tooltip"
          id={tipId}
          className={cn(
            "pointer-events-none absolute bottom-full z-20 mb-ds-xxs grid w-max max-w-ds-sidebar gap-ds-xxs whitespace-normal rounded-ds-lg bg-ds-bg-container px-ds-sm py-ds-xs text-left text-ds-sm text-ds-text-secondary shadow-ds-secondary",
            column < 3 ? "left-0" : column > 3 ? "right-0" : "left-1/2 -translate-x-1/2",
          )}
        >
          <span className="font-ds-strong text-ds-text">{fullDay(day)}</span>
          {holiday ? holiday.name : <PeopleTip people={people.map((request) => ({ id: request.person, detail: `${request.type}${request.status === "Pending" ? " (pending)" : ""}` }))} />}
          {low ? <span className="text-ds-gold-9">Short-staffed</span> : null}
        </span>
      ) : null}
    </td>
  );
}

export function TimeOffCard({ state, today, title, weeks, className }: { state: AppState; today: string; title: string; /** Calendar rows, starting with the week of the next workday. From the third on, they are left out on low windows. */ weeks: number; className?: string }) {
  const { leave, role } = state;
  const manages = canApproveLeave(role);
  const team = teamOf(role, state.projects);
  const start = weekStartKey(currentOrNextWorkday(today));
  const rows = Array.from({ length: weeks }, (_, week) => Array.from({ length: 7 }, (_, index) => addLocalDays(start, week * 7 + index)));
  const offOn = (day: string) => absencesOn(day, leave).filter((request) => request.person === CURRENT_USER_ID || team.has(request.person));
  const isLow = (day: string) => {
    if (!manages || !team.size || day < today || !isWorkday(day) || holidayOn(day)) return false;
    const away = new Set(offOn(day).map((request) => request.person).filter((id) => team.has(id)));
    return 1 - away.size / team.size <= LOW_COVER;
  };

  let requestDay = addLocalDays(today, 1);
  while (!isWorkday(requestDay)) requestDay = addLocalDays(requestDay, 1);

  return (
    <OverviewCard
      title={title}
      scroll={false}
      className={className}
      action={
        <span className="flex items-center">
          {manages ? null : (
            <Button asChild variant="ghost" size="icon">
              <Link href={`/leave?day=${requestDay}`} aria-label="Request time off" title="Request time off">
                <CalendarPlus aria-hidden className="size-ds-control-xs" />
              </Link>
            </Button>
          )}
          <CardLink href="/leave" label={manages ? "Team leave" : "Leave calendar"} />
        </span>
      }
    >
      <div className="flex-1 fit:min-h-0">
        <table className="h-full w-full table-fixed border-separate border-spacing-ds-xxs" aria-label={`People off per day from ${shortDay(start)}`}>
          <thead>
            <tr className="h-px">
              {WEEKDAYS.map((name, index) => <th key={name} scope="col" className={cn("p-0 text-left text-ds-xs font-normal text-ds-text-secondary", index > 4 && "w-ds-control-sm")}>{name}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((week, index) => (
              <tr key={week[0]} className={index > 1 ? "fit:hidden roomy:table-row" : undefined}>
                {week.map((day, column) => <DayCell key={day} day={day} column={column} first={index === 0 && column === 0} today={today} off={offOn(day)} low={isLow(day)} />)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </OverviewCard>
  );
}
