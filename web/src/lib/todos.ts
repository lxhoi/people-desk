import { CalendarCheck, CalendarX, ClipboardList, Clock, PenLine, ReceiptText, Target, UserCheck, type LucideIcon } from "lucide-react";
import { EMPLOYEE_TASKS, TIMESHEETS_TO_APPROVE, formatLeaveDays, personName, workDays } from "@/lib/overview";
import { CURRENT_USER_ID, isProjectInScope, teamOf } from "@/lib/permissions";
import { addLocalDays, weekStartKey } from "@/lib/timesheet";
import type { AppState } from "@/lib/types";

/** What waits for the signed-in person: shown on the Overview and used by the AI assistant. */
export type Todo = { id: string; icon: LucideIcon; person?: string; title: string; due: string; action: string; href?: string; flag?: string };

const weekdayDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** Leave requests and timesheets the role approves. */
export function approvalTodos(state: AppState): Todo[] {
  const { leave, role } = state;
  const team = teamOf(role, state.projects);
  return [
    ...leave
      .filter((request) => request.status === "Pending" && team.has(request.person))
      .map((request) => ({ id: `approve-${request.id}`, icon: UserCheck, person: request.person, title: `Approve ${personName(request.person)}'s leave for ${formatLeaveDays(request.from, request.to)}`, due: request.from, action: "Review", href: "/leave" })),
    ...TIMESHEETS_TO_APPROVE.filter((sheet) => team.has(sheet.person) && (role === "admin" || !sheet.noApprover)).map((sheet) => ({
      id: `timesheet-${sheet.person}-${sheet.weekStart}`,
      icon: CalendarCheck,
      person: sheet.person,
      title: `Approve ${personName(sheet.person)}'s timesheet for ${formatLeaveDays(sheet.weekStart, addLocalDays(sheet.weekStart, 4))}`,
      due: addLocalDays(sheet.weekStart, 7),
      action: "Approve",
      flag: sheet.noApprover ? "No approver assigned" : undefined,
    })),
  ];
}

/** The person's own tasks. */
export function ownTodos(state: AppState, today: string): Todo[] {
  const { entries, leave, role } = state;
  const days = workDays(weekStartKey(today));
  const friday = days[days.length - 1];
  const logged = new Set(entries.filter((entry) => entry.person === CURRENT_USER_ID).map((entry) => entry.day));

  return [
    ...days
      .filter((day) => day < today && !logged.has(day))
      .map((day) => ({ id: `log-${day}`, icon: Clock, title: `Log time for ${weekdayDay(day)}`, due: day, action: "Log time", href: `/time?day=${day}` })),
    { id: "submit-week", icon: CalendarCheck, title: `Submit your timesheet for ${formatLeaveDays(days[0], friday)}`, due: friday, action: "Submit", href: "/time" },
    ...leave
      .filter((request) => request.person === CURRENT_USER_ID && request.status === "Rejected" && request.to >= addLocalDays(today, -30))
      .map((request) => ({ id: `rejected-${request.id}`, icon: CalendarX, title: `Your leave for ${formatLeaveDays(request.from, request.to)} was declined`, due: request.from, action: "Review", href: "/leave" })),
    // Admin / HR follows overdue invoices in the Invoices card.
    ...(role === "manager"
      ? state.invoices
          .filter((invoice) => invoice.status === "Overdue" && state.projects.some((project) => project.id === invoice.project && isProjectInScope(role, project)))
          .map((invoice) => ({ id: `invoice-${invoice.id}`, icon: ReceiptText, title: `Follow up on ${invoice.number} for ${invoice.recipient}`, due: invoice.date, action: "Open", href: "/invoices" }))
      : []),
    ...EMPLOYEE_TASKS.map((task) => ({
      id: task.id,
      icon: task.kind === "sign" ? PenLine : task.kind === "survey" ? ClipboardList : Target,
      title: task.title,
      due: task.due,
      action: task.action,
    })),
  ];
}
