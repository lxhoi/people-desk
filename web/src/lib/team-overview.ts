import {
  NEW_MEMBERS,
  TEAM_TIME_OFF,
  workDays,
  workdaysBetween,
  type OnboardingStatus,
} from "./overview";
import { isProjectInScope } from "./permissions";
import { addLocalDays } from "./timesheet";
import type { AppState, CandidateApplication, LeaveRequest, Project, Role, TimeEntry } from "./types";

/* Data behind the Manager and Admin / HR Overview. Constants are demo data; functions read the app state. */

/* ---------- Team hours ---------- */

/** Hours teammates log per project on Monday to Friday (demo data, the same plan every week). */
const TEAM_DAILY_HOURS: Record<string, { project: string; hours: number[] }[]> = {
  an: [{ project: "phoenix", hours: [4, 4, 4, 4, 4] }, { project: "finance", hours: [3, 4, 3, 4, 3] }],
  ha: [{ project: "people", hours: [5, 5, 5, 4, 5] }, { project: "onboarding", hours: [3, 3, 2, 4, 3] }],
  tu: [{ project: "atlas", hours: [4, 5, 4, 4, 4] }, { project: "studio", hours: [4, 3, 4, 3, 4] }],
  phuong: [{ project: "people", hours: [4, 4, 5, 4, 4] }, { project: "atlas", hours: [4, 4, 3, 3, 4] }],
  nam: [{ project: "phoenix", hours: [6, 6, 5, 6, 6] }, { project: "atlas", hours: [2, 2, 2, 2, 1] }],
  quang: [{ project: "finance", hours: [5, 5, 4, 5, 5] }, { project: "phoenix", hours: [3, 3, 3, 3, 3] }],
  mai: [{ project: "onboarding", hours: [5, 5, 5, 5, 5] }, { project: "studio", hours: [2, 2, 3, 2, 2] }],
};

/** Who still has no time on the last finished workday (demo data). */
const NOT_LOGGED_LAST_WORKDAY = ["tu", "phuong"];

/** Hours a whole team may log per project per week before it counts as over budget (demo data). */
export const TEAM_WEEKLY_PROJECT_BUDGET_HOURS: Record<string, number> = {
  atlas: 70,
  people: 70,
  studio: 35,
  phoenix: 60,
  onboarding: 45,
  finance: 45,
};

export type TeamEntry = Pick<TimeEntry, "person" | "project" | "day" | "seconds">;

export const isWorkday = (day: string) => workdaysBetween(day, day) === 1;

/** The most recent workday that is already over. */
export function lastFinishedWorkday(today: string) {
  let day = addLocalDays(today, -1);
  while (!isWorkday(day)) day = addLocalDays(day, -1);
  return day;
}

/** Today, or the next workday on a weekend. */
export function currentOrNextWorkday(today: string) {
  let day = today;
  while (!isWorkday(day)) day = addLocalDays(day, 1);
  return day;
}

export function absencesOn(day: string, leave: LeaveRequest[]) {
  return [...leave.filter((request) => request.status !== "Rejected"), ...TEAM_TIME_OFF.map((request) => ({ ...request, status: "Approved" as const }))]
    .filter((request) => request.from <= day && request.to >= day);
}

/** Every entry of `people` in the week: what is in the app, plus the demo plan for teammates. */
export function teamWeekEntries(state: AppState, people: Set<string>, weekStart: string, today: string): TeamEntry[] {
  const weekEnd = addLocalDays(weekStart, 6);
  const gapDay = lastFinishedWorkday(today);
  // Alternate weeks run a little shorter, so week-on-week trends are not flat.
  const shorter = Math.round(new Date(`${weekStart}T12:00:00Z`).getTime() / 86400000 / 7) % 2 === 1;
  const real = state.entries.filter((entry) => people.has(entry.person) && entry.day >= weekStart && entry.day <= weekEnd);
  const planned = workDays(weekStart).flatMap((day, index) => {
    if (day > today) return [];
    const off = new Set(absencesOn(day, state.leave).filter((request) => request.status === "Approved").map((request) => request.person));
    return Object.entries(TEAM_DAILY_HOURS)
      .filter(([person]) => people.has(person) && !off.has(person) && !(day === gapDay && NOT_LOGGED_LAST_WORKDAY.includes(person)))
      .flatMap(([person, rows]) =>
        rows.map((row) => ({ person, project: row.project, day, seconds: Math.max(0, row.hours[index] - (shorter && index === 2 ? 1 : 0)) * 3600 })),
      );
  });
  return [...real, ...planned];
}

/* ---------- Timesheets ---------- */

/** Timesheets handed in on time per week, oldest first; the last one is the last finished week (demo data). */
export const TIMESHEETS_ON_TIME: number[] = [6, 7, 7, 6, 7, 8, 6, 7];
/** Who was late in the last finished week (demo data). */
export const TIMESHEETS_LATE: string[] = ["tu"];

/* ---------- Hiring ---------- */

/** When the signed-in user's interviews take place, until candidates pick a time in the app (demo data). */
const INTERVIEW_TIMES: Record<string, string> = {
  "candidate-maya": "2026-12-17T14:00",
  "candidate-david": "2026-12-21T10:00",
};

export function interviewTime(candidate: CandidateApplication): string | undefined {
  return INTERVIEW_TIMES[candidate.id] ?? (candidate.interviews[candidate.stage]?.selected || undefined);
}

/** People who signed an offer and have not started yet (demo data). */
export const STARTING_SOON: { name: string; role: string; starts: string; onboarding: OnboardingStatus }[] = [
  { name: "Nhi Phan", role: "Product Designer", starts: "2027-01-04", onboarding: "In progress" },
  { name: "Long Hoàng", role: "Backend Engineer", starts: "2027-01-11", onboarding: "Not started" },
];

/** New teammates still in onboarding. */
export const stillOnboarding = () => NEW_MEMBERS.filter((member) => member.onboarding !== "Completed");

/* ---------- Invoices ---------- */

export type InvoiceToIssue = { project: Project; from: string; to: string; seconds: number; client?: string };

/** Billable time logged after a project's last invoice. */
export function invoicesToIssue(state: AppState, role: Role, today: string): InvoiceToIssue[] {
  return state.projects
    .filter((project) => !project.deleted && project.billable !== false && isProjectInScope(role, project))
    .flatMap((project) => {
      const last = state.invoices.filter((invoice) => invoice.project === project.id).sort((left, right) => right.date.localeCompare(left.date))[0];
      const entries = state.entries.filter((entry) => entry.project === project.id && entry.day <= today && (!last || entry.day > last.date));
      if (entries.length === 0) return [];
      const from = entries.reduce((first, entry) => (entry.day < first ? entry.day : first), entries[0].day);
      return [{ project, from, to: today, seconds: entries.reduce((sum, entry) => sum + entry.seconds, 0), client: last?.recipient }];
    })
    .sort((left, right) => right.seconds - left.seconds);
}
