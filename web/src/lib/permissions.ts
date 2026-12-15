import type { Job, Project, Role } from "./types";

/**
 * Demo permission rules for the three roles.
 * - employee: own data only (own time, assigned projects, own tasks, personal report)
 * - manager: team data (projects they belong to, team reports, invoices for those projects)
 *   and interviewer-only access to Hiring
 * - admin: Admin / HR, full access
 */
export type AppArea =
  | "overview"
  | "time"
  | "projects"
  | "leave"
  | "reports"
  | "invoices"
  | "hiring"
  | "hiringSetup"
  | "careers";

const AREAS: Record<Role, AppArea[]> = {
  employee: ["overview", "time", "projects", "leave", "reports", "careers"],
  manager: ["overview", "time", "projects", "leave", "reports", "invoices", "hiring", "careers"],
  admin: ["overview", "time", "projects", "leave", "reports", "invoices", "hiring", "hiringSetup", "careers"],
};

/** The signed-in demo user. */
export const CURRENT_USER_ID = "linh";
export const CURRENT_USER_NAME = "Hà Linh";

export function canAccess(role: Role, area: AppArea): boolean {
  return AREAS[role].includes(area);
}

/** Admin / HR owns hiring setup: jobs, workflows, assessments, email templates and candidate decisions. */
export function isHiringAdmin(role: Role): boolean {
  return role === "admin";
}

/** Billable rates and amounts, profitability and contractor reports. */
export function canSeeMoney(role: Role): boolean {
  return role !== "employee";
}

/** Projects whose data a role can see in reports and invoices. */
export function isProjectInScope(role: Role, project: Project): boolean {
  return role === "admin" || project.members.includes(CURRENT_USER_ID);
}

export function isInterviewer(name: string | undefined): boolean {
  return (name ?? "").trim().toLowerCase() === CURRENT_USER_NAME.toLowerCase();
}

export function isOnHiringTeam(job: Job): boolean {
  return Boolean(job.hiringTeam?.some((person) => isInterviewer(person)));
}
