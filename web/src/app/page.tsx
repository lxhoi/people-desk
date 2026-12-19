"use client";

import { Check, ChevronDown, Plus, RotateCcw, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";
import { AppShell, HeaderUtilities, QuickSearch } from "@/components/app-shell";
import { CardLink, EmptyState, OverviewCard, PeopleSkeleton } from "@/components/overview/card-parts";
import { ApprovalsCard, CompanyFeedCard, ThingsToDoCard, UpcomingTimeOffCard } from "@/components/overview/employee-cards";
import { HoverCard, Kpi, MissingDaysNote, PeopleTip, PersonRow, ProjectBudgetRow, compactHours, smoothPath, type Trend } from "@/components/overview/kpi";
import { LeaveBalanceCard } from "@/components/overview/leave-balance-card";
import { SegmentBar } from "@/components/overview/segment-bar";
import {
  HiringCard,
  InterviewsCard,
  InvoicesCard,
  StartingSoonCard,
  TeamHoursKpi,
  TeamProjectsCard,
  TeamTodayCard,
  TimeOffCalendarCard,
  TimesheetsOnTimeKpi,
} from "@/components/overview/team-cards";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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

type Period = "this" | "last";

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
              "inline-flex h-full items-center gap-ds-xxs rounded-ds-full pl-ds-sm text-ds-base outline-none fit:text-ds-sm transition-colors hover:bg-ds-fill-secondary focus-visible:ring-2 focus-visible:ring-ds-primary",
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

  const filters = (
    <div className="flex flex-wrap items-center gap-ds-xs fit:shrink-0 fit:flex-nowrap" role="group" aria-label="Filters">
      <FilterChip label="Period" value={period} defaultValue="this" options={periodOptions} onChange={setPeriod} />
      <FilterChip label="Project" value={project} defaultValue="all" options={projectOptions} onChange={setProject} />
      {filtersChanged ? (
        <Button variant="ghost" size="icon" aria-label="Reset filters" title="Reset filters" onClick={resetFilters}>
          <RotateCcw aria-hidden className="size-ds-control-xs" />
        </Button>
      ) : null}
    </div>
  );
  const hoursKpi = (
    <Kpi
      title={period === "this" ? "Hours logged this week" : "Hours logged last week"}
      value={formatDurationHours(weekSeconds)}
      trend={change === null ? null : hoursTrend}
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
    </Kpi>
  );
  const teamMembersKpi = (
    <Kpi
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
    <OverviewCard className="lg:col-span-2" scroll={false} title="Hours logged per day" action={<CardLink href="/time" label="Open timesheet" />}>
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
          currentLabel={period === "this" ? "This week" : "Last week"}
          previousLabel="Week before"
          today={today}
        />
      )}
    </OverviewCard>
  );
  const topProjects = (
    <OverviewCard className="lg:col-span-2" title={period === "this" ? "Your projects this week" : "Your projects last week"} action={<CardLink href="/reports?scope=personal" label="View report" />}>
      {projectTotals.length === 0 ? (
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
  );
  const leaveBalance = <LeaveBalanceCard leave={myLeave} today={today} />;

  const people = role === "admin" ? Object.keys(PEOPLE) : [...teamOf(role, state.projects)];
  const everyone = new Set([...people, CURRENT_USER_ID]);
  const inFilter = (entry: { project: string }) => projectIds.has(entry.project) && (project === "all" || entry.project === project);
  const teamEntries = teamWeekEntries(state, everyone, weekStart, today).filter(inFilter);
  const teamPrevious = teamWeekEntries(state, everyone, addLocalDays(weekStart, -7), today).filter((entry) => inFilter(entry) && entry.day <= addLocalDays(elapsedEnd, -7));
  const shownDays = days.filter((day) => day <= elapsedEnd);
  const teamHoursKpi = (
    <TeamHoursKpi
      title={`${role === "admin" ? "Company" : "Team"} hours ${period === "this" ? "this week" : "last week"}`}
      entries={teamEntries}
      previous={teamPrevious}
      projects={projects}
      days={shownDays}
    />
  );

  /*
   * Layout grid: 12 columns. The cards take 9 (three card columns of 3), the panel on the right takes 3.
   * Cards run top to bottom in order of importance for each role; what is personal sits in the panel with the feed.
   */
  let cards: ReactNode;
  let panel: ReactNode;
  let rows = "fit:grid-rows-3";
  if (loading || isError) {
    const body = isError && !loading ? <EmptyState small>This couldn&apos;t be loaded.</EmptyState> : <PeopleSkeleton />;
    cards = [0, 1, 2].map((key) => (
      <Fragment key={key}>
        <OverviewCard className="lg:col-span-2">{body}</OverviewCard>
        <OverviewCard>{body}</OverviewCard>
      </Fragment>
    ));
    panel = <OverviewCard className="lg:col-span-3 fit:flex-1">{body}</OverviewCard>;
  } else if (role === "admin") {
    rows = "fit:grid-rows-4";
    cards = (
      <>
        <ApprovalsCard state={state} today={today} className="lg:col-span-2" />
        {teamMembersKpi}
        <HiringCard state={state} className="lg:col-span-2" />
        <TimesheetsOnTimeKpi teamSize={teamSize} today={today} />
        <InvoicesCard state={state} today={today} className="lg:col-span-2" />
        {teamHoursKpi}
        <TimeOffCalendarCard state={state} people={people} today={today} title="Company time off, next 2 weeks" className="lg:col-span-2" />
        <StartingSoonCard today={today} />
      </>
    );
  } else if (role === "manager") {
    cards = (
      <>
        <ApprovalsCard state={state} today={today} className="lg:col-span-2" />
        <TeamTodayCard state={state} team={people} entries={teamWeekEntries(state, everyone, weekStartKey(addLocalDays(today, -1)), today)} today={today} />
        <TimeOffCalendarCard state={state} people={people} today={today} title="Team time off, next 2 weeks" className="lg:col-span-2" />
        {teamHoursKpi}
        <TeamProjectsCard entries={teamEntries} projects={projects} className="lg:col-span-2" />
        <InterviewsCard state={state} />
      </>
    );
  } else {
    cards = (
      <>
        <ThingsToDoCard state={state} today={today} className="lg:col-span-2" />
        {hoursKpi}
        {hoursChart}
        <UpcomingTimeOffCard state={state} today={today} className="lg:row-span-2" />
        {topProjects}
      </>
    );
  }
  if (!panel) {
    panel =
      role === "employee" ? (
        <>
          {leaveBalance}
          <CompanyFeedCard role={role} today={today} className="lg:col-span-2 fit:flex-1" />
        </>
      ) : (
        <>
          <ThingsToDoCard state={state} today={today} className="fit:flex-1" />
          {hoursKpi}
          {leaveBalance}
          <CompanyFeedCard role={role} today={today} className="lg:col-span-3 fit:flex-1" />
        </>
      );
  }

  return (
    <AppShell pageTitle="Overview" plainHeader fitWindow>
      <div className="grid grid-cols-1 gap-ds-lg fit:h-full fit:grid-cols-12 fit:grid-rows-[auto_minmax(0,1fr)] fit:gap-ds-sm fit:py-ds-sm roomy:gap-ds-base roomy:py-ds-base">
        <div className="grid min-w-0 grid-cols-1 gap-ds-sm pt-ds-lg fit:col-span-9 fit:pt-0">
          <header className="flex flex-wrap items-center justify-between gap-ds-base fit:flex-nowrap">
            <div className="min-w-0 fit:flex-1">
              <h1 className="text-ds-h3 font-ds-strong text-ds-text fit:truncate fit:text-ds-lg">{greeting}, {DEMO_USER.name}</h1>
              <p className="text-ds-base text-ds-text-secondary fit:truncate fit:text-ds-sm">Your week at {DEMO_COMPANY.name}, {formatWeekRange(weekStart, weekEnd)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-ds-sm fit:shrink-0 fit:flex-nowrap">
              {filters}
              <QuickSearch />
              <HeaderUtilities />
            </div>
          </header>
          {isError ? (
            <div role="alert" className="flex flex-wrap items-center gap-ds-xs rounded-ds-lg border border-ds-error-border bg-ds-error-bg px-ds-base py-ds-xs">
              <TriangleAlert aria-hidden className="size-ds-base text-ds-red-7" />
              <p className="flex-1 text-ds-base text-ds-text">We couldn&apos;t load your dashboard. Check your connection, then try again.</p>
              <Button variant="ghost" size="sm" onClick={() => void refetch()}>Try again</Button>
            </div>
          ) : null}
        </div>

        <Fragment key={role}>
          <section aria-label="Dashboard" className={cn("grid min-w-0 grid-cols-1 gap-ds-base lg:grid-cols-3 fit:col-span-9 fit:min-h-0 fit:gap-ds-sm roomy:gap-ds-base", rows)}>
            {cards}
          </section>
          {/* One surface: inside it the cards lose their own border and are split by lines. Tooltips stay within its width. */}
          <aside
            aria-label="Your own work and company feed"
            className={cn(
              "grid min-w-0 grid-cols-1 gap-ds-base lg:grid-cols-3",
              "fit:col-span-3 fit:col-start-10 fit:row-span-2 fit:row-start-1 fit:flex fit:min-h-0 fit:flex-col fit:gap-0 fit:rounded-ds-xl fit:border fit:border-ds-border fit:bg-ds-bg-container",
              "fit:*:rounded-none fit:*:border-0 fit:*:bg-transparent fit:[&>*+*]:border-t fit:[&_[role=tooltip]]:max-w-ds-sidebar",
            )}
          >
            {panel}
          </aside>
        </Fragment>
      </div>
    </AppShell>
  );
}
