"use client";

import { ChevronDown, ClipboardCheck, FileText, MessagesSquare } from "lucide-react";
import { useId, useState } from "react";
import { PIPELINE_PHASES } from "@/lib/pipelines";
import { STAGE_KIND_LABELS } from "@/lib/seed";
import type { WorkflowStage } from "@/lib/types";
import { cn } from "@/lib/utils";

const STAGE_ICONS = {
  review: FileText,
  test: ClipboardCheck,
  interview: MessagesSquare,
};

export function WorkflowStageOverview({ name, stages }: { name: string; stages: WorkflowStage[] }) {
  const panelId = useId();
  const [openStageId, setOpenStageId] = useState<string | null>(null);
  const groups: { first: WorkflowStage; stages: WorkflowStage[] }[] = [];

  for (const stage of stages) {
    const previous = groups.at(-1);
    if (previous && stage.phase && stage.phase === previous.first.phase) {
      previous.stages.push(stage);
    } else {
      groups.push({ first: stage, stages: [stage] });
    }
  }

  const selected = groups.find(({ first }) => first.id === openStageId);
  const groupLabel = ({ first, stages }: (typeof groups)[number]) =>
    first.phase && stages.length > 1 ? PIPELINE_PHASES[first.phase].label : first.name;

  return (
    <>
      <div
        role="region"
        aria-label={`${name} stage order`}
        tabIndex={0}
        className="overflow-x-auto rounded-ds-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-primary"
      >
        <ol role="list" className="flex w-max gap-ds-xl">
          {groups.map((group) => {
            const { first, stages } = group;
            const expanded = openStageId === first.id;
            const Icon = STAGE_ICONS[first.kind];
            return (
              <li
                key={first.id}
                className="relative flex w-ds-steps-desc shrink-0 sm:w-ds-dropdown [&:not(:last-child)]:after:absolute [&:not(:last-child)]:after:top-1/2 [&:not(:last-child)]:after:left-full [&:not(:last-child)]:after:w-ds-xl [&:not(:last-child)]:after:border-t [&:not(:last-child)]:after:border-ds-primary-border"
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => setOpenStageId(expanded ? null : first.id)}
                  className={cn(
                    "flex w-full cursor-pointer flex-col items-center justify-center gap-ds-xs rounded-ds-lg border px-ds-sm py-ds-base text-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ds-primary",
                    expanded ? "border-ds-primary bg-ds-primary-bg" : "border-ds-border bg-ds-bg-layout hover:border-ds-primary-border",
                  )}
                >
                  <span className="grid size-ds-xl place-items-center rounded-ds-base bg-ds-primary-bg text-ds-primary-text-active">
                    <Icon className="size-ds-base" aria-hidden="true" />
                  </span>
                  <span className="text-ds-base font-ds-strong text-ds-text wrap-anywhere">{groupLabel(group)}</span>
                  <span className="flex items-center gap-ds-xxs text-ds-sm text-ds-text-secondary">
                    {stages.length > 1 ? `${stages.length} stages` : first.phase ? PIPELINE_PHASES[first.phase].label : STAGE_KIND_LABELS[first.kind]}
                    <ChevronDown aria-hidden="true" className={cn("size-ds-sm", expanded && "rotate-180")} />
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <div id={panelId} hidden={!selected}>
        {selected ? (
          <section aria-label={`${groupLabel(selected)} child stages`} className="mt-ds-base rounded-ds-xl border border-ds-primary-border bg-ds-primary-bg p-ds-base">
            <h3 className="text-ds-base font-ds-strong text-ds-text">Child stages · {groupLabel(selected)}</h3>
            <ol role="list" className="relative mt-ds-sm grid gap-ds-xs border-l border-ds-primary-border pl-ds-base">
              {selected.stages.map((stage, index) => (
                <li key={stage.id} className="relative flex items-start gap-ds-sm rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-sm text-ds-base before:pointer-events-none before:absolute before:top-ds-md before:-left-[calc(var(--spacing-ds-base)+var(--ds-line-width))] before:w-ds-base before:border-t before:border-ds-primary-border">
                  <span aria-hidden="true" className="grid size-ds-lg shrink-0 place-items-center rounded-ds-full bg-ds-primary-bg text-ds-sm font-ds-strong text-ds-primary-text-active">{index + 1}</span>
                  <div className="min-w-0">
                    <p className="font-ds-strong text-ds-text wrap-anywhere">{stage.name}</p>
                    {stage.criteria ? <p className="mt-ds-xxs text-ds-text-secondary wrap-anywhere">{stage.criteria}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    </>
  );
}
