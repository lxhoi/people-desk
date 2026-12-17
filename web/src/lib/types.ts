/** Workspace roles (admin, manager, employee) plus the two external roles that never see the workspace. */
export type Role = "admin" | "manager" | "employee" | "candidate" | "respondent";
export type JobStatus = "draft" | "published" | "unpublished";
export type JobLifecycleStatus = "draft" | "open" | "closed";
export type StageKind = "review" | "test" | "interview";
export type PipelinePhase = "sourced" | "applied" | "phone-screen" | "assessment" | "interview" | "offer" | "hired";
export type CandidateOutcome = "active" | "hired" | "rejected";
export type EvaluationRating = "strong" | "meets" | "needs";
export type EmailTemplateKey =
  | "invite"
  | "reminder"
  | "confirmation"
  | "reject"
  | "rejectAfterInterview"
  | "offer"
  | "welcome";

export interface WorkflowStage {
  id: string;
  name: string;
  kind: StageKind;
  criteria: string;
  phase?: PipelinePhase;
}

export interface Workflow {
  id: string;
  name: string;
  stages: WorkflowStage[];
  phaseOrder?: PipelinePhase[];
  department?: string;
  location?: string;
}

export interface Job {
  id: string;
  title: string;
  department: string;
  team?: string;
  location: string;
  description: string;
  workflow: string;
  workflowPhaseOrder?: PipelinePhase[];
  stages: WorkflowStage[];
  status: JobStatus;
  lifecycleStatus?: JobLifecycleStatus;
  requisitionId?: string;
  openings?: number;
  employmentType?: string;
  hiringTeam?: string[];
  followers?: string[];
}

export interface AssessmentQuestion {
  prompt: string;
  answer: string;
}

export interface Assessment {
  id: string;
  title: string;
  minutes: number;
  status: JobStatus;
  questions: AssessmentQuestion[];
}

export interface CandidateReview {
  rating: EvaluationRating;
  notes: string;
}

export interface CandidateTest {
  id?: string;
  title: string;
  minutes?: number;
  questions?: AssessmentQuestion[];
  stage: number;
  started?: number;
  expires?: number;
  submitted?: string;
  answers?: string[];
  draft?: string[];
  result?: "Passed" | "Failed" | "Pending review";
}

export interface CandidateInterview {
  stage: number;
  interviewer?: string;
  slots: string[];
  selected?: string;
  status: "Invited" | "Confirmed" | "Change requested" | "Completed" | "Cancelled";
  notes?: string;
}

export interface CandidateEvent {
  date: string;
  message: string;
}

export interface CandidateMessage {
  type: EmailTemplateKey | "assessment";
  date: string;
  subject: string;
  body: string;
}

export interface CandidateApplication {
  id: string;
  job: string;
  name: string;
  email: string;
  cv: string;
  cvFileName?: string;
  cvFileType?: string;
  cvFileData?: string;
  coverLetter?: string;
  coverLetterFileName?: string;
  coverLetterFileData?: string;
  /** Email of the candidate account that applied; empty for guest applications. */
  accountEmail?: string;
  /** Top-fits score (0-100) calculated when the application entered the pipeline. */
  fitScore?: number;
  answer: string;
  avatar?: string;
  token: string;
  stages: WorkflowStage[];
  stage: number;
  outcome: CandidateOutcome;
  created: string;
  reviews: Record<number, CandidateReview>;
  tests: Record<number, CandidateTest>;
  interviews: Record<number, CandidateInterview>;
  events: CandidateEvent[];
  messages: CandidateMessage[];
}

export interface EmailTemplate {
  subject: string;
  body: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  department: string;
  lead: string;
  health: "On track" | "At risk" | "Needs review";
  phase: string;
  members: string[];
  visibility?: "public" | "private";
  note?: string;
  billable?: boolean;
  alertThreshold?: number;
  favorite?: boolean;
  deleted?: boolean;
}

export interface Task {
  id: string;
  project: string;
  name: string;
  description?: string;
  type: "task" | "bug" | "story";
  status: "open" | "done";
  parent?: string;
  owner: string;
  priority: "High" | "Medium" | "Low";
  due: string;
  estimate: number;
  label: string;
  deleted?: boolean;
}

export type RecurrenceOption = "none" | "daily" | "weekly" | "custom";

export interface TimeEntry {
  id: string;
  day: string;
  person: string;
  project: string;
  task: string;
  startTime: string;
  endTime: string;
  seconds: number;
  source: "Timer" | "Manual";
  notes?: string;
  recurrence?: RecurrenceOption;
  recurrenceDays?: number[];
  recurrenceUntil?: string;
  recurrenceInterval?: number;
  skipNonWorkingDays?: boolean;
}

export interface TimesheetRow {
  week: string;
  day: string;
  project: string;
  task: string;
}

export interface ActiveTimer {
  project: string;
  task: string;
  sourceKey?: string;
  start: number;
  pausedAt: number | null;
  pausedMs: number;
}

export interface PendingTimeEntry {
  project: string;
  task: string;
  day: string;
  startTime: string;
  endTime: string;
  seconds: number;
  source: "Timer" | "Manual";
}

export interface Invoice {
  id: string;
  number: string;
  date: string;
  project: string;
  sender: string;
  recipient: string;
  service: string;
  seconds: number;
  status: "Sent" | "Paid" | "Overdue";
  currency: string;
  rate: number;
  amount: number;
}

export interface LeaveRequest {
  id: string;
  person: string;
  from: string;
  to: string;
  type: string;
  status: "Approved" | "Pending" | "Rejected";
  notes: string;
}

export interface HiringNotification {
  id: string;
  date: string;
  candidateId: string;
  jobId: string;
  message: string;
  read: boolean;
}

export interface CandidateAccount {
  email: string;
  name: string;
  /** SHA-256 of the demo password; this demo keeps accounts in browser storage only. */
  passwordHash: string;
  created: string;
}

export interface HiringState {
  workflows: Workflow[];
  jobs: Job[];
  tests: Assessment[];
  templates: Record<EmailTemplateKey, EmailTemplate>;
  applications: CandidateApplication[];
  notifications?: HiringNotification[];
  candidateAccounts?: CandidateAccount[];
}

export interface AppState {
  lastSavedAt?: string;
  role: Role;
  activeTimer: ActiveTimer | null;
  pendingEntry: PendingTimeEntry | null;
  projects: Project[];
  tasks: Task[];
  entries: TimeEntry[];
  timesheetRows: TimesheetRow[];
  invoices: Invoice[];
  leave: LeaveRequest[];
  hiring: HiringState;
}
