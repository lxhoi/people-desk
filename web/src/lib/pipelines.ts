import type { Job, PipelinePhase, StageKind, Workflow, WorkflowStage } from "./types";

export const PIPELINE_PHASES = {
  sourced: { label: "Sourced", kind: "review" },
  applied: { label: "Applied", kind: "review" },
  "phone-screen": { label: "Phone Screen", kind: "interview" },
  assessment: { label: "Assessment", kind: "test" },
  interview: { label: "Interview", kind: "interview" },
  offer: { label: "Offer", kind: "review" },
  hired: { label: "Hired", kind: "review" },
} satisfies Record<PipelinePhase, { label: string; kind: StageKind }>;

export function workflowMatchesJob(workflow: Workflow, { department, location }: Pick<Job, "department" | "location">) {
  const normalize = (value: string) => value.trim().toLowerCase();
  return (!workflow.department || normalize(workflow.department) === normalize(department))
    && (!workflow.location || [location, location.split("·")[0]].some(
      (value) => normalize(value) === normalize(workflow.location ?? ""),
    ));
}

export function retainStagePhases(stages: WorkflowStage[], source: WorkflowStage[]) {
  const matched = new Set<number>();
  const matches = stages.map((stage) => {
    const index = source.findIndex(
      (item, index) => !matched.has(index) && item.name === stage.name && item.kind === stage.kind,
    );
    if (index >= 0) matched.add(index);
    return index;
  });

  return stages.map((stage, index) => {
    const match = matches[index];
    const previous = match >= 0
      ? source[match]
      : source.length === stages.length && !matched.has(index) && source[index]?.kind === stage.kind
        ? source[index]
        : undefined;
    const phase = previous?.phase;
    return phase ? { ...stage, phase } : stage;
  });
}
