"use client";

import { CalendarPlus, PartyPopper } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { CardLink, OverviewCard } from "@/components/overview/card-parts";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { HOLIDAYS, personName, workdaysBetween } from "@/lib/overview";
import { CURRENT_USER_ID, canApproveLeave, teamOf } from "@/lib/permissions";
import { personAvatar } from "@/lib/seed";
import { absencesOn, isWorkday } from "@/lib/team-overview";
import { addLocalDays, weekStartKey } from "@/lib/timesheet";
import type { AppState } from "@/lib/types";
import { cn } from "@/lib/utils";

/*
 * Time off and holidays as a calendar heat map: one row per week. Grey when someone else is off, darker
 * with more people; light purple when you are off; green on holidays.
 * A day shows the photos of who is off, slightly overlapped; hovering or focusing it lists them with their names.
 */

/** Share of the team that must be in before a day counts as short-staffed. */
const LOW_COVER = 0.75;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Photos in a day; the people after these become a "+2" circle. */
const MAX_PHOTOS = 3;

const asDate = (day: string) => new Date(`${day}T12:00:00`);
const shortDay = (day: string) => asDate(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const fullDay = (day: string) => asDate(day).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const holidayOn = (day: string) => HOLIDAYS.find((holiday) => holiday.from <= day && holiday.to >= day);

/** Greys, light to dark: 1, 2, then 3 or more people off. colorText stays above 9:1 on all of them. */
const LEVELS = ["bg-ds-fill-secondary", "bg-ds-border", "bg-ds-text-placeholder"];

/** A photo, or the "+2" after them: round, ringed, and slightly over the one before. */
const PHOTO = "-ml-ds-xs size-ds-control-xs shrink-0 ring-1 ring-ds-bg-container first:ml-0 @sm:-ml-ds-xxs";

function DayCell({ day, column, first, today, off, low }: { day: string; column: number; first: boolean; today: string; off: ReturnType<typeof absencesOn>; low: boolean }) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const holiday = holidayOn(day);
  const workday = isWorkday(day);
  // One entry per person. Weekend days inside a longer leave are not days off; a leave that is only on the weekend is.
  const away = holiday ? [] : off.filter((request) => workday || workdaysBetween(request.from, request.to) === 0);
  const people = away.filter((request, index) => away.findIndex((item) => item.person === request.person) === index);
  const mine = people.some((request) => request.person === CURRENT_USER_ID);
  const shown = people.slice(0, MAX_PHOTOS);
  const name = (id: string) => (id === CURRENT_USER_ID ? "You" : personName(id));
  // The month is left out when the photos need the room.
  const number = people.length < MAX_PHOTOS && (first || asDate(day).getDate() === 1) ? shortDay(day) : String(asDate(day).getDate());
  const cell = cn(
    "absolute inset-0 flex flex-col items-center justify-center overflow-hidden rounded-ds-sm text-ds-xs @sm:flex-row @sm:justify-between @sm:px-ds-xxs",
    holiday
      ? "bg-ds-success-border text-ds-text"
      : mine
        ? "bg-ds-primary-border text-ds-text"
        : people.length
          ? cn(LEVELS[Math.min(people.length, LEVELS.length) - 1], "text-ds-text")
          : workday
            ? "text-ds-text-secondary ring-1 ring-inset ring-ds-border-secondary"
            : "text-ds-text-secondary",
    // Weekend columns only have room for the date; the tooltip has the rest.
    !workday && "@sm:justify-center @sm:px-0",
  );
  const date = (
    <span className={cn("whitespace-nowrap tabular-nums", day === today && "font-ds-strong underline underline-offset-2", low && "rounded-ds-sm bg-ds-warning-bg font-ds-strong text-ds-gold-9")}>
      {number}
    </span>
  );
  // The fourth circle only fits at the small size.
  const photo = cn(PHOTO, people.length <= MAX_PHOTOS && "@lg:size-ds-md");
  const box = "relative h-ds-xxl p-0 @sm:h-ds-control-lg fit:h-auto";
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
        {holiday ? <PartyPopper aria-hidden className="size-ds-control-xs shrink-0 text-ds-green-8" /> : null}
        {shown.length && workday ? (
          <span className="flex shrink-0 items-center">
            {shown.map((request) => (
              <Avatar key={request.person} name={personName(request.person)} src={personAvatar(request.person)} size="sm" decorative className={photo} />
            ))}
            {people.length > shown.length ? (
              <span className={cn(photo, "flex items-center justify-center rounded-ds-full bg-ds-bg-layout tabular-nums text-ds-text")}>+{people.length - shown.length}</span>
            ) : null}
          </span>
        ) : null}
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
          {holiday ? holiday.name : people.map((request) => (
            <span key={request.person} className="flex items-center gap-ds-xs">
              <Avatar name={personName(request.person)} src={personAvatar(request.person)} size="sm" decorative />
              <span className="min-w-0 flex-1 truncate text-ds-text">{name(request.person)}</span>
              <span className="whitespace-nowrap text-ds-xs">{request.type}{request.status === "Pending" ? " (pending)" : ""}</span>
            </span>
          ))}
          {low ? <span className="text-ds-gold-9">Short-staffed</span> : null}
        </span>
      ) : null}
    </td>
  );
}

export function TimeOffCard({ state, today, title, weeks, className }: { state: AppState; today: string; title: string; /** Calendar rows, starting with this week. The last one is left out on low windows. */ weeks: number; className?: string }) {
  const { leave, role } = state;
  const manages = canApproveLeave(role);
  const team = teamOf(role, state.projects);
  const start = weekStartKey(today);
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
              <tr key={week[0]} className={weeks > 1 && index === weeks - 1 ? "fit:hidden roomy:table-row" : undefined}>
                {week.map((day, column) => <DayCell key={day} day={day} column={column} first={index === 0 && column === 0} today={today} off={offOn(day)} low={isLow(day)} />)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </OverviewCard>
  );
}
