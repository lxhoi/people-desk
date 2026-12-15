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
        className="overflow-x-auto rounded-ds-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ol role="list" className="flex w-max gap-ds-xl">
          {groups.map((group) => {
            const { first, stages } = group;
            const expanded = openStageId === first.id;
            const Icon = STAGE_ICONS[first.kind];
            return (
              <li
                key={first.id}
                className="relative flex w-36 shrink-0 sm:w-40 [&:not(:last-child)]:after:absolute [&:not(:last-child)]:after:top-1/2 [&:not(:last-child)]:after:left-full [&:not(:last-child)]:after:w-7 [&:not(:last-child)]:after:border-t [&:not(:last-child)]:after:border-accent/40"
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => setOpenStageId(expanded ? null : first.id)}
                  className={cn(
                    "flex w-full cursor-pointer flex-col items-center justify-center gap-ds-xs rounded-ds-lg border px-ds-sm py-ds-base text-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
                    expanded ? "border-accent/50 bg-accent-soft" : "border-line bg-background hover:border-accent/40",
                  )}
                >
                  <span className="grid size-ds-xl place-items-center rounded-ds-base bg-accent-soft text-accent-hover">
                    <Icon className="size-ds-base" aria-hidden="true" />
                  </span>
                  <span className="text-ds-base font-semibold text-foreground wrap-anywhere">{groupLabel(group)}</span>
                  <span className="flex items-center gap-ds-xxs text-ds-sm text-muted">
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
          <section aria-label={`${groupLabel(selected)} child stages`} className="mt-ds-base rounded-ds-xl border border-accent/20 bg-accent-soft/40 p-ds-base">
            <h3 className="text-ds-base font-semibold text-foreground">Child stages · {groupLabel(selected)}</h3>
            <ol role="list" className="relative mt-ds-sm grid gap-ds-xs border-l border-accent/30 pl-ds-base">
              {selected.stages.map((stage, index) => (
                <li key={stage.id} className="relative flex items-start gap-ds-sm rounded-ds-lg border border-line bg-surface px-ds-sm py-ds-sm text-ds-base before:pointer-events-none before:absolute before:top-[1.35rem] before:-left-[17px] before:w-ds-base before:border-t before:border-accent/30">
                  <span aria-hidden="true" className="grid size-ds-lg shrink-0 place-items-center rounded-ds-full bg-accent-soft text-ds-sm font-semibold text-accent-hover">{index + 1}</span>
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground wrap-anywhere">{stage.name}</p>
                    {stage.criteria ? <p className="mt-ds-xxs text-muted wrap-anywhere">{stage.criteria}</p> : null}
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
