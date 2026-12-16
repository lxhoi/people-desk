"use client";

import { ArrowDown, ArrowUp, Info, Play, Plus, RotateCcw, TriangleAlert, User } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { DEMO_COMPANY, DEMO_USER } from "@/lib/demo-identity";
import {
  ANNUAL_LEAVE_DAYS,
  CELEBRATIONS,
  NEW_MEMBERS,
  formatReadableDay,
  formatWeekRange,
  formatWeekdayLabel,
  inRange,
  leaveDaysInYear,
  personName,
  sumSeconds,
  workDays,
} from "@/lib/overview";
import { CURRENT_USER_ID, isProjectInScope } from "@/lib/permissions";
import { useAppState, useIsHydrated } from "@/lib/queries";
import { PEOPLE } from "@/lib/seed";
import { addLocalDays, localDayKey, weekStartKey } from "@/lib/timesheet";
import { DAILY_TIME_TARGET_SECONDS, cn, formatDurationHours, initials } from "@/lib/utils";

type Scope = "me" | "team";
type Period = "this" | "last";

/* ---------- Small building blocks, mirroring the DS components used in Figma ---------- */

function OverviewCard({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn("flex flex-col", className)}>
      {title ? (
        <div className="flex min-h-ds-xxl items-center justify-between gap-ds-base border-b border-ds-border-secondary px-ds-lg">
          <h2 className="text-ds-lg font-ds-strong text-ds-text">{title}</h2>
          {action}
        </div>
      ) : null}
      <div className="flex flex-1 flex-col gap-ds-sm p-ds-lg">{children}</div>
    </Card>
  );
}

function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-ds-base text-ds-primary-text-active hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary rounded-ds-sm">
      {children}
    </Link>
  );
}

function ProgressLine({ value, label, info }: { value: number; label: string; info?: string }) {
  const percent = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className="flex flex-1 items-center gap-ds-xs">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        className="h-ds-xs flex-1 overflow-hidden rounded-ds-full bg-ds-fill-secondary"
      >
        <div className="h-full rounded-ds-full bg-ds-primary" style={{ width: `${percent}%` }} />
      </div>
      {info ? <span className="min-w-ds-xxl text-right text-ds-base tabular-nums text-ds-text">{info}</span> : null}
    </div>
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
      <span aria-hidden className="flex size-ds-control shrink-0 items-center justify-center rounded-ds-full bg-ds-primary-bg text-ds-sm text-ds-primary-text-active">
        {initials(name) || <User className="size-ds-control-xs" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-ds-base font-ds-strong text-ds-text">{name}</p>
        <p className="truncate text-ds-base text-ds-text-secondary">{detail}</p>
      </div>
      {tag}
    </li>
  );
}

function Kpi({ title, hint, value, trend, caption }: { title: string; hint: string; value: string; trend: ReactNode; caption: string }) {
  return (
    <Card className="flex flex-col gap-ds-sm p-ds-lg">
      <div className="grid gap-ds-xxs">
        <p className="flex items-center gap-ds-xxs text-ds-base text-ds-text-secondary">
          {title}
          <span title={hint} aria-label={hint} className="inline-flex text-ds-text-secondary">
            <Info aria-hidden className="size-ds-control-xs" />
          </span>
        </p>
        <p className="text-ds-h3 text-ds-text tabular-nums">{value}</p>
      </div>
      <div className="flex items-center gap-ds-xs">
        {trend}
        <span className="text-ds-base text-ds-text-secondary">{caption}</span>
      </div>
    </Card>
  );
}

/* ---------- Page ---------- */

export default function OverviewPage() {
  const hydrated = useIsHydrated();
  const { data: state, isError, refetch } = useAppState();
  const [scope, setScope] = useState<Scope>("me");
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
      (scope === "me" ? entry.person === CURRENT_USER_ID : true),
  );
  const weekEntries = scopedEntries.filter((entry) => inRange(entry.day, weekStart, weekEnd));
  // Compare with the same number of elapsed days in the week before.
  const elapsedEnd = period === "this" ? today : weekEnd;
  const previousEntries = scopedEntries.filter((entry) =>
    inRange(entry.day, addLocalDays(weekStart, -7), addLocalDays(elapsedEnd, -7)),
  );
  const weekSeconds = sumSeconds(weekEntries);
  const previousSeconds = sumSeconds(previousEntries);
  const change = previousSeconds > 0 ? Math.round(((weekSeconds - previousSeconds) / previousSeconds) * 100) : null;

  const year = today.slice(0, 4);
  const myLeave = state.leave.filter((request) => request.person === CURRENT_USER_ID);
  const usedLeave = myLeave
    .filter((request) => request.status === "Approved" && request.type === "Annual leave")
    .reduce((sum, request) => sum + leaveDaysInYear(request, year), 0);
  const pendingLeave = myLeave.filter((request) => request.status === "Pending").length;
  const teamSize = Object.keys(PEOPLE).length;
  const joinedRecently = NEW_MEMBERS.filter((member) => member.joined >= addLocalDays(today, -30) && member.joined <= today);

  const hoursByDay = days.map((day) => ({ day, seconds: sumSeconds(weekEntries.filter((entry) => entry.day === day)) }));
  const projectTotals = projects
    .map((p) => ({ id: p.id, name: p.name, seconds: sumSeconds(weekEntries.filter((entry) => entry.project === p.id)) }))
    .filter((p) => p.seconds > 0)
    .sort((left, right) => right.seconds - left.seconds)
    .slice(0, 3);
  const topSeconds = projectTotals[0]?.seconds ?? 0;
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

  const trendBadge =
    change === null ? (
      <Badge variant="muted">0%</Badge>
    ) : change >= 0 ? (
      <Badge variant="success" className="gap-ds-xxs"><ArrowUp aria-hidden className="size-ds-sm" />{change}%</Badge>
    ) : (
      <Badge variant="warning" className="gap-ds-xxs"><ArrowDown aria-hidden className="size-ds-sm" />{Math.abs(change)}%</Badge>
    );

  return (
    <AppShell>
      <div className="grid gap-ds-lg">
        <header className="grid gap-ds-xs">
          <div className="flex flex-wrap items-end justify-between gap-ds-base">
            <div>
              <h1 className="text-ds-h2 font-ds-strong text-ds-text">Overview</h1>
              <p className="text-ds-base text-ds-text-secondary">
                Hello, {DEMO_USER.name}. Here is how your week is going at {DEMO_COMPANY.name}.
              </p>
            </div>
            <Button asChild>
              <Link href="/time"><Play aria-hidden className="size-ds-control-xs" />Track time</Link>
            </Button>
          </div>
          <div role="tablist" aria-label="Overview scope" className="flex gap-ds-xl border-b border-ds-border-secondary">
            {([["me", "My overview"], ["team", "Team"]] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={scope === value}
                onClick={() => setScope(value)}
                className={cn(
                  "-mb-px min-h-ds-control-lg border-b-(length:--ds-line-width-bold) text-ds-base outline-none focus-visible:ring-2 focus-visible:ring-ds-primary",
                  scope === value ? "border-ds-primary text-ds-primary-text-active" : "border-transparent text-ds-text hover:text-ds-primary-text-active",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        {isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-ds-xs rounded-ds-lg border border-ds-error-border bg-ds-error-bg px-ds-base py-ds-xs">
            <TriangleAlert aria-hidden className="size-ds-base text-ds-red-7" />
            <p className="flex-1 text-ds-base text-ds-text">We couldn&apos;t load your dashboard. Check your connection, then try again.</p>
            <Button variant="ghost" size="sm" onClick={() => void refetch()}>Try again</Button>
          </div>
        ) : null}

        <section aria-label="Key figures" className="grid gap-ds-base lg:grid-cols-3">
          {loading ? (
            [0, 1, 2].map((key) => (
              <Card key={key} className="grid gap-ds-sm p-ds-lg">
                <SkeletonBar className="w-2/5" />
                <SkeletonBar className="h-ds-control w-3/5" />
                <SkeletonBar />
              </Card>
            ))
          ) : (
            <>
              <Kpi
                title={period === "this" ? "Hours logged this week" : "Hours logged last week"}
                hint={scope === "me" ? "Your hours in the selected week" : "Your team's hours in the selected week"}
                value={isError ? "–" : formatDurationHours(weekSeconds)}
                trend={isError ? null : trendBadge}
                caption={isError ? "Data unavailable" : change === null ? "Start tracking to see trends" : "vs. same time the week before"}
              />
              <Kpi
                title="Leave balance"
                hint={`${ANNUAL_LEAVE_DAYS} days of annual leave per year`}
                value={isError ? "–" : `${Math.max(0, ANNUAL_LEAVE_DAYS - usedLeave)} days`}
                trend={isError ? null : <Badge variant={pendingLeave ? "warning" : "muted"}>{pendingLeave} pending</Badge>}
                caption={isError ? "Data unavailable" : `Annual leave left in ${year}`}
              />
              <Kpi
                title="Team members"
                hint="People in your workspace"
                value={isError ? "–" : String(teamSize)}
                trend={isError ? null : <Badge variant={joinedRecently.length ? "success" : "muted"} className="gap-ds-xxs">{joinedRecently.length ? <ArrowUp aria-hidden className="size-ds-sm" /> : null}{joinedRecently.length}</Badge>}
                caption={isError ? "Data unavailable" : "joined in the last 30 days"}
              />
            </>
          )}
        </section>

        <Card className="flex flex-wrap items-center gap-ds-xs p-ds-sm">
          <Select aria-label="Period" value={period} onChange={(event) => setPeriod(event.target.value as Period)} className="w-ds-sidebar-sm">
            <option value="this">This week</option>
            <option value="last">Last week</option>
          </Select>
          <Select aria-label="Project" value={project} onChange={(event) => setProject(event.target.value)} className="w-ds-sidebar-sm">
            <option value="all">All projects</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <p className="flex-1 text-right text-ds-base text-ds-text-secondary">Showing results for {formatWeekRange(weekStart, weekEnd)}</p>
          <Button variant="ghost" onClick={resetFilters} disabled={!filtersChanged}>
            <RotateCcw aria-hidden className="size-ds-control-xs" />Reset
          </Button>
        </Card>

        <section aria-label="Time" className="grid gap-ds-base lg:grid-cols-[minmax(0,1fr)_var(--spacing-ds-screen-sm)]">
          <OverviewCard title="Hours logged per day" action={<CardLink href="/time">Open timesheet</CardLink>}>
            {loading ? (
              days.map((day) => <div key={day} className="flex gap-ds-base"><SkeletonBar className="w-ds-input-number" /><SkeletonBar className="flex-1" /></div>)
            ) : isError ? (
              <EmptyState small>Hours couldn&apos;t be loaded.</EmptyState>
            ) : weekSeconds === 0 ? (
              <EmptyState
                action={<Button asChild variant="secondary"><Link href="/time"><Plus aria-hidden className="size-ds-control-xs" />Log time manually</Link></Button>}
              >
                No time logged this week yet. Start a timer or add hours you already worked.
              </EmptyState>
            ) : (
              <ul className="grid gap-ds-sm">
                {hoursByDay.map(({ day, seconds }) => (
                  <li key={day} className="flex items-center gap-ds-base">
                    <span className={cn("w-ds-input-number text-ds-base text-ds-text", day === today && "font-ds-strong")}>
                      {formatWeekdayLabel(day)}{day === today ? <span className="sr-only"> (today)</span> : null}
                    </span>
                    <ProgressLine value={seconds / DAILY_TIME_TARGET_SECONDS} label={`${formatWeekdayLabel(day)}: ${formatDurationHours(seconds)} of 8h`} info={formatDurationHours(seconds)} />
                  </li>
                ))}
              </ul>
            )}
          </OverviewCard>

          <OverviewCard title={period === "this" ? "Top projects this week" : "Top projects last week"} action={<CardLink href="/reports?scope=personal">View report</CardLink>}>
            {loading ? (
              [0, 1, 2].map((key) => <div key={key} className="grid gap-ds-xs"><SkeletonBar /><SkeletonBar /></div>)
            ) : isError ? (
              <EmptyState small>Projects couldn&apos;t be loaded.</EmptyState>
            ) : projectTotals.length === 0 ? (
              <EmptyState>Your projects appear here once you log time on them.</EmptyState>
            ) : (
              <ol className="grid gap-ds-sm">
                {projectTotals.map((p) => (
                  <li key={p.id} className="grid gap-ds-xxs">
                    <div className="flex items-center gap-ds-xs">
                      <span className="flex-1 truncate text-ds-base text-ds-text">{p.name}</span>
                      <span className="text-ds-base font-ds-strong tabular-nums text-ds-text">{formatDurationHours(p.seconds)}</span>
                    </div>
                    <ProgressLine value={topSeconds ? p.seconds / topSeconds : 0} label={`${p.name}: ${formatDurationHours(p.seconds)}`} />
                  </li>
                ))}
              </ol>
            )}
          </OverviewCard>
        </section>

        <section aria-label="People" className="grid gap-ds-base lg:grid-cols-3">
          <OverviewCard title="Who is off this week" action={<CardLink href="/leave">Leave calendar</CardLink>}>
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

          <OverviewCard title="Welcome new members" action={<CardLink href="/projects">View team</CardLink>}>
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

          <OverviewCard title="Celebrations" action={<CardLink href="/leave">View calendar</CardLink>}>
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
