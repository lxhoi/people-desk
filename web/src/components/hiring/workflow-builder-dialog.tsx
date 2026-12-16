"use client";

import { ArrowDown, ArrowUp, Check, ClipboardCheck, FileText, GripVertical, MessagesSquare, Pencil, Phone, Plus, Trash2, UserPlus } from "lucide-react";
import { useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { PIPELINE_PHASES, workflowMatchesJob } from "@/lib/pipelines";
import { useAppMutation, useAppState } from "@/lib/queries";
import type { Job, PipelinePhase, Workflow, WorkflowStage } from "@/lib/types";
import { uid } from "@/lib/utils";

const STAGES = [
  ["sourced", UserPlus],
  ["applied", FileText],
  ["phone-screen", Phone],
  ["assessment", ClipboardCheck],
  ["interview", MessagesSquare],
  ["offer", Pencil],
  ["hired", Check],
] as const;

const PHASES = STAGES.map(([phase]) => phase);
const PHASE_ICONS = Object.fromEntries(STAGES) as Record<PipelinePhase, typeof FileText>;
const CURRENT_WORKFLOW = "";

function reorder<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || to >= items.length || from === to) return items;
  const result = [...items];
  const [item] = result.splice(from, 1);
  result.splice(to, 0, item);
  return result;
}

type DragTarget =
  | { type: "phase"; phase: PipelinePhase }
  | { type: "stage"; phase: PipelinePhase; id: string };
type DropPosition = { type: DragTarget["type"]; id: string; index: number; side: "before" | "after" };

const INSERTION_LINE = "relative before:pointer-events-none before:absolute before:inset-x-0 before:z-10 before:h-(--ds-line-width-bold) before:rounded-ds-full before:bg-ds-primary before:shadow-[0_0_0_var(--ds-line-width-bold)_var(--color-ds-primary-bg)] before:content-none data-[insert=before]:before:-top-ds-xs data-[insert=after]:before:-bottom-ds-xs data-[insert]:before:content-['']";

function importedPhase(stage: WorkflowStage, index: number, total: number): PipelinePhase {
  if (stage.phase) return stage.phase;
  if (stage.kind === "test") return "assessment";
  if (stage.kind === "interview") return "interview";
  return index === total - 1 && index > 0 ? "offer" : "phone-screen";
}

function groupStages(stages: WorkflowStage[]) {
  return stages.map((stage, index) => ({ ...stage, phase: importedPhase(stage, index, stages.length) }));
}

function completePhaseOrder(stages: WorkflowStage[], order?: PipelinePhase[]) {
  return [...new Set([...(order ?? groupStages(stages).map((stage) => stage.phase)), ...PHASES])];
}

type WorkflowBuilderProps = ({ workflow?: Workflow; job?: never } | { workflow?: never; job: Job }) & {
  onClose: () => void;
};

export function WorkflowBuilderDialog({ workflow, job, onClose }: WorkflowBuilderProps) {
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();
  const [step, setStep] = useState<"details" | "stages">("details");
  const [name, setName] = useState(workflow?.name ?? "");
  const [department, setDepartment] = useState(workflow?.department ?? "");
  const [location, setLocation] = useState(workflow?.location ?? "");
  const [workflowId, setWorkflowId] = useState(job?.workflow ?? "");
  const originalStages = job?.stages ?? workflow?.stages;
  const [stages, setStages] = useState<WorkflowStage[]>(() => groupStages(originalStages ?? []));
  const [phaseOrder, setPhaseOrder] = useState<PipelinePhase[]>(
    () => completePhaseOrder(originalStages ?? [], job?.workflowPhaseOrder ?? workflow?.phaseOrder),
  );
  const [stageDraft, setStageDraft] = useState<WorkflowStage | null>(null);
  const [stagesChanged, setStagesChanged] = useState(false);
  const [importId, setImportId] = useState(CURRENT_WORKFLOW);
  const drag = useRef<{ source: DragTarget; pointerId: number; label: string; startX: number; startY: number } | null>(null);
  const [dragPreview, setDragPreview] = useState<{ label: string; x: number; y: number } | null>(null);
  const [dropTarget, setDropTarget] = useState<DropPosition | null>(null);
  const [error, setError] = useState("");
  const [stageError, setStageError] = useState("");
  const departments = [...new Set([department, ...state.hiring.jobs.map((job) => job.department)].filter(Boolean))].sort();
  const jobWorkflowName = state.hiring.workflows.find((item) => item.id === workflowId)?.name ?? "Custom workflow";
  const currentName = job ? jobWorkflowName : name.trim();
  const nameTaken = (workflows: Workflow[]) => workflows.some(
    (item) => item.id !== workflow?.id && item.name.trim().toLowerCase() === name.trim().toLowerCase(),
  );

  const proceed = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!job && (name.trim().length < 2 || nameTaken(state.hiring.workflows))) {
      setError(name.trim().length < 2 ? "Enter a workflow name." : "Choose a unique workflow name.");
      return;
    }
    setError("");
    setStep("stages");
  };

  const selectJobWorkflow = (id: string) => {
    if (!job) return;
    const template = state.hiring.workflows.find((item) => item.id === id);
    const original = id === job.workflow;
    const nextStages = original ? job.stages : template?.stages ?? [];
    const nextOrder = original ? job.workflowPhaseOrder : template?.phaseOrder;
    setWorkflowId(id);
    setStages(groupStages(nextStages));
    setPhaseOrder(completePhaseOrder(nextStages, nextOrder));
    setStagesChanged(false);
    setError("");
  };

  const openStage = (stage: WorkflowStage) => {
    setStageError("");
    setStageDraft(stage);
  };

  const saveStage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!stageDraft) return;
    const stageName = stageDraft.name.trim();
    const criteria = stageDraft.criteria.trim();
    if (!stageName || stageName.includes("|") || criteria.includes("|")) {
      setStageError(!stageName ? "Enter a stage name." : "Use text without the | character.");
      return;
    }
    const stage = {
      ...stageDraft,
      name: stageName,
      criteria: criteria || `Complete the ${stageName} stage.`,
    };
    setStages((current) => current.some((item) => item.id === stage.id)
      ? current.map((item) => item.id === stage.id ? stage : item)
      : [...current, stage]);
    setStageDraft(null);
    setStagesChanged(true);
  };

  const movePhase = (phase: PipelinePhase, to: number) => {
    setPhaseOrder((current) => reorder(current, current.indexOf(phase), to));
    setStagesChanged(true);
  };

  const moveStage = (phase: PipelinePhase, id: string, to: number) => {
    setStages((current) => {
      const group = current.filter((stage) => stage.phase === phase);
      const ordered = reorder(group, group.findIndex((stage) => stage.id === id), to);
      let index = 0;
      return current.map((stage) => stage.phase === phase ? ordered[index++] : stage);
    });
    setStagesChanged(true);
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>, source: DragTarget, label: string) => {
    if (event.button !== 0) return;
    drag.current = { source, pointerId: event.pointerId, label, startX: event.clientX, startY: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const targetUnderPointer = (event: PointerEvent<HTMLButtonElement>): DropPosition | null => {
    const activeDrag = drag.current;
    if (!activeDrag || activeDrag.pointerId !== event.pointerId) return null;
    const { source } = activeDrag;
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const phase = element?.closest<HTMLElement>("[data-reorder-phase]");
    if (!phase) return null;

    const row = source.type === "phase" ? phase : element?.closest<HTMLElement>("[data-reorder-stage]");
    if (!row || (source.type === "stage" && phase.dataset.reorderPhase !== source.phase)) return null;

    const targetId = source.type === "phase" ? row.dataset.reorderPhase : row.dataset.reorderStage;
    const sourceId = source.type === "phase" ? source.phase : source.id;
    if (!targetId || targetId === sourceId) return null;

    const order = source.type === "phase"
      ? phaseOrder
      : stages.filter((stage) => stage.phase === source.phase).map((stage) => stage.id);
    const sourceIndex = order.indexOf(sourceId);
    const targetIndex = order.indexOf(targetId);
    if (sourceIndex < 0 || targetIndex < 0) return null;

    const bounds = row.getBoundingClientRect();
    const side = event.clientY < bounds.top + bounds.height / 2 ? "before" : "after";
    const index = targetIndex + Number(side === "after") - Number(sourceIndex < targetIndex);
    return index === sourceIndex ? null : { type: source.type, id: targetId, side, index };
  };

  const clearDrag = () => {
    drag.current = null;
    setDragPreview(null);
    setDropTarget(null);
  };

  const trackDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const activeDrag = drag.current;
    if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - activeDrag.startX, event.clientY - activeDrag.startY) < 4 && !dragPreview) return;
    setDragPreview({
      label: activeDrag.label,
      x: Math.max(8, Math.min(event.clientX + 14, window.innerWidth - 200)),
      y: Math.max(8, Math.min(event.clientY + 14, window.innerHeight - 54)),
    });
    setDropTarget(targetUnderPointer(event));
  };

  const finishDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const source = drag.current?.source;
    const target = targetUnderPointer(event);
    clearDrag();
    if (!source || !target) return;
    if (source.type === "phase") {
      movePhase(source.phase, target.index);
    } else {
      moveStage(source.phase, source.id, target.index);
    }
  };

  const moveWithKeyboard = (event: KeyboardEvent, index: number, count: number, move: (to: number) => void) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const to = index + (event.key === "ArrowUp" ? -1 : 1);
    if (to >= 0 && to < count) move(to);
  };

  const importStages = () => {
    const source = state.hiring.workflows.find((item) => item.id === importId && item.id !== workflow?.id);
    if (!source) return;
    const imported = source.stages.map((stage, index, all) => ({
      ...stage,
      id: uid(),
      phase: importedPhase(stage, index, all.length),
    }));
    setStages((current) => [...current, ...imported]);
    if (imported.length) setStagesChanged(true);
    setImportId(CURRENT_WORKFLOW);
    notify(imported.length ? "Stages added from workflow." : "This workflow has no stages.");
  };

  const saveWorkflow = async () => {
    setError("");
    if (!stages.length) {
      setError("Add at least one stage before saving.");
      return;
    }
    try {
      await mutation.mutateAsync((draft) => {
        const orderedStages = phaseOrder.flatMap((phase) => stages.filter((stage) => stage.phase === phase));
        if (job) {
          const target = draft.hiring.jobs.find((item) => item.id === job.id);
          if (!target) throw new Error("This job is no longer available.");
          const template = draft.hiring.workflows.find((item) => item.id === workflowId);
          const changedTemplate = job.workflow !== workflowId;
          if (changedTemplate && (!template || !workflowMatchesJob(template, target))) {
            throw new Error("Choose a workflow available for this department and location.");
          }
          target.workflow = workflowId;
          target.stages = stagesChanged ? orderedStages : changedTemplate && template ? template.stages : job.stages;
          target.workflowPhaseOrder = phaseOrder;
          return;
        }
        if (nameTaken(draft.hiring.workflows)) throw new Error("Choose a unique workflow name.");
        const values = {
          name: name.trim(),
          department: department || undefined,
          location: location.trim() || undefined,
          stages: workflow && !stagesChanged ? workflow.stages : orderedStages,
          phaseOrder,
        };
        if (workflow) {
          const target = draft.hiring.workflows.find((item) => item.id === workflow.id);
          if (!target) throw new Error("This workflow is no longer available.");
          Object.assign(target, values);
        } else {
          draft.hiring.workflows.push({ id: uid(), ...values });
        }
      });
      notify(job || workflow ? "Workflow updated." : "Workflow created.");
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the workflow.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !mutation.isPending) onClose(); }}>
      <DialogContent className="w-[min(var(--spacing-ds-modal-lg),calc(100vw-var(--spacing-ds-xl)))] gap-0 p-0">
        <DialogHeader className="border-b border-ds-border px-ds-lg py-ds-md pr-ds-xxl">
          <DialogTitle>{step === "stages" ? "Add or edit workflow stages" : workflow || job ? "Edit workflow" : "Create new workflow"}</DialogTitle>
          <DialogDescription>
            {step === "stages" ? currentName : job ? `Configure the workflow for ${job.title}.` : "Name the workflow and choose where it can be used."}
          </DialogDescription>
        </DialogHeader>

        {step === "details" ? (
          <form className="grid gap-ds-md px-ds-lg py-ds-md" onSubmit={proceed}>
            {job ? (
              <Field label="Recruitment workflow" error={error}>
                <Select autoFocus value={workflowId} onChange={(event) => selectJobWorkflow(event.target.value)}>
                  <option value={job.workflow}>
                    {state.hiring.workflows.find((item) => item.id === job.workflow)?.name ?? "Custom workflow"}
                  </option>
                  {state.hiring.workflows.filter((item) => item.id !== job.workflow && workflowMatchesJob(item, job)).map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </Select>
              </Field>
            ) : (
              <>
                <Field label="Workflow name" error={error}>
                  <Input autoFocus required value={name} onChange={(event) => { setName(event.target.value); setError(""); }} placeholder="e.g. Product Hiring" />
                </Field>
                <div className="grid gap-ds-base rounded-ds-xl bg-ds-bg-layout p-ds-base sm:grid-cols-2">
                  <Field label="Department (optional)">
                    <Select value={department} onChange={(event) => setDepartment(event.target.value)}>
                      <option value="">All departments</option>
                      {departments.map((value) => <option key={value} value={value}>{value}</option>)}
                    </Select>
                  </Field>
                  <Field label="Location (optional)">
                    <Input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="All locations" />
                  </Field>
                </div>
              </>
            )}
            <section aria-labelledby="current-workflow-title" className="grid min-w-0 gap-ds-xs">
              <h3 id="current-workflow-title" className="text-ds-base font-ds-strong">Current workflow</h3>
              <div className="min-w-0 overflow-x-auto pb-ds-xxs">
                <ol role="list" aria-label="Workflow stage types" className="flex w-max gap-ds-sm">
                  {phaseOrder.map((phase) => {
                    const Icon = PHASE_ICONS[phase];
                    return (
                      <li key={phase} className="flex w-ds-input-number flex-col items-center justify-center gap-ds-xs rounded-ds-lg border border-dashed border-ds-border bg-ds-bg-layout px-ds-xs py-ds-sm text-center text-ds-sm text-ds-text-secondary">
                        <Icon className="size-ds-base text-ds-primary-text-active" aria-hidden="true" />
                        {PIPELINE_PHASES[phase].label}
                      </li>
                    );
                  })}
                </ol>
              </div>
            </section>
            <DialogFooter className="border-t border-ds-border pt-ds-base">
              <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
              <Button type="submit">Save and proceed</Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="grid min-w-0 gap-ds-base px-ds-lg py-ds-md">
            <div className="flex flex-wrap items-end gap-ds-xs">
              <div className="min-w-ds-cascader flex-1">
                <Field label="Import stages from another workflow">
                  <Select value={importId} disabled={Boolean(stageDraft)} onChange={(event) => setImportId(event.target.value)}>
                    <option value={CURRENT_WORKFLOW}>{currentName} (current workflow)</option>
                    {state.hiring.workflows.filter((item) => item.id !== workflow?.id).map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Button type="button" variant="secondary" disabled={!importId || Boolean(stageDraft)} onClick={importStages}>Import stages</Button>
            </div>

            {phaseOrder.map((phase, phaseIndex) => {
              const Icon = PHASE_ICONS[phase];
              const { label, kind } = PIPELINE_PHASES[phase];
              const group = stages.filter((stage) => stage.phase === phase);
              const phaseTarget = { type: "phase", phase } as const;
              return (
                <fieldset
                  key={phase}
                  data-reorder-phase={phase}
                  data-insert={dropTarget?.type === "phase" && dropTarget.id === phase ? dropTarget.side : undefined}
                  className={`grid min-w-0 gap-ds-xs rounded-ds-xl border border-ds-border p-ds-sm ${INSERTION_LINE}`}
                >
                  <legend className="px-ds-xs text-ds-base font-ds-strong text-ds-text">
                    <span className="inline-flex items-center gap-ds-xs">
                      <button
                        type="button"
                        title="Drag to reorder, or use the Up and Down arrow keys"
                        aria-label={`Reorder ${label} group`}
                        className="inline-grid size-ds-control cursor-grab touch-none place-items-center rounded-ds-base text-ds-text-secondary hover:bg-ds-bg-layout focus-visible:outline-2 focus-visible:outline-ds-primary active:cursor-grabbing disabled:cursor-default"
                        disabled={Boolean(stageDraft)}
                        onPointerDown={(event) => startDrag(event, phaseTarget, label)}
                        onPointerMove={trackDrag}
                        onPointerUp={finishDrag}
                        onLostPointerCapture={clearDrag}
                        onKeyDown={(event) => moveWithKeyboard(event, phaseIndex, phaseOrder.length, (to) => movePhase(phase, to))}
                      >
                        <GripVertical className="size-ds-base" aria-hidden="true" />
                      </button>
                      <Icon className="size-ds-base text-ds-primary-text-active" aria-hidden="true" />{label}
                    </span>
                  </legend>
                  {group.filter((stage) => stage.id !== stageDraft?.id).map((stage) => {
                    const index = group.indexOf(stage);
                    const stageTarget = { type: "stage", phase, id: stage.id } as const;
                    return (
                      <div
                        key={stage.id}
                        data-reorder-stage={stage.id}
                        data-insert={dropTarget?.type === "stage" && dropTarget.id === stage.id ? dropTarget.side : undefined}
                        className={`flex flex-wrap items-center justify-between gap-ds-xs rounded-ds-lg bg-ds-bg-layout px-ds-sm py-ds-xs ${INSERTION_LINE}`}
                      >
                        <button
                          type="button"
                          title="Drag to reorder, or use the Up and Down arrow keys"
                          aria-label={`Reorder ${stage.name} stage`}
                          className="inline-grid size-ds-control cursor-grab touch-none place-items-center rounded-ds-base text-ds-text-secondary hover:bg-ds-bg-container focus-visible:outline-2 focus-visible:outline-ds-primary active:cursor-grabbing disabled:cursor-default"
                          disabled={Boolean(stageDraft)}
                          onPointerDown={(event) => startDrag(event, stageTarget, stage.name)}
                          onPointerMove={trackDrag}
                          onPointerUp={finishDrag}
                          onLostPointerCapture={clearDrag}
                          onKeyDown={(event) => moveWithKeyboard(event, index, group.length, (to) => moveStage(phase, stage.id, to))}
                        >
                          <GripVertical className="size-ds-base" aria-hidden="true" />
                        </button>
                        <span className="min-w-0 flex-1 text-ds-base font-normal wrap-anywhere">{stage.name}</span>
                        <div className="flex items-center gap-ds-xxs">
                          <Button type="button" variant="ghost" size="icon" aria-label={`Move ${stage.name} up`} disabled={Boolean(stageDraft) || index === 0} onClick={() => moveStage(phase, stage.id, index - 1)}><ArrowUp className="size-ds-base" /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Move ${stage.name} down`} disabled={Boolean(stageDraft) || index === group.length - 1} onClick={() => moveStage(phase, stage.id, index + 1)}><ArrowDown className="size-ds-base" /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${stage.name}`} disabled={Boolean(stageDraft)} onClick={() => openStage(stage)}><Pencil className="size-ds-base" /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${stage.name}`} disabled={Boolean(stageDraft)} onClick={() => { setStages((current) => current.filter((item) => item.id !== stage.id)); setStagesChanged(true); }}><Trash2 className="size-ds-base" /></Button>
                        </div>
                      </div>
                    );
                  })}
                  {stageDraft?.phase === phase ? (
                    <form className="grid gap-ds-sm rounded-ds-lg bg-ds-bg-layout p-ds-sm" onSubmit={saveStage}>
                      <div className="grid gap-ds-sm sm:grid-cols-2">
                        <Field label="Stage name" error={stageError}>
                          <Input autoFocus required value={stageDraft.name} onChange={(event) => setStageDraft({ ...stageDraft, name: event.target.value })} />
                        </Field>
                        <Field label="Stage type">
                          <Select value={phase} onChange={(event) => {
                            const nextPhase = event.target.value as PipelinePhase;
                            setStageDraft({ ...stageDraft, phase: nextPhase, kind: PIPELINE_PHASES[nextPhase].kind });
                          }}>
                            {STAGES.map(([value]) => <option key={value} value={value}>{PIPELINE_PHASES[value].label}</option>)}
                          </Select>
                        </Field>
                      </div>
                      <Field label="Evaluation criteria (optional)">
                        <Input value={stageDraft.criteria} onChange={(event) => setStageDraft({ ...stageDraft, criteria: event.target.value })} />
                      </Field>
                      <div className="flex gap-ds-xs">
                        <Button type="submit" size="sm">Done</Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setStageDraft(null)}>Cancel stage</Button>
                      </div>
                    </form>
                  ) : null}
                  <Button type="button" variant="secondary" size="sm" className="border-dashed text-ds-primary-text-active" disabled={Boolean(stageDraft)} aria-label={`Add stage to ${label}`} onClick={() => openStage({ id: uid(), name: "", criteria: "", phase, kind })}>
                      <Plus className="size-ds-base" aria-hidden="true" /> Add stage
                  </Button>
                </fieldset>
              );
            })}
            {error ? <p role="alert" className="text-ds-base text-ds-red-7">{error}</p> : null}
            <DialogFooter className="border-t border-ds-border pt-ds-base">
              <Button type="button" variant="ghost" disabled={mutation.isPending || Boolean(stageDraft)} onClick={() => { setError(""); setStep("details"); }}>Back</Button>
              <Button type="button" variant="secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</Button>
              <Button type="button" disabled={mutation.isPending || Boolean(stageDraft)} onClick={saveWorkflow}>
                {mutation.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </div>
        )}
        {dragPreview ? createPortal(
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-[100] flex max-w-ds-cascader items-center gap-ds-xs rounded-ds-lg border border-ds-primary-border bg-ds-bg-container px-ds-sm py-ds-xs text-ds-base font-ds-strong text-ds-text shadow-ds-secondary backdrop-blur-sm"
            style={{ left: dragPreview.x, top: dragPreview.y }}
          >
            <GripVertical className="size-ds-base shrink-0 text-ds-primary-text-active" />
            <span className="truncate">{dragPreview.label}</span>
          </div>,
          document.body,
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
