import { createDefaultPipeline, createInitialState, DEFAULT_PIPELINE_ID, EMAIL_TYPE_LABELS } from "./seed";
import type {
  AppState,
  AssessmentQuestion,
  CandidateApplication,
  EmailTemplateKey,
  StageKind,
  WorkflowStage,
} from "./types";

export const STORAGE_KEY = "peopledesk-next-v1";

export function loadLocalState(): AppState {
  if (typeof window === "undefined") return createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      // The demo company was called Lumivo before; data saved back then takes the new name.
      const parsed = JSON.parse(raw.replaceAll("Lumivo", "Parton")) as AppState;
      if (parsed && parsed.hiring && Array.isArray(parsed.projects)) {
        parsed.timesheetRows ??= [];
        // Projects saved before the billable flag existed take the seed's value.
        const seedProjects = createInitialState().projects;
        for (const project of parsed.projects) {
          if (project.billable === undefined) {
            const seeded = seedProjects.find((item) => item.id === project.id);
            if (seeded?.billable !== undefined) project.billable = seeded.billable;
          }
        }
        const defaultTemplates = createInitialState().hiring.templates;
        for (const key of Object.keys(defaultTemplates) as EmailTemplateKey[]) {
          parsed.hiring.templates[key] ??= defaultTemplates[key];
        }
        parsed.hiring.notifications ??= [];
        parsed.hiring.candidateAccounts ??= [];
        const defaultWorkflow = parsed.hiring.workflows.find((workflow) => workflow.id === DEFAULT_PIPELINE_ID);
        if (!defaultWorkflow) {
          parsed.hiring.workflows.unshift(createDefaultPipeline());
        } else if (defaultWorkflow.name === "Default Pipeline") {
          defaultWorkflow.name = createDefaultPipeline().name;
        }
        if (!parsed.lastSavedAt) {
          parsed.lastSavedAt = new Date().toISOString();
          return saveLocalState(parsed);
        }
        return parsed;
      }
    }
  } catch {
    // Fallback to initial seed
  }
  const initial = createInitialState();
  try {
    saveLocalState(initial);
  } catch {
    // Keep the demo usable; mutations will surface a persistence error if storage stays unavailable.
  }
  return initial;
}

export function saveLocalState(next: AppState): AppState {
  next.lastSavedAt = new Date().toISOString();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      throw new Error(
        "Could not save to this browser's storage. Free up space or allow site storage, then try again.",
        { cause: error }
      );
    }
  }
  return next;
}

export function resetLocalState(): AppState {
  const initial = createInitialState();
  return saveLocalState(initial);
}

export function parseStagesText(text: string): WorkflowStage[] | null {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return null;
  const parsed: WorkflowStage[] = [];
  for (let i = 0; i < lines.length; i++) {
    const [name = "", kind = "", criteria = ""] = lines[i].split("|").map((p) => p.trim());
    if (!name || !criteria || !["review", "test", "interview"].includes(kind)) {
      return null;
    }
    parsed.push({ id: `stage-${i}`, name, kind: kind as StageKind, criteria });
  }
  return parsed;
}

export function parseQuestionsText(text: string): AssessmentQuestion[] | null {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return null;
  const parsed: AssessmentQuestion[] = [];
  for (const line of lines) {
    const [prompt = "", answer = ""] = line.split("|").map((p) => p.trim());
    if (!prompt || !answer) return null;
    parsed.push({ prompt, answer });
  }
  return parsed;
}

export function queueCandidateEmail(
  state: AppState,
  candidate: CandidateApplication,
  type: EmailTemplateKey
) {
  const template = state.hiring.templates[type];
  const job = state.hiring.jobs.find((j) => j.id === candidate.job);
  const fill = (v: string) =>
    v.replaceAll("{{candidate}}", candidate.name).replaceAll("{{job}}", job?.title ?? "Role");
  const now = new Date().toISOString();
  candidate.messages.unshift({
    type,
    date: now,
    subject: fill(template.subject),
    body: fill(template.body),
  });
  candidate.events.unshift({
    date: now,
    message: `${EMAIL_TYPE_LABELS[type]} email queued in demo inbox.`,
  });
}

export function notifyHiringTeam(state: AppState, candidate: CandidateApplication, message: string) {
  state.hiring.notifications ??= [];
  state.hiring.notifications.unshift({
    id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    date: new Date().toISOString(),
    candidateId: candidate.id,
    jobId: candidate.job,
    message,
    read: false,
  });
}
