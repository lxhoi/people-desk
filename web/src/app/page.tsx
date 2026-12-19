"use client";

import { Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AppShell, HeaderUtilities } from "@/components/app-shell";
import { CardLink, EmptyState, OverviewCard, PeopleSkeleton } from "@/components/overview/card-parts";
import { ApprovalsCard, CompanyFeedCard, ThingsToDoCard } from "@/components/overview/employee-cards";
import { HoverCard, Kpi, MissingDaysNote, PeopleTip, PersonRow, ProjectBudgetRow, compactHours, smoothPath, type Trend } from "@/components/overview/kpi";
import { TimeOffCard } from "@/components/overview/time-off-card";
import { LeaveBalanceCard } from "@/components/overview/leave-balance-card";
import { SegmentBar } from "@/components/overview/segment-bar";
import {
  HiringCard,
  InterviewsCard,
  InvoicesCard,
  TeamHoursKpi,
  TeamProjectsCard,
  TeamTodayCard,
} from "@/components/overview/team-cards";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DEMO_COMPANY, DEMO_USER } from "@/lib/demo-identity";
import {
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
import { CURRENT_USER_ID, isProjectInScope, teamOf } from "@/lib/permissions";
import { useAppState, useIsHydrated } from "@/lib/queries";
import { PEOPLE, personAvatar } from "@/lib/seed";
import { teamWeekEntries } from "@/lib/team-overview";
import { addLocalDays, localDayKey, weekStartKey } from "@/lib/timesheet";
import { cn, formatDurationHours } from "@/lib/utils";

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
    <div className="flex flex-1 flex-col gap-ds-base fit:min-h-0 fit:gap-ds-xs">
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
      <div className="flex flex-1 gap-ds-xs fit:min-h-0">
        <div className="flex min-h-ds-steps-desc flex-col justify-between pb-ds-lg fit:min-h-0 text-right text-ds-sm tabular-nums text-ds-text-secondary" aria-hidden>
          {ticks.map((tick) => (
            <span key={tick} className="-my-ds-xs">{tick}h</span>
          ))}
        </div>
        <div className="flex flex-1 flex-col">
          <div className="relative min-h-ds-steps-desc flex-1 fit:min-h-0">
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
                        className="pointer-events-none absolute left-1/2 z-10 grid -translate-x-1/2 -translate-y-full gap-ds-xxs whitespace-nowrap rounded-ds-lg bg-ds-bg-container px-ds-sm py-ds-xs text-left shadow-ds-secondary"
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

/**
 * Where each card sits. `lg` fills three columns on windows that scroll; `fit` places the card on four columns when
 * the dashboard fills the window. Rows with figures are as tall as their content, the others share the height left.
 * Keys follow the order of importance, which is also the reading order.
 */
const LAYOUTS: Record<"employee" | "manager" | "admin", { rows: string; place: Record<string, string> }> = {
  employee: {
    rows: "fit:grid-rows-[auto_minmax(0,2fr)_minmax(0,5fr)_minmax(0,5fr)]",
    place: {
      tasks: "lg:col-span-2 fit:col-start-1 fit:row-span-2 fit:row-start-1",
      hours: "fit:col-start-3 fit:row-start-1",
      leave: "fit:col-start-4 fit:row-start-1",
      chart: "lg:col-span-2 fit:col-start-1 fit:row-start-3",
      timeOff: "lg:col-span-3 fit:col-span-2 fit:col-start-3 fit:row-span-2 fit:row-start-2",
      projects: "lg:col-span-3 fit:col-span-2 fit:col-start-1 fit:row-start-4",
      feed: "lg:col-span-3 fit:col-span-2 fit:col-start-3 fit:row-start-4",
    },
  },
  manager: {
    rows: "fit:grid-rows-[auto_minmax(0,1fr)_minmax(0,3fr)_minmax(0,3fr)_minmax(0,1fr)_auto]",
    place: {
      approvals: "lg:col-span-2 fit:col-start-1 fit:row-span-2 fit:row-start-1",
      teamToday: "fit:col-start-3 fit:row-span-2 fit:row-start-5",
      teamHours: "fit:col-start-3 fit:row-start-1",
      timeOff: "lg:col-span-2 fit:col-start-1 fit:row-span-2 fit:row-start-3",
      projects: "lg:col-span-2 fit:col-span-1 fit:col-start-3 fit:row-span-3 fit:row-start-2",
      interviews: "fit:col-start-4 fit:row-span-2 fit:row-start-2",
      tasks: "fit:col-span-2 fit:col-start-1 fit:row-span-2 fit:row-start-5",
      hours: "fit:col-start-4 fit:row-start-1",
      leave: "fit:col-start-4 fit:row-start-6",
      feed: "lg:col-span-3 fit:col-span-1 fit:col-start-4 fit:row-span-2 fit:row-start-4",
    },
  },
  admin: {
    rows: "fit:grid-rows-[auto_minmax(0,1fr)_minmax(0,3fr)]",
    place: {
      approvals: "lg:col-span-2 fit:col-start-1 fit:row-span-2 fit:row-start-1",
      members: "fit:col-start-3 fit:row-start-1",
      teamHours: "fit:col-start-4 fit:row-start-1",
      hiring: "lg:col-span-2 fit:col-start-1 fit:row-start-3",
      invoices: "fit:col-start-3 fit:row-span-2 fit:row-start-2",
      feed: "lg:col-span-2 fit:col-span-1 fit:col-start-4 fit:row-span-2 fit:row-start-2",
    },
  },
};

export default function OverviewPage() {
  const hydrated = useIsHydrated();
  const { data: state, isError, refetch } = useAppState();
  const role = state.role;
  const today = localDayKey();
  const weekStart = weekStartKey(today);
  const weekEnd = addLocalDays(weekStart, 6);
  const days = workDays(weekStart);
  const projects = state.projects.filter((p) => !p.deleted && isProjectInScope(role, p));
  const projectIds = new Set(projects.map((p) => p.id));

  const scopedEntries = state.entries.filter(
    (entry) =>
      projectIds.has(entry.project) &&
      entry.person === CURRENT_USER_ID,
  );
  const weekEntries = scopedEntries.filter((entry) => inRange(entry.day, weekStart, weekEnd));
  // Compare with the same number of elapsed days in the week before.
  const previousEntries = scopedEntries.filter((entry) =>
    inRange(entry.day, addLocalDays(weekStart, -7), addLocalDays(today, -7)),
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
  const hoursByDay = days.map((day) => (day > today ? null : secondsOn(day)));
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

  const loading = !hydrated;
  const hour = hydrated ? new Date().getHours() : 12;
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const hoursTrend: Trend =
    change === null || change === 0
      ? { direction: "flat", text: "0%" }
      : { direction: change > 0 ? "up" : "down", text: `${Math.abs(change)}%` };
  const layout = LAYOUTS[role === "admin" || role === "manager" ? role : "employee"];
  const { place } = layout;
  const hoursKpi = (
    <Kpi
      className={place.hours}
      title="Hours logged this week"
      value={formatDurationHours(weekSeconds)}
      trend={change === null ? null : hoursTrend}
      note={missingDays.length ? <MissingDaysNote days={missingDays} /> : null}
      caption={change === null ? "Start tracking to see trends" : "vs last week"}
      series={hoursSeries}
      seriesLabel="Hours logged each day of the week"
      pointLabels={hoursPointLabels}
      badge={
        overSeconds > 0 ? (
          <Badge variant="warning" className="shrink-0 font-ds-strong tabular-nums" title={`Over the ${WEEKLY_TARGET_HOURS}h weekly target`}>
            +{formatDurationHours(overSeconds)} over
          </Badge>
        ) : null
      }
    >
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
    </Kpi>
  );
  const teamMembersKpi = (
    <Kpi
      className={place.members}
      title="Team members"
      value={String(teamSize)}
      series={teamSeries}
      seriesLabel="Team size over the last 8 weeks"
      pointLabels={teamPointLabels}
    >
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
    </Kpi>
  );
  const hoursChart = (
    <OverviewCard className={place.chart} scroll={false} title="Hours logged per day" action={<CardLink href="/time" label="Open timesheet" />}>
      {weekSeconds === 0 && previousHoursByDay.every((seconds) => seconds === 0) ? (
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
          currentLabel="This week"
          previousLabel="Week before"
          today={today}
        />
      )}
    </OverviewCard>
  );
  const topProjects = (
    <OverviewCard className={place.projects} title="Your projects this week" action={<CardLink href="/reports?scope=personal" label="View report" />}>
      {projectTotals.length === 0 ? (
        <EmptyState>Your projects appear here once you log time on them.</EmptyState>
      ) : (
        <ol className="grid grid-cols-1 gap-ds-base">
          {projectTotals.map((p) => (
            <ProjectBudgetRow key={p.id} name={p.name} seconds={p.seconds} budget={p.budget} total={weekSeconds} scale={projectScale} />
          ))}
          {projectTotals.length === 1 ? (
            <li className="text-ds-base text-ds-text-tertiary">No other projects logged</li>
          ) : null}
        </ol>
      )}
    </OverviewCard>
  );
  const leaveBalance = <LeaveBalanceCard className={place.leave} leave={myLeave} today={today} />;

  const people = role === "admin" ? Object.keys(PEOPLE) : [...teamOf(role, state.projects)];
  const everyone = new Set([...people, CURRENT_USER_ID]);
  const inProjectScope = (entry: { project: string }) => projectIds.has(entry.project);
  const teamEntries = teamWeekEntries(state, everyone, weekStart, today).filter(inProjectScope);
  const teamPrevious = teamWeekEntries(state, everyone, addLocalDays(weekStart, -7), today).filter((entry) => inProjectScope(entry) && entry.day <= addLocalDays(today, -7));
  const shownDays = days.filter((day) => day <= today);
  const teamHoursKpi = (
    <TeamHoursKpi
      className={place.teamHours}
      title={role === "admin" ? "Company hours this week" : "Team hours this week"}
      entries={teamEntries}
      previous={teamPrevious}
      projects={projects}
      days={shownDays}
    />
  );

  let cards: ReactNode;
  if (loading || isError) {
    const body = isError && !loading ? <EmptyState small>This couldn&apos;t be loaded.</EmptyState> : <PeopleSkeleton />;
    cards = Object.entries(place).map(([key, className]) => <OverviewCard key={key} className={className}>{body}</OverviewCard>);
  } else if (role === "admin") {
    // Company work only, as Hoi set it: needs action, headcount, billable hours, hiring, invoices, feed.
    cards = (
      <>
        <ApprovalsCard state={state} today={today} className={place.approvals} />
        {teamMembersKpi}
        {teamHoursKpi}
        <HiringCard state={state} className={place.hiring} />
        <InvoicesCard state={state} today={today} className={place.invoices} />
        <CompanyFeedCard role={role} today={today} className={place.feed} />
      </>
    );
  } else if (role === "manager") {
    cards = (
      <>
        <ApprovalsCard state={state} today={today} className={place.approvals} />
        <TeamTodayCard state={state} team={people} entries={teamWeekEntries(state, everyone, weekStartKey(addLocalDays(today, -1)), today)} today={today} className={place.teamToday} />
        {teamHoursKpi}
        <TimeOffCard state={state} today={today} title="Team time off & holidays" weeks={5} className={place.timeOff} />
        <TeamProjectsCard entries={teamEntries} projects={projects} className={place.projects} />
        <InterviewsCard state={state} className={place.interviews} />
        <ThingsToDoCard state={state} today={today} className={place.tasks} />
        {hoursKpi}
        {leaveBalance}
        <CompanyFeedCard role={role} today={today} className={place.feed} />
      </>
    );
  } else {
    cards = (
      <>
        <ThingsToDoCard state={state} today={today} className={place.tasks} />
        {hoursKpi}
        {leaveBalance}
        {hoursChart}
        <TimeOffCard state={state} today={today} title="Time off & holidays" weeks={6} className={place.timeOff} />
        {topProjects}
        <CompanyFeedCard role={role} today={today} className={place.feed} />
      </>
    );
  }

  return (
    <AppShell pageTitle="Overview" fitWindow>
      <div className="grid grid-cols-1 gap-ds-lg fit:h-full fit:grid-rows-[auto_minmax(0,1fr)] fit:gap-ds-sm fit:pb-ds-sm roomy:gap-ds-base roomy:pb-ds-base">
        <div className="grid min-w-0 grid-cols-1 gap-ds-sm">
          <header className="-mx-ds-base flex flex-wrap items-center justify-between gap-ds-base border-b border-ds-border-secondary bg-ds-bg-container px-ds-base py-ds-sm lg:pl-[var(--shell-inset,var(--spacing-ds-base))] fit:flex-nowrap">
            <div className="min-w-0 flex-1">
              <h1 className="font-ds-strong text-ds-text fit:truncate">{greeting}, {DEMO_USER.name}</h1>
              <p className="text-ds-base text-ds-text-secondary fit:truncate fit:text-ds-sm">Your week at {DEMO_COMPANY.name}, {formatWeekRange(weekStart, weekEnd)}</p>
            </div>
            <HeaderUtilities />
          </header>
          {isError ? (
            <div role="alert" className="flex flex-wrap items-center gap-ds-xs rounded-ds-lg bg-ds-error-bg px-ds-base py-ds-xs">
              <TriangleAlert aria-hidden className="size-ds-base text-ds-red-7" />
              <p className="flex-1 text-ds-base text-ds-text">We couldn&apos;t load your dashboard. Check your connection, then try again.</p>
              <Button variant="ghost" size="sm" onClick={() => void refetch()}>Try again</Button>
            </div>
          ) : null}
        </div>

        {/* Tooltips stay narrow enough for the cards at the window's edge. */}
        <section
          key={role}
          aria-label="Dashboard"
          className={cn(
            "grid min-w-0 grid-cols-1 gap-ds-base lg:grid-cols-3 fit:min-h-0 fit:grid-cols-4 fit:gap-ds-sm roomy:gap-ds-base fit:[&_[role=tooltip]]:max-w-ds-sidebar",
            layout.rows,
          )}
        >
          {cards}
        </section>
      </div>
    </AppShell>
  );
}
