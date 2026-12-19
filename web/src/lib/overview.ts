import { PEOPLE } from "./seed";
import { addLocalDays } from "./timesheet";
import type { LeaveRequest, TimeEntry } from "./types";

/** Days of annual leave each person gets per calendar year (demo policy). */
export const ANNUAL_LEAVE_DAYS = 12;

/** Fictional team events for the Overview cards (OV-03 new members, OV-04 celebrations). */
export type OnboardingStatus = "Not started" | "In progress" | "Completed";

export const NEW_MEMBERS: { person: string; role: string; joined: string; onboarding: OnboardingStatus }[] = [
  { person: "tu", role: "Product designer", joined: "2026-12-15", onboarding: "In progress" },
  { person: "quang", role: "Frontend engineer", joined: "2026-12-08", onboarding: "In progress" },
  { person: "mai", role: "HR executive", joined: "2026-12-01", onboarding: "Completed" },
  { person: "nam", role: "Backend engineer", joined: "2026-09-14", onboarding: "Completed" },
];

/** Month-day of each celebration; the year comes from the week being shown. */
export const CELEBRATIONS: { person: string; label: string; monthDay: string }[] = [
  { person: "nam", label: "Birthday", monthDay: "12-16" },
  { person: "ha", label: "3 years at Parton", monthDay: "12-19" },
  { person: "phuong", label: "1 year at Parton", monthDay: "12-22" },
  { person: "an", label: "Birthday", monthDay: "01-08" },
];

export const personName = (id: string) => PEOPLE[id] ?? id;

/** Monday to Friday of the week that starts on `weekStart`. */
export function workDays(weekStart: string): string[] {
  return Array.from({ length: 5 }, (_, index) => addLocalDays(weekStart, index));
}

export function inRange(day: string, from: string, to: string) {
  return day >= from && day <= to;
}

export function sumSeconds(entries: TimeEntry[]) {
  return entries.reduce((sum, entry) => sum + entry.seconds, 0);
}

/** Calendar days of a leave request that fall inside the given year. */
export function leaveDaysInYear(request: LeaveRequest, year: string) {
  const from = request.from < `${year}-01-01` ? `${year}-01-01` : request.from;
  const to = request.to > `${year}-12-31` ? `${year}-12-31` : request.to;
  if (to < from) return 0;
  let days = 0;
  for (let day = from; day <= to; day = addLocalDays(day, 1)) days += 1;
  return days;
}

/** "14 – 20 Dec 2026", or "29 Dec 2026 – 4 Jan 2027" across months or years. */
export function formatWeekRange(from: string, to: string) {
  const toDate = (day: string) => new Date(`${day}T12:00:00`);
  const full = (day: string) => toDate(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))} – ${full(to)}`;
  return `${full(from)} – ${full(to)}`;
}

export function formatReadableDay(day: string) {
  return new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatWeekdayLabel(day: string) {
  const date = new Date(`${day}T12:00:00`);
  return `${date.toLocaleDateString("en-GB", { weekday: "short" })} ${date.getDate()}`;
}

/** Demo leave policy for the Overview leave balance card. */
export const CARRY_OVER_MAX_DAYS = 5;
export const SICK_LEAVE_DAYS = 5;
/** Comp off days earned from overtime this year (demo data). */
export const COMP_OFF_EARNED_DAYS = 2;
/** Who approves the current user's leave (demo data). */
export const LEAVE_APPROVER = "an";
/** Leave types that are taken from the annual balance. */
export const ANNUAL_BALANCE_TYPES = ["Annual leave", "Personal leave"];

/** "10 – 11 Dec", or "19 Dec" for a single day. */
export function formatLeaveDays(from: string, to: string) {
  const short = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  if (from === to) return short(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))} – ${short(to)}`;
  return `${short(from)} – ${short(to)}`;
}

/** Hours each person is expected to log per work week (demo policy). */
export const WEEKLY_TARGET_HOURS = 40;

/** Who works from home today (demo data); everyone else not on leave is in the office. */
export const WORKING_FROM_HOME_TODAY = ["phuong", "nam"];

/** Hours each person may log per project per week before it counts as over budget (demo data). */
export const WEEKLY_PROJECT_BUDGET_HOURS: Record<string, number> = {
  atlas: 12,
  people: 16,
  studio: 10,
  phoenix: 12,
  onboarding: 6,
  finance: 6,
};

/* ---------- Employee Overview: things to do, upcoming time off, company feed (demo data) ---------- */

/** Tasks from HR that the signed-in employee still has to do. */
export const EMPLOYEE_TASKS: { id: string; kind: "sign" | "survey" | "goals"; title: string; due: string; action: string }[] = [
  { id: "task-policy", kind: "sign", title: "Sign the 2027 remote work policy", due: "2026-12-23", action: "Sign" },
  { id: "task-survey", kind: "survey", title: "Answer the year-end pulse survey", due: "2026-12-24", action: "Start" },
  { id: "task-goals", kind: "goals", title: "Set your goals for 2027", due: "2027-01-08", action: "Start" },
];

/** Public and company holidays. */
export const HOLIDAYS: { id: string; name: string; from: string; to: string }[] = [
  { id: "christmas-2026", name: "Christmas Day", from: "2026-12-25", to: "2026-12-25" },
  { id: "new-year-2027", name: "New Year's Day", from: "2027-01-01", to: "2027-01-01" },
  { id: "tet-2027", name: "Tết holiday", from: "2027-02-05", to: "2027-02-11" },
];

/** Teammates' approved time off coming up, on top of requests in the app. */
export const TEAM_TIME_OFF: { id: string; person: string; from: string; to: string; type: string }[] = [
  { id: "team-ha", person: "ha", from: "2026-12-22", to: "2026-12-24", type: "Annual leave" },
  { id: "team-phuong", person: "phuong", from: "2026-12-23", to: "2026-12-24", type: "Annual leave" },
  { id: "team-quang", person: "quang", from: "2026-12-28", to: "2026-12-31", type: "Annual leave" },
  { id: "team-an", person: "an", from: "2027-01-04", to: "2027-01-05", type: "Personal leave" },
];

export type FeedPost =
  | { id: string; kind: "announcement"; author: string; at: string; title: string; body: string; unread?: boolean }
  | { id: string; kind: "shoutout"; author: string; at: string; to?: string; body: string; unread?: boolean };

/** HR announcements and shout-outs between teammates. */
export const FEED_POSTS: FeedPost[] = [
  { id: "post-holidays", kind: "announcement", author: "mai", at: "2026-12-18T09:00", title: "2027 holiday calendar is out", body: "Tết break runs from 5 to 11 Feb. Plan your leave early.", unread: true },
  { id: "post-shoutout-tu", kind: "shoutout", author: "an", at: "2026-12-17T16:20", to: "tu", body: "Thanks for the new onboarding flow. Candidates love it." },
  { id: "post-party", kind: "announcement", author: "mai", at: "2026-12-16T10:00", title: "Year-end party on 23 Dec", body: "Join us at 5 PM in the main office." },
];

/** Monday to Friday days between two dates, both included. */
export function workdaysBetween(from: string, to: string) {
  let count = 0;
  for (let day = from; day <= to; day = addLocalDays(day, 1)) {
    const weekday = new Date(`${day}T12:00:00`).getDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
  }
  return count;
}

/** Teammates' submitted timesheets waiting for approval (demo data for Manager and Admin / HR).
 *  `noApprover` ones have nobody assigned, so only Admin / HR sees them. */
export const TIMESHEETS_TO_APPROVE: { person: string; weekStart: string; noApprover?: boolean }[] = [
  { person: "tu", weekStart: "2026-12-07", noApprover: true },
  { person: "nam", weekStart: "2026-12-14" },
  { person: "quang", weekStart: "2026-12-14" },
];
