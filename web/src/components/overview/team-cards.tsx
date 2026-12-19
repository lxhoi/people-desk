"use client";

import { BriefcaseBusiness, PartyPopper, ReceiptText, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CardLink, EmptyState, OverviewCard } from "@/components/overview/card-parts";
import { IconDisc, PersonAvatar } from "@/components/overview/employee-cards";
import { compactHours, Kpi, PeopleTip, PersonRow, ProjectBudgetRow, type Trend } from "@/components/overview/kpi";
import { SegmentBar } from "@/components/overview/segment-bar";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HOLIDAYS, WORKING_FROM_HOME_TODAY, formatLeaveDays, formatWeekdayLabel, personName, sumSeconds } from "@/lib/overview";
import { canSeeMoney, isInterviewer } from "@/lib/permissions";
import {
  STARTING_SOON,
  TEAM_WEEKLY_PROJECT_BUDGET_HOURS,
  TIMESHEETS_LATE,
  TIMESHEETS_ON_TIME,
  absencesOn,
  currentOrNextWorkday,
  interviewTime,
  invoicesToIssue,
  isWorkday,
  lastFinishedWorkday,
  stillOnboarding,
  type TeamEntry,
} from "@/lib/team-overview";
import { addLocalDays, weekStartKey } from "@/lib/timesheet";
import type { AppState, CandidateApplication, Project, TimeEntry } from "@/lib/types";
import { cn, formatDurationHours } from "@/lib/utils";

/* Cards of the Manager and Admin / HR Overview. */

const weekdayDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const shortDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const money = (amount: number) => `$${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

function SubHeading({ children }: { children: ReactNode }) {
  return <h3 className="text-ds-sm font-ds-strong text-ds-text-secondary">{children}</h3>;
}

/* ---------- Manager: the team today ---------- */

export function TeamTodayCard({ state, team, entries, today, className }: { state: AppState; team: string[]; entries: TeamEntry[]; today: string; className?: string }) {
  const day = currentOrNextWorkday(today);
  const absences = absencesOn(day, state.leave).filter((request) => team.includes(request.person));
  const offIds = new Set(absences.map((request) => request.person));
  const home = WORKING_FROM_HOME_TODAY.filter((id) => team.includes(id) && !offIds.has(id));
  const office = team.filter((id) => !offIds.has(id) && !home.includes(id));
  const checkDay = lastFinishedWorkday(today);
  const excused = new Set(absencesOn(checkDay, state.leave).map((request) => request.person));
  const notLogged = team.filter((id) => !excused.has(id) && !entries.some((entry) => entry.person === id && entry.day === checkDay));

  return (
    <OverviewCard className={className} title={day === today ? "Team today" : `Team on ${weekdayDay(day)}`} action={<CardLink href="/projects" label="Open projects" />} scroll={false}>
      <SegmentBar
        label="Where the team is"
        segments={[
          { key: "office", value: office.length, tone: "strong", figure: String(office.length), name: "In office", tip: <PeopleTip people={office.map((id) => ({ id }))} /> },
          { key: "wfh", value: home.length, tone: "soft", figure: String(home.length), name: "WFH", tip: <PeopleTip people={home.map((id) => ({ id }))} /> },
          { key: "off", value: offIds.size, tone: "muted", figure: String(offIds.size), name: "Off", tip: <PeopleTip people={absences.map((request) => ({ id: request.person, detail: request.type }))} /> },
        ]}
      />
      <div className="flex flex-col gap-ds-sm fit:flex-1 fit:gap-ds-xs fit-scroll">
      {absences.length ? (
        <>
          <SubHeading>Off</SubHeading>
          <ul className="grid grid-cols-1 gap-ds-sm fit:gap-ds-xs">
            {absences.map((request) => (
              <PersonRow key={request.id} id={request.person} detail={`${request.type}, ${formatLeaveDays(request.from, request.to)}`} tag={request.status === "Pending" ? <Badge variant="warning">Pending</Badge> : undefined} />
            ))}
          </ul>
        </>
      ) : null}
      <SubHeading>No time logged for {weekdayDay(checkDay)}</SubHeading>
      {notLogged.length === 0 ? (
        <p className="text-ds-base text-ds-text-secondary">Everyone has logged their time.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-ds-sm fit:gap-ds-xs">
          {notLogged.map((id) => (
            <li key={id} className="flex items-center gap-ds-sm">
              <PersonAvatar id={id} />
              <span className="min-w-0 truncate text-ds-base text-ds-text">{personName(id)}</span>
            </li>
          ))}
        </ul>
      )}
      </div>
    </OverviewCard>
  );
}

/* ---------- Manager and Admin / HR: who is off in the next two weeks ---------- */

/** Below this share of people available, a day is marked as short-staffed. */
const LOW_COVER = 0.75;

export function TimeOffCalendarCard({ state, people, today, title, className }: { state: AppState; people: string[]; today: string; title: string; className?: string }) {
  const first = currentOrNextWorkday(today);
  const days = Array.from({ length: 14 }, (_, index) => addLocalDays(first, index)).filter(isWorkday);
  const last = days[days.length - 1];
  const holidayOn = (day: string) => HOLIDAYS.find((holiday) => holiday.from <= day && holiday.to >= day);
  const offByDay = new Map(days.map((day) => [day, absencesOn(day, state.leave).filter((request) => people.includes(request.person))]));
  const rows = people.filter((id) => days.some((day) => offByDay.get(day)?.some((request) => request.person === id)));
  const freeOn = (day: string) => people.length - new Set(offByDay.get(day)?.map((request) => request.person)).size;
  const isLow = (day: string) => !holidayOn(day) && freeOn(day) / people.length <= LOW_COVER;
  const lowDays = days.filter(isLow);
  // Holidays in the calendar, then the next one after it.
  const byDate = [...HOLIDAYS].sort((left, right) => left.from.localeCompare(right.from));
  const holidays = [...byDate.filter((holiday) => holiday.to >= first && holiday.from <= last), ...byDate.filter((holiday) => holiday.from > last).slice(0, 1)];

  return (
    <OverviewCard title={title} className={className} action={<CardLink href="/leave" label="Open leave requests" />}>
      <div className="relative shrink-0 overflow-x-auto rounded-ds-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary" tabIndex={0} role="region" aria-label={title}>
        <table className="w-full min-w-ds-screen-sm table-fixed fit:min-w-ds-modal-dialog border-separate border-spacing-x-ds-xxs border-spacing-y-ds-xs fit:border-spacing-y-ds-xxs text-ds-sm">
          <thead>
            <tr>
              <th scope="col" className="w-ds-steps-desc text-left align-bottom font-normal text-ds-text-secondary">Person</th>
              {days.map((day) => (
                <th key={day} scope="col" className={cn("text-center font-normal text-ds-text-secondary", day === today && "font-ds-strong text-ds-text")}>
                  {formatWeekdayLabel(day).split(" ").map((part) => <span key={part} className="block">{part}</span>)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((id) => (
              <tr key={id}>
                <th scope="row" className="text-left font-normal">
                  <span className="flex items-center gap-ds-xs">
                    <PersonAvatar id={id} size="sm" />
                    <span className="truncate text-ds-base text-ds-text">{personName(id)}</span>
                  </span>
                </th>
                {days.map((day) => {
                  const request = offByDay.get(day)?.find((item) => item.person === id);
                  const holiday = holidayOn(day);
                  return (
                    <td key={day} className="p-0">
                      <span
                        title={holiday ? holiday.name : request ? `${request.type}${request.status === "Pending" ? " (pending)" : ""}` : undefined}
                        className={cn(
                          "flex h-ds-control items-center justify-center rounded-ds-base fit:h-ds-control-sm",
                          holiday
                            ? "bg-ds-success-bg"
                            : request?.status === "Pending"
                              ? "border border-dashed border-ds-primary bg-ds-bg-container text-ds-primary-text-active"
                              : request
                                ? "bg-ds-primary-bg-hover text-ds-text"
                                : "bg-ds-fill-quaternary",
                        )}
                      >
                        {holiday ? <span className="sr-only">{holiday.name}</span> : request ? (request.status === "Pending" ? "Asked" : "Off") : <span className="sr-only">Available</span>}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr>
              <th scope="row" className="text-left text-ds-base font-ds-strong text-ds-text">Available</th>
              {days.map((day) => {
                const holiday = holidayOn(day);
                if (holiday) {
                  return <td key={day} title={holiday.name} className="text-center text-ds-green-8"><PartyPopper aria-hidden className="mx-auto size-ds-base" /><span className="sr-only">{holiday.name}</span></td>;
                }
                const free = freeOn(day);
                const low = isLow(day);
                return (
                  <td key={day} className="text-center tabular-nums">
                    <span className={cn("inline-flex items-center gap-ds-xxs rounded-ds-base px-ds-xxs", low ? "bg-ds-warning-bg font-ds-strong text-ds-gold-9" : "text-ds-text-secondary")}>
                      {low ? <TriangleAlert aria-hidden className="size-ds-sm fit:hidden" /> : null}
                      {free}/{people.length}
                      {low ? <span className="sr-only"> short-staffed</span> : null}
                    </span>
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-ds-sm text-ds-text-secondary">
        {rows.length === 0 ? "Nobody has time off in these two weeks. " : rows.length < people.length ? "Everyone not listed is available. " : ""}
        {lowDays.length ? `Short-staffed: ${lowDays.map(shortDay).join(", ")}. ` : ""}
        {holidays.length ? `Holidays: ${holidays.map((holiday) => `${holiday.name} (${formatLeaveDays(holiday.from, holiday.to)})`).join(", ")}.` : ""}
      </p>
    </OverviewCard>
  );
}

/* ---------- Hours and projects ---------- */

export function TeamHoursKpi({ title, entries, previous, projects, days }: { title: string; entries: TeamEntry[]; previous: TeamEntry[]; projects: Project[]; days: string[] }) {
  const sum = (items: TeamEntry[]) => sumSeconds(items as TimeEntry[]);
  const billableIds = new Set(projects.filter((project) => project.billable !== false).map((project) => project.id));
  const total = sum(entries);
  const billable = sum(entries.filter((entry) => billableIds.has(entry.project)));
  const before = sum(previous);
  const change = before > 0 ? Math.round(((total - before) / before) * 100) : null;
  const trend: Trend | null = change === null ? null : change === 0 ? { direction: "flat", text: "0%" } : { direction: change > 0 ? "up" : "down", text: `${Math.abs(change)}%` };
  const series = days.map((day) => sum(entries.filter((entry) => entry.day === day)));
  const byProject = (isBillable: boolean) =>
    projects
      .filter((project) => billableIds.has(project.id) === isBillable)
      .map((project) => ({ project, seconds: sum(entries.filter((entry) => entry.project === project.id)) }))
      .filter((item) => item.seconds > 0)
      .map(({ project, seconds }) => <span key={project.id}>{project.name}: {formatDurationHours(seconds)}</span>);

  return (
    <Kpi
      title={title}
      value={compactHours(total)}
      trend={trend}
      caption={change === null ? "No hours the week before" : "vs the week before"}
      series={series}
      seriesLabel="Hours logged each day of the week"
      pointLabels={days.map((day, index) => `${formatWeekdayLabel(day)}: ${formatDurationHours(series[index])}`)}
      badge={total > 0 ? <Badge className="shrink-0 tabular-nums">{Math.round((billable / total) * 100)}% billable</Badge> : null}
    >
      <SegmentBar
        label="Billable and non-billable hours"
        segments={[
          { key: "billable", value: billable, tone: "strong", figure: compactHours(billable), name: "Billable", tip: <>{byProject(true)}</> },
          { key: "non-billable", value: total - billable, tone: "soft", figure: compactHours(total - billable), name: "Non-billable", tip: <>{byProject(false)}</> },
        ]}
      />
    </Kpi>
  );
}

/** Projects by hours, the ones over budget first. */
export function TeamProjectsCard({ entries, projects, className }: { entries: TeamEntry[]; projects: Project[]; className?: string }) {
  const total = sumSeconds(entries as TimeEntry[]);
  const rows = projects
    .map((project) => ({
      id: project.id,
      name: project.name,
      seconds: sumSeconds(entries.filter((entry) => entry.project === project.id) as TimeEntry[]),
      budget: (TEAM_WEEKLY_PROJECT_BUDGET_HOURS[project.id] ?? 0) * 3600,
    }))
    .filter((row) => row.seconds > 0)
    .sort((left, right) => Number(right.budget > 0 && right.seconds > right.budget) - Number(left.budget > 0 && left.seconds > left.budget) || right.seconds - left.seconds);
  const over = rows.filter((row) => row.budget > 0 && row.seconds > row.budget).length;
  const scale = Math.max(1, ...rows.map((row) => Math.max(row.seconds, row.budget))) * 1.05;
  return (
    <OverviewCard
      title="Project hours"
      className={className}
      badge={over ? <Badge variant="warning">{over} over<span className="fit:max-[1400px]:hidden">&nbsp;budget</span></Badge> : undefined}
      action={<CardLink href="/reports" label="View report" />}
    >
      {rows.length === 0 ? (
        <EmptyState small>No one has logged time for this week and project.</EmptyState>
      ) : (
        <ol className="grid grid-cols-1 gap-ds-base">
          {rows.slice(0, 4).map((row) => <ProjectBudgetRow key={row.id} name={row.name} seconds={row.seconds} budget={row.budget} total={total} scale={scale} />)}
        </ol>
      )}
    </OverviewCard>
  );
}

/* ---------- Manager: interviews ---------- */

export function InterviewsCard({ state, className }: { state: AppState; className?: string }) {
  const now = new Date();
  const mine = state.hiring.applications
    .filter((candidate) => {
      const interview = candidate.interviews[candidate.stage];
      return candidate.outcome === "active" && isInterviewer(interview?.interviewer) && interview?.status !== "Cancelled" && interview?.status !== "Completed";
    })
    .map((candidate) => ({ candidate, at: interviewTime(candidate) }))
    .sort((left, right) => (left.at ?? "9").localeCompare(right.at ?? "9"));
  const toEvaluate = mine.filter((item) => item.at && new Date(item.at) < now);
  const upcoming = mine.filter((item) => !toEvaluate.includes(item));
  const jobTitle = (candidate: CandidateApplication) => state.hiring.jobs.find((job) => job.id === candidate.job)?.title ?? "";
  const time = (at?: string) =>
    at ? new Date(at).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Waiting for the candidate to pick a time";

  const row = ({ candidate, at }: (typeof mine)[number], evaluate: boolean) => (
    <li key={candidate.id} className="flex items-center gap-ds-sm">
      <Avatar name={candidate.name} src={candidate.avatar} decorative />
      <div className="grid min-w-0 flex-1">
        <p className="truncate text-ds-base font-ds-strong text-ds-text">{candidate.name}</p>
        <p className="text-ds-sm text-ds-text-secondary">{jobTitle(candidate)}</p>
        <p className="text-ds-sm text-ds-text-secondary">{time(at)}</p>
      </div>
      {evaluate ? (
        <Button asChild variant="secondary" size="sm" className="shrink-0">
          <Link href={`/hiring?candidate=${candidate.id}`} aria-label={`Evaluate ${candidate.name}`}>Evaluate</Link>
        </Button>
      ) : null}
    </li>
  );

  return (
    <OverviewCard title="Interviews" className={className} action={<CardLink href="/hiring" label="Open hiring" />}>
      {mine.length === 0 ? <EmptyState small>No interviews are assigned to you right now.</EmptyState> : null}
      {toEvaluate.length ? (
        <>
          <SubHeading>Waiting for your evaluation</SubHeading>
          <ul className="grid grid-cols-1 gap-ds-sm fit:gap-ds-xs">{toEvaluate.map((item) => row(item, true))}</ul>
        </>
      ) : null}
      {upcoming.length ? (
        <>
          <SubHeading>Coming up</SubHeading>
          <ul className="grid grid-cols-1 gap-ds-sm fit:gap-ds-xs">{upcoming.map((item) => row(item, false))}</ul>
        </>
      ) : null}
    </OverviewCard>
  );
}

/* ---------- Admin / HR ---------- */

export function TimesheetsOnTimeKpi({ teamSize, today }: { teamSize: number; today: string }) {
  const rate = (count: number) => Math.round((count / teamSize) * 100);
  const onTime = TIMESHEETS_ON_TIME[TIMESHEETS_ON_TIME.length - 1];
  const change = rate(onTime) - rate(TIMESHEETS_ON_TIME[TIMESHEETS_ON_TIME.length - 2]);
  const lastWeek = addLocalDays(weekStartKey(today), -7);
  return (
    <Kpi
      title="Timesheets on time"
      value={`${rate(onTime)}%`}
      trend={{ direction: change > 0 ? "up" : change < 0 ? "down" : "flat", text: `${Math.abs(change)} pts` }}
      caption={`for ${formatLeaveDays(lastWeek, addLocalDays(lastWeek, 4))}`}
      series={TIMESHEETS_ON_TIME.map(rate)}
      seriesLabel="Timesheets on time over the last 8 weeks"
      pointLabels={TIMESHEETS_ON_TIME.map((count, index) => `Week of ${shortDay(addLocalDays(lastWeek, (index - TIMESHEETS_ON_TIME.length + 1) * 7))}: ${rate(count)}%`)}
    >
      <SegmentBar
        label="Timesheets handed in"
        segments={[
          { key: "on-time", value: onTime, tone: "strong", figure: String(onTime), name: "On time" },
          { key: "late", value: teamSize - onTime, tone: "muted", figure: String(teamSize - onTime), name: "Late", tip: <PeopleTip people={TIMESHEETS_LATE.map((id) => ({ id }))} /> },
        ]}
      />
    </Kpi>
  );
}

export function HiringCard({ state, className }: { state: AppState; className?: string }) {
  const jobs = state.hiring.jobs.filter((job) => job.status === "published");
  const drafts = state.hiring.jobs.filter((job) => job.status === "draft");
  const stageNames = [...new Set(jobs.flatMap((job) => job.stages.map((stage) => stage.name)))];
  // Keep the order of the longest process, so "Final decision" stays last.
  const longest = jobs.reduce<string[]>((names, job) => (job.stages.length > names.length ? job.stages.map((stage) => stage.name) : names), []);
  const stages = [...longest, ...stageNames.filter((name) => !longest.includes(name))].slice(0, 6);
  const active = (jobId: string) => state.hiring.applications.filter((item) => item.job === jobId && item.outcome === "active");

  return (
    <OverviewCard title="Hiring" className={className} badge={jobs.length ? <Badge>{jobs.length} open</Badge> : undefined} action={<CardLink href="/hiring" label="Open job postings" />}>
      {jobs.length === 0 ? (
        <EmptyState small>No open positions.</EmptyState>
      ) : (
        <div className="relative shrink-0 overflow-x-auto rounded-ds-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary" tabIndex={0} role="region" aria-label="Candidates by stage">
          <table className="w-full min-w-ds-screen-sm text-ds-base fit:min-w-ds-modal-dialog fit:text-ds-sm">
            <thead>
              <tr className="text-ds-sm text-ds-text-secondary">
                <th scope="col" className="pb-ds-xs pr-ds-base text-left font-normal">Open position</th>
                {stages.map((stage) => <th key={stage} scope="col" className="px-ds-xs pb-ds-xs text-right font-normal">{stage}</th>)}
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => {
                const candidates = active(job.id);
                return (
                  <tr key={job.id} className="border-t border-ds-border-secondary">
                    <th scope="row" className="py-ds-sm fit:py-ds-xxs pr-ds-base text-left font-normal fit:whitespace-nowrap">
                      <Link href={`/hiring/jobs/${job.id}?tab=candidates`} className="text-ds-text hover:underline focus-visible:rounded-ds-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary">{job.title}</Link>
                    </th>
                    {stages.map((stage) => {
                      const exists = job.stages.some((item) => item.name === stage);
                      const count = candidates.filter((item) => item.stages[item.stage]?.name === stage).length;
                      return (
                        <td key={stage} className={cn("px-ds-xs py-ds-sm fit:py-ds-xxs text-right tabular-nums", count ? "font-ds-strong text-ds-text" : "text-ds-text-secondary")}>
                          {exists ? count : <><span aria-hidden>–</span><span className="sr-only">Not used</span></>}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {drafts.map((job) => (
        <div key={job.id} className="mt-auto flex items-center gap-ds-sm">
          <IconDisc icon={BriefcaseBusiness} />
          <p className="min-w-0 flex-1 text-ds-base text-ds-text">{job.title} is still a draft</p>
          <Button asChild variant="secondary" size="sm" className="shrink-0">
            <Link href={`/hiring/jobs/${job.id}`} aria-label={`Open the ${job.title} draft`}>Open draft</Link>
          </Button>
        </div>
      ))}
    </OverviewCard>
  );
}

export function StartingSoonCard({ today, className }: { today: string; className?: string }) {
  const joining = STARTING_SOON.filter((person) => person.starts >= today);
  const onboarding = stillOnboarding();
  const tone = (status: string) => (status === "Completed" ? "success" : status === "In progress" ? "warning" : "muted") as "success" | "warning" | "muted";
  return (
    <OverviewCard title="New people" className={className}>
      <SubHeading>Starting soon</SubHeading>
      {joining.length === 0 ? (
        <p className="text-ds-base text-ds-text-secondary">No one is about to start.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-ds-sm fit:gap-ds-xs">
          {joining.map((person) => (
            <li key={person.name} className="flex items-center gap-ds-sm">
              <Avatar name={person.name} decorative />
              <div className="grid min-w-0 flex-1">
                <p className="truncate text-ds-base font-ds-strong text-ds-text">{person.name}</p>
                <p className="text-ds-sm text-ds-text-secondary">{person.role}, starts {shortDay(person.starts)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {onboarding.length ? (
        <>
          <SubHeading>In onboarding</SubHeading>
          <ul className="grid grid-cols-1 gap-ds-sm fit:gap-ds-xs">
            {onboarding.map((member) => (
              <PersonRow key={member.person} id={member.person} detail={`Started ${shortDay(member.joined)}`} tag={<Badge className="shrink-0" variant={tone(member.onboarding)}>{member.onboarding}</Badge>} />
            ))}
          </ul>
        </>
      ) : null}
    </OverviewCard>
  );
}

export function InvoicesCard({ state, today, className }: { state: AppState; today: string; className?: string }) {
  if (!canSeeMoney(state.role)) return null;
  const toIssue = invoicesToIssue(state, state.role, today);
  const overdue = state.invoices.filter((invoice) => invoice.status === "Overdue");
  return (
    <OverviewCard
      title="Invoices"
      className={className}
      badge={<>{toIssue.length ? <Badge>{toIssue.length} to issue</Badge> : null}{overdue.length ? <Badge variant="danger">{overdue.length} overdue</Badge> : null}</>}
      action={<CardLink href="/invoices" label="Open invoices" />}
    >
      {toIssue.length + overdue.length === 0 ? (
        <EmptyState small>All billable hours are invoiced and paid.</EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-ds-sm fit:gap-ds-xs">
          {overdue.map((invoice) => (
            <li key={invoice.id} className="flex items-center gap-ds-sm">
              <IconDisc icon={ReceiptText} tone="danger" />
              <div className="grid min-w-0 flex-1 fit:@xl:flex fit:@xl:items-center fit:@xl:justify-between fit:@xl:gap-ds-sm">
                <p className="text-ds-base text-ds-text fit:text-ds-sm fit:@xl:truncate">{invoice.number} for {invoice.recipient}</p>
                <p className="shrink-0 text-ds-sm text-ds-red-7">Overdue, sent {shortDay(invoice.date)}</p>
              </div>
              <span className="shrink-0 text-ds-base font-ds-strong tabular-nums text-ds-text fit:text-ds-sm">{money(invoice.amount)}</span>
              <Button asChild variant="secondary" size="sm" className="shrink-0">
                <Link href="/invoices" aria-label={`Open ${invoice.number}`}>Open</Link>
              </Button>
            </li>
          ))}
          {toIssue.map((item) => (
            <li key={item.project.id} className="flex items-center gap-ds-sm">
              <IconDisc icon={ReceiptText} />
              <div className="grid min-w-0 flex-1 fit:@xl:flex fit:@xl:items-center fit:@xl:justify-between fit:@xl:gap-ds-sm">
                <p className="text-ds-base text-ds-text fit:text-ds-sm fit:@xl:truncate">{item.project.name}{item.client ? ` for ${item.client}` : ""}</p>
                <p className="shrink-0 text-ds-sm text-ds-text-secondary">Not invoiced yet, {formatLeaveDays(item.from, item.to)}</p>
              </div>
              <span className="shrink-0 text-ds-base font-ds-strong tabular-nums text-ds-text fit:text-ds-sm">{compactHours(item.seconds)}</span>
              <Button asChild variant="secondary" size="sm" className="shrink-0">
                <Link href={`/invoices?project=${item.project.id}&from=${item.from}&to=${item.to}`} aria-label={`Create an invoice for ${item.project.name}`}>Create</Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </OverviewCard>
  );
}
