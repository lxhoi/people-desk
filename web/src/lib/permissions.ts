import type { Job, Project, Role } from "./types";

/**
 * Demo permission rules for the five roles.
 * - employee: own data only (own time, assigned projects, own tasks, personal report)
 * - manager: team data (projects they belong to, team reports, invoices for those projects)
 *   and interviewer-only access to Hiring
 * - admin: Admin / HR, full access
 * - candidate: external. Public Careers and the Candidate Portal only, never the workspace
 * - respondent: external. Only the surveys / feedback they were invited to (placeholder until surveys exist)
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
  | "careers"
  | "surveys"
  | "settings";

const AREAS: Record<Role, AppArea[]> = {
  employee: ["overview", "time", "projects", "leave", "reports", "careers", "settings"],
  manager: ["overview", "time", "projects", "leave", "reports", "invoices", "hiring", "careers", "settings"],
  admin: ["overview", "time", "projects", "leave", "reports", "invoices", "hiring", "hiringSetup", "careers", "settings"],
  candidate: ["careers"],
  respondent: ["surveys"],
};

/** Order and labels of the "View as role" switcher. */
export const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: "admin", label: "Admin / HR" },
  { value: "manager", label: "Manager" },
  { value: "employee", label: "Employee" },
  { value: "candidate", label: "Candidate" },
  { value: "respondent", label: "Survey respondent" },
];

export function roleLabel(role: Role): string {
  return ROLE_OPTIONS.find((option) => option.value === role)?.label ?? role;
}

/** Admin / HR, Manager and Employee use the internal workspace; candidates and survey respondents do not. */
export function isWorkspaceRole(role: Role): boolean {
  return role === "admin" || role === "manager" || role === "employee";
}

/** Where a role lands after switching. */
export function homeFor(role: Role): string {
  if (role === "candidate") return "/careers";
  if (role === "respondent") return "/surveys";
  return "/";
}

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
  return role === "admin" || role === "manager";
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

/** Admin / HR and managers approve leave requests (their team's, or everyone's for Admin / HR). */
export function canApproveLeave(role: Role): boolean {
  return role === "admin" || role === "manager";
}

/** Only Admin / HR posts company announcements; everyone can give shout-outs. */
export function canPostAnnouncements(role: Role): boolean {
  return role === "admin";
}

/** People whose time off and requests a role sees: everyone for Admin / HR, otherwise the people on the user's projects. */
export function teamOf(role: Role, projects: Project[]): Set<string> {
  const people = projects
    .filter((project) => !project.deleted && (role === "admin" || project.members.includes(CURRENT_USER_ID)))
    .flatMap((project) => project.members);
  return new Set(people.filter((id) => id !== CURRENT_USER_ID));
}
