"use client";

import { ArrowDown, ArrowUp, Check, ClipboardCheck, FileText, MessagesSquare, Pencil, Phone, Plus, Trash2, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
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
import { PIPELINE_PHASES } from "@/lib/pipelines";
import { useAppMutation, useAppState } from "@/lib/queries";
import type { PipelinePhase, Workflow, WorkflowStage } from "@/lib/types";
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

const CUSTOM_STAGES = STAGES.slice(2);
const STARTER_STAGES: WorkflowStage[] = [
  { id: "sourced", name: "Sourced", kind: "review", phase: "sourced", criteria: "Review the candidate’s background." },
  { id: "applied", name: "Applied", kind: "review", phase: "applied", criteria: "Review the submitted application." },
];

function importedPhase(stage: WorkflowStage, index: number, total: number): PipelinePhase {
  if (stage.phase) return stage.phase;
  if (stage.kind === "test") return "assessment";
  if (stage.kind === "interview") return "interview";
  return index === total - 1 && index > 0 ? "offer" : "phone-screen";
}

export function CreatePipelineDialog({ onClose }: { onClose: () => void }) {
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();
  const [step, setStep] = useState<"details" | "stages">("details");
  const [name, setName] = useState("");
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [stages, setStages] = useState<WorkflowStage[]>([]);
  const [stageDraft, setStageDraft] = useState<WorkflowStage | null>(null);
  const [importId, setImportId] = useState("");
  const [error, setError] = useState("");
  const [stageError, setStageError] = useState("");
  const departments = [...new Set(state.hiring.jobs.map((job) => job.department).filter(Boolean))].sort();
  const nameTaken = (workflows: Workflow[]) => workflows.some(
    (workflow) => workflow.name.trim().toLowerCase() === name.trim().toLowerCase(),
  );

  const proceed = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (name.trim().length < 2 || nameTaken(state.hiring.workflows)) {
      setError(name.trim().length < 2 ? "Enter a pipeline name." : "Choose a unique pipeline name.");
      return;
    }
    setError("");
    setStep("stages");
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
  };

  const moveStage = (id: string, offset: number) => {
    setStages((current) => {
      const from = current.findIndex((stage) => stage.id === id);
      if (from < 0) return current;
      const group = current.filter((stage) => stage.phase === current[from].phase);
      const neighbor = group[group.findIndex((stage) => stage.id === id) + offset];
      if (!neighbor) return current;
      const to = current.indexOf(neighbor);
      const reordered = [...current];
      [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
      return reordered;
    });
  };

  const importStages = () => {
    const source = state.hiring.workflows.find((workflow) => workflow.id === importId);
    if (!source) return;
    const imported = source.stages.flatMap((stage, index) => {
      const phase = importedPhase(stage, index, source.stages.length);
      return phase === "sourced" || phase === "applied" ? [] : [{ ...stage, id: uid(), phase }];
    });
    setStages((current) => [...current, ...imported]);
    setImportId("");
    notify(imported.length ? "Stages added from pipeline." : "This pipeline only contains the starter stages.");
  };

  const savePipeline = async () => {
    setError("");
    try {
      await mutation.mutateAsync((draft) => {
        if (nameTaken(draft.hiring.workflows)) throw new Error("Choose a unique pipeline name.");
        draft.hiring.workflows.push({
          id: uid(),
          name: name.trim(),
          department: department || undefined,
          location: location.trim() || undefined,
          stages: [...STARTER_STAGES, ...CUSTOM_STAGES.flatMap(([phase]) => stages.filter((stage) => stage.phase === phase))],
        });
      });
      notify("Pipeline created.");
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the pipeline.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !mutation.isPending) onClose(); }}>
      <DialogContent className="w-[min(880px,calc(100vw-28px))] gap-0 p-0">
        <DialogHeader className="border-b border-line px-6 py-5 pr-14">
          <DialogTitle>{step === "details" ? "Create new pipeline" : "Add or edit pipeline stages"}</DialogTitle>
          <DialogDescription>
            {step === "details" ? "Name the pipeline and choose where it can be used." : name.trim()}
          </DialogDescription>
        </DialogHeader>

        {step === "details" ? (
          <form className="grid gap-5 px-6 py-5" onSubmit={proceed}>
            <Field label="New pipeline name" error={error}>
              <Input autoFocus required value={name} onChange={(event) => { setName(event.target.value); setError(""); }} placeholder="e.g. Product Hiring" />
            </Field>
            <div className="grid gap-4 rounded-xl bg-background p-4 sm:grid-cols-2">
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
            <div className="min-w-0 overflow-x-auto pb-1">
              <ol role="list" aria-label="Pipeline stage types" className="flex w-max gap-3">
                {STAGES.map(([phase, Icon]) => (
                  <li key={phase} className="flex w-24 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-background px-2 py-3 text-center text-xs text-muted">
                    <Icon className="size-4 text-accent-hover" aria-hidden="true" />
                    {PIPELINE_PHASES[phase].label}
                  </li>
                ))}
              </ol>
            </div>
            <DialogFooter className="border-t border-line pt-4">
              <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
              <Button type="submit">Save and proceed</Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="grid min-w-0 gap-4 px-6 py-5">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-48 flex-1">
                <Field label="Import stages from another pipeline">
                  <Select value={importId} disabled={Boolean(stageDraft)} onChange={(event) => setImportId(event.target.value)}>
                    <option value="">Select a pipeline</option>
                    {state.hiring.workflows.map((workflow) => <option key={workflow.id} value={workflow.id}>{workflow.name}</option>)}
                  </Select>
                </Field>
              </div>
              <Button type="button" variant="secondary" disabled={!importId || Boolean(stageDraft)} onClick={importStages}>Import stages</Button>
            </div>

            {STAGES.map(([phase, Icon]) => {
              const { label, kind } = PIPELINE_PHASES[phase];
              const group = stages.filter((stage) => stage.phase === phase);
              const editable = phase !== "sourced" && phase !== "applied";
              return (
                <fieldset key={phase} className="grid min-w-0 gap-2 rounded-xl border border-line p-3">
                  <legend className="px-2 text-sm font-semibold text-foreground">
                    <span className="inline-flex items-center gap-2"><Icon className="size-4 text-accent-hover" aria-hidden="true" />{label}</span>
                  </legend>
                  {!editable ? <p className="rounded-lg bg-background px-3 py-2 text-sm text-muted">{label}</p> : null}
                  {group.filter((stage) => stage.id !== stageDraft?.id).map((stage) => {
                    const index = group.indexOf(stage);
                    return (
                      <div key={stage.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background px-3 py-2">
                        <span className="min-w-0 flex-1 text-sm font-medium wrap-anywhere">{stage.name}</span>
                        <div className="flex items-center gap-0.5">
                          <Button type="button" variant="ghost" size="icon" aria-label={`Move ${stage.name} up`} disabled={Boolean(stageDraft) || index === 0} onClick={() => moveStage(stage.id, -1)}><ArrowUp className="size-4" /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Move ${stage.name} down`} disabled={Boolean(stageDraft) || index === group.length - 1} onClick={() => moveStage(stage.id, 1)}><ArrowDown className="size-4" /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${stage.name}`} disabled={Boolean(stageDraft)} onClick={() => openStage(stage)}><Pencil className="size-4" /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${stage.name}`} disabled={Boolean(stageDraft)} onClick={() => setStages((current) => current.filter((item) => item.id !== stage.id))}><Trash2 className="size-4" /></Button>
                        </div>
                      </div>
                    );
                  })}
                  {stageDraft?.phase === phase ? (
                    <form className="grid gap-3 rounded-lg bg-background p-3" onSubmit={saveStage}>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Stage name" error={stageError}>
                          <Input autoFocus required value={stageDraft.name} onChange={(event) => setStageDraft({ ...stageDraft, name: event.target.value })} />
                        </Field>
                        <Field label="Stage type">
                          <Select value={phase} onChange={(event) => {
                            const nextPhase = event.target.value as PipelinePhase;
                            setStageDraft({ ...stageDraft, phase: nextPhase, kind: PIPELINE_PHASES[nextPhase].kind });
                          }}>
                            {CUSTOM_STAGES.map(([value]) => <option key={value} value={value}>{PIPELINE_PHASES[value].label}</option>)}
                          </Select>
                        </Field>
                      </div>
                      <Field label="Evaluation criteria (optional)">
                        <Input value={stageDraft.criteria} onChange={(event) => setStageDraft({ ...stageDraft, criteria: event.target.value })} />
                      </Field>
                      <div className="flex gap-2">
                        <Button type="submit" size="sm">Done</Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setStageDraft(null)}>Cancel stage</Button>
                      </div>
                    </form>
                  ) : null}
                  {editable ? (
                    <Button type="button" variant="secondary" size="sm" className="border-dashed text-accent-hover" disabled={Boolean(stageDraft)} aria-label={`Add stage to ${label}`} onClick={() => openStage({ id: uid(), name: "", criteria: "", phase, kind })}>
                      <Plus className="size-4" aria-hidden="true" /> Add stage
                    </Button>
                  ) : null}
                </fieldset>
              );
            })}
            {error ? <p role="alert" className="text-sm text-[#9f2338]">{error}</p> : null}
            <DialogFooter className="border-t border-line pt-4">
              <Button type="button" variant="ghost" disabled={mutation.isPending || Boolean(stageDraft)} onClick={() => { setError(""); setStep("details"); }}>Back</Button>
              <Button type="button" variant="secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</Button>
              <Button type="button" disabled={mutation.isPending || Boolean(stageDraft)} onClick={savePipeline}>
                {mutation.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
