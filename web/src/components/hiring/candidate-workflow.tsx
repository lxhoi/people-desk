"use client";

import Link from "next/link";
import { CalendarClock, CircleX, ClipboardCheck, Filter } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  AcceptNextStageDialog,
  AssessmentFormDialog,
  DeclineCandidateDialog,
  PreviewAssessmentDialog,
} from "@/components/hiring/candidate-modals";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, RowActionsMenu } from "@/components/ui/dropdown-menu";
import { matchesFilters, SavedFilterBar, type FilterClause, type FilterField } from "@/components/ui/saved-filter-bar";
import { Select } from "@/components/ui/input";
import { useAppMutation, useAppState } from "@/lib/queries";
import { OUTCOME_LABELS, RATING_LABELS } from "@/lib/seed";
import type { Assessment } from "@/lib/types";
import { cn, formatCount, formatDateTime, initials } from "@/lib/utils";
import { isHiringAdmin } from "@/lib/permissions";
import { AccessDenied } from "@/components/access-denied";
import { HeaderUtilities, PAGE_HEADER_CLASS } from "@/components/app-shell";

const CANDIDATE_FILTER_FIELDS: FilterField[] = [
  { id: "name", label: "Candidate", type: "text", operators: ["contains", "does not contain", "equals", "is not"] },
  { id: "email", label: "Email", type: "text", operators: ["contains", "does not contain", "equals", "is not"] },
  { id: "outcome", label: "Status", type: "select", options: ["active", "hired", "rejected"] },
  { id: "created", label: "Applied date", type: "date", operators: ["equals", "is after", "is before"] },
];

export function CandidateWorkflow({ jobId: embeddedJobId }: { jobId?: string }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();

  const jobId = embeddedJobId ?? (searchParams.get("job") || state.hiring.jobs[0]?.id || "");
  const candidateId = searchParams.get("candidate") || "";
  const [candidateFilters, setCandidateFilters] = useState<FilterClause[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [candidateSection, setCandidateSection] = useState<"profile" | "activity" | "inbox">("profile");

  const [acceptOpen, setAcceptOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [previewAssessment, setPreviewAssessment] = useState<Assessment | null>(null);

  if (!isHiringAdmin(state.role)) {
    return <AccessDenied message="The candidate workflow is managed by Admin / HR." />;
  }

  const job = state.hiring.jobs.find((j) => j.id === jobId) ?? (embeddedJobId ? undefined : state.hiring.jobs[0]);
  const requestedStage = searchParams.get("stage");
  const stageFilter = requestedStage && job?.stages.some((_, index) => String(index) === requestedStage)
    ? requestedStage : "all";

  const pipelineUrl = (stage: string, candidate?: string) => {
    const params = embeddedJobId
      ? new URLSearchParams({ tab: "candidates" })
      : new URLSearchParams({ job: job?.id ?? "" });
    if (stage !== "all") params.set("stage", stage);
    if (candidate) params.set("candidate", candidate);
    const path = embeddedJobId ? `/hiring/jobs/${embeddedJobId}` : "/hiring/pipeline";
    return `${path}?${params}`;
  };

  const selectStage = (stage: string) => {
    setCandidateSection("profile");
    router.replace(pipelineUrl(stage), { scroll: false });
  };

  const jobCandidates = state.hiring.applications.filter((a) => a.job === job?.id);
  const candidates = jobCandidates.filter(
    (a) => (stageFilter === "all" || String(a.stage) === stageFilter) && matchesFilters(a, candidateFilters, CANDIDATE_FILTER_FIELDS)
  );
  const selected =
    candidates.find((c) => c.id === candidateId) ?? candidates[0] ?? null;

  const handleGrade = async (result: "Passed" | "Failed") => {
    if (!selected) return;
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((a) => a.id === selected.id);
      if (!target || !target.tests[target.stage]) return;
      target.tests[target.stage].result = result;
      target.events.unshift({
        date: new Date().toISOString(),
        message: `Assessment graded: ${result}.`,
      });
    });
    notify(`Assessment graded as ${result}.`);
  };

  const handleInterviewStatus = async (status: "Completed" | "Cancelled") => {
    if (!selected) return;
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((a) => a.id === selected.id);
      if (!target || !target.interviews[target.stage]) return;
      target.interviews[target.stage].status = status;
      target.events.unshift({
        date: new Date().toISOString(),
        message: `Interview ${status.toLowerCase()}.`,
      });
    });
    notify(`Interview marked ${status.toLowerCase()}.`);
  };

  const filterButton = (
    <Button type="button" variant="secondary" size="sm" className="shrink-0" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)}>
      <Filter className="size-ds-base" aria-hidden="true" />
      Filters{candidateFilters.length ? ` (${candidateFilters.length})` : ""}
    </Button>
  );
  const filters = filtersOpen ? (
    <SavedFilterBar scope="candidates" fields={CANDIDATE_FILTER_FIELDS} clauses={candidateFilters} onClausesChange={setCandidateFilters} onUndoClear={setCandidateFilters} canSeeShared={state.role === "admin"} />
  ) : null;

  return (
    <section
      id={embeddedJobId ? "candidate-workflow" : undefined}
      aria-label="Candidate workflow"
      className={cn("grid min-w-0 scroll-mt-ds-xxl", embeddedJobId ? "rounded-ds-xl border border-ds-border bg-ds-bg-container" : "gap-ds-base")}
    >
      {!embeddedJobId ? (
        <header className={PAGE_HEADER_CLASS}>
          <div>
            <nav aria-label="Breadcrumb" className="mb-ds-xs flex items-center gap-ds-xs text-ds-sm text-ds-text-secondary">
              <Link href="/hiring" className="font-ds-strong text-ds-primary-text-active hover:underline">Hiring</Link>
              <span aria-hidden="true">/</span>
              {job ? <Link href={`/hiring/jobs/${job.id}`} className="font-ds-strong text-ds-primary-text-active hover:underline">{job.title}</Link> : null}
            </nav>
            <h1 className="mt-ds-xxs text-ds-h3 font-ds-strong text-ds-text">
              Candidate workflow
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-ds-xs">
            <Select
              aria-label="Select job"
              value={job?.id ?? ""}
              onChange={(e) => router.push(`/hiring/pipeline?job=${e.target.value}`)}
              className="w-ds-list-content"
            >
              {state.hiring.jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </Select>
            <Button asChild variant="secondary">
              <Link href={job ? `/hiring/jobs/${job.id}` : "/hiring"}>Manage job</Link>
            </Button>
            <HeaderUtilities />
          </div>
        </header>
      ) : null}
      {!embeddedJobId ? (
        <>
          <div className="flex justify-end">{filterButton}</div>
          {filters}
        </>
      ) : null}

      <section
        aria-label="Hiring stages"
        className={cn(
          "flex min-w-0 items-center gap-ds-sm border-b",
          embeddedJobId ? "rounded-t-ds-xl border-ds-border bg-ds-bg-layout px-ds-sm sm:px-ds-base" : "border-ds-border",
        )}
      >
        <div className="flex min-w-0 flex-1 gap-ds-lg overflow-x-auto" role="tablist" aria-label="Filter candidates by stage">
          <button type="button" role="tab" aria-selected={stageFilter === "all"} onClick={() => selectStage("all")} className={`min-w-fit border-b-(length:--ds-line-width-bold) px-ds-xxs py-ds-sm text-left text-ds-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ds-primary ${stageFilter === "all" ? "border-ds-primary text-ds-primary-text-active" : "border-transparent text-ds-text-secondary hover:text-ds-text"}`}><span className="block font-ds-strong">All candidates</span><span className="mt-ds-xxs block text-ds-sm tabular-nums text-ds-text-secondary">{formatCount(jobCandidates.length)} total</span></button>
          {job?.stages.map((stage, idx) => { const count = jobCandidates.filter((a) => a.stage === idx && a.outcome === "active").length; const active = stageFilter === String(idx); return <button key={stage.id} type="button" role="tab" aria-selected={active} onClick={() => selectStage(String(idx))} className={`min-w-fit border-b-(length:--ds-line-width-bold) px-ds-xxs py-ds-sm text-left text-ds-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ds-primary ${active ? "border-ds-primary text-ds-primary-text-active" : "border-transparent text-ds-text-secondary hover:text-ds-text"}`}><span className="block max-w-ds-list-content truncate font-ds-strong" title={stage.name}>{stage.name}</span><span className="mt-ds-xxs block text-ds-sm tabular-nums text-ds-text-secondary">{formatCount(count)} active</span></button>; })}
        </div>
        {embeddedJobId ? filterButton : null}
      </section>
      {embeddedJobId && filtersOpen ? (
        <div className="min-w-0 border-b border-ds-border bg-ds-bg-layout px-ds-sm py-ds-xs sm:px-ds-base">{filters}</div>
      ) : null}

      <div className={cn(
        "grid min-h-ds-screen-sm overflow-hidden lg:grid-cols-[var(--spacing-ds-sidebar-lg)_minmax(0,1fr)]",
        embeddedJobId ? "rounded-b-ds-xl" : "rounded-ds-xl border border-ds-border bg-ds-bg-container",
      )}>
        <aside className="min-w-0 border-b border-ds-border-secondary lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-ds-border-secondary px-ds-base py-ds-sm">
            <h2 className="text-ds-base font-ds-strong text-ds-text">Applicants</h2>
            <span className="text-ds-sm tabular-nums text-ds-text-secondary">{formatCount(candidates.length)} shown</span>
          </div>
          <div className="max-h-ds-modal-md overflow-y-auto">
            {candidates.length ? candidates.map((item) => { const active = selected?.id === item.id; const outcomeClass = item.outcome === "hired" ? "text-ds-green-8" : item.outcome === "rejected" ? "text-ds-red-7" : "text-ds-primary-text-active"; return <button key={item.id} type="button" onClick={() => { setCandidateSection("profile"); router.push(pipelineUrl(stageFilter, item.id), { scroll: false }); }} aria-current={active ? "true" : undefined} className={`flex w-full items-start gap-ds-sm border-b border-ds-border-secondary px-ds-base py-ds-base text-left transition-colors ${active ? "bg-ds-primary-bg shadow-[inset_var(--ds-line-width-focus)_0_0_var(--color-ds-primary)]" : "hover:bg-ds-fill-alter"}`}>
              <span className="grid h-ds-control-lg w-ds-control-lg shrink-0 place-items-center rounded-ds-full bg-ds-primary-bg text-ds-base font-ds-strong text-ds-primary-text-active">{initials(item.name)}</span>
              <span className="min-w-0 flex-1"><span className="flex items-start justify-between gap-ds-xs"><span className="truncate text-ds-base font-ds-strong text-ds-text" title={item.name}>{item.name}</span><span className={`shrink-0 text-ds-sm font-normal ${outcomeClass}`}>{OUTCOME_LABELS[item.outcome]}</span></span><span className="mt-ds-xxs block truncate text-ds-sm text-ds-text-secondary" title={item.email}>{item.email}</span><span className="mt-ds-xs flex items-center justify-between gap-ds-xs text-ds-sm text-ds-text-secondary"><span className="truncate" title={item.stages[item.stage]?.name}>{item.stages[item.stage]?.name}</span><span className="shrink-0 tabular-nums">{formatDateTime(item.created)}</span></span></span>
            </button>; }) : <div className="px-ds-md py-ds-xxl text-center"><p className="text-ds-base text-ds-text-secondary">No candidates match these filters.</p><Button variant="secondary" size="sm" className="mt-ds-sm" onClick={() => { setCandidateFilters([]); selectStage("all"); }}>Clear filters</Button></div>}
          </div>
        </aside>

        {selected ? <section aria-label={`Candidate profile: ${selected.name}`} className="min-w-0">
          <div className="border-b border-ds-border-secondary p-ds-base sm:p-ds-md">
            <div className="flex flex-wrap items-start justify-between gap-ds-sm">
              <div className="flex min-w-0 items-start gap-ds-sm">
                <span className="grid h-ds-xxl w-ds-xxl shrink-0 place-items-center rounded-ds-full bg-ds-primary-bg text-ds-lg font-ds-strong text-ds-primary-text-active">{initials(selected.name)}</span>
                <div className="min-w-0"><h2 className="text-ds-lg font-ds-strong text-ds-text">{selected.name}</h2><p className="mt-ds-xxs break-all text-ds-sm text-ds-text-secondary">{selected.email}</p><p className="mt-ds-xs text-ds-sm text-ds-text-secondary">{selected.stages[selected.stage]?.name ?? "Application"}<span aria-hidden="true"> · </span><span className={selected.outcome === "hired" ? "font-normal text-ds-green-8" : selected.outcome === "rejected" ? "font-normal text-ds-red-7" : "font-normal text-ds-primary-text-active"}>{OUTCOME_LABELS[selected.outcome]}</span></p></div>
              </div>
              {selected.outcome === "active" ? (
                <RowActionsMenu label={`More actions for ${selected.name}`}>
                  <DropdownMenuItem icon={ClipboardCheck} onSelect={() => setAcceptOpen(true)}>Review stage</DropdownMenuItem>
                  {selected.interviews[selected.stage]?.status === "Change requested" ? (
                    <DropdownMenuItem icon={CalendarClock} onSelect={() => setAcceptOpen(true)}>Respond to schedule request</DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem icon={CircleX} destructive onSelect={() => setDeclineOpen(true)}>Decline</DropdownMenuItem>
                </RowActionsMenu>
              ) : null}
            </div>
          </div>
          <nav aria-label="Candidate details" className="flex gap-ds-md border-b border-ds-border-secondary px-ds-base sm:px-ds-md" role="tablist">
            {([ ["profile", "Profile"], ["activity", "Activity"], ["inbox", `Inbox (${selected.messages.length})`] ] as const).map(([tab, label]) => <button key={tab} id={`candidate-tab-${tab}`} type="button" role="tab" aria-controls="candidate-panel" aria-selected={candidateSection === tab} onClick={() => setCandidateSection(tab)} className={`min-h-ds-control-lg border-b-(length:--ds-line-width-bold) px-ds-xxs text-ds-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ds-primary ${candidateSection === tab ? "border-ds-primary text-ds-primary-text-active" : "border-transparent text-ds-text-secondary hover:text-ds-text"}`}>{label}</button>)}
          </nav>
          <div id="candidate-panel" aria-labelledby={`candidate-tab-${candidateSection}`} className="grid gap-ds-base p-ds-base text-ds-base sm:p-ds-md" role="tabpanel">
            {candidateSection === "profile" ? <>
              <section className="border-b border-ds-border-secondary pb-ds-base"><h3 className="text-ds-base font-ds-strong text-ds-text">Application</h3><p className="mt-ds-xs text-ds-text-secondary">{selected.cv}</p><h4 className="mt-ds-base text-ds-sm font-ds-strong text-ds-text-secondary">Application answer</h4><p className="mt-ds-xxs text-ds-text-secondary">{selected.answer}</p>{selected.cvFileData && selected.cvFileName ? <a href={selected.cvFileData} download={selected.cvFileName} className="mt-ds-sm inline-block text-ds-sm font-ds-strong text-ds-primary-text-active underline">Download uploaded resume</a> : null}{selected.coverLetter || selected.coverLetterFileData ? <><h4 className="mt-ds-base text-ds-sm font-ds-strong text-ds-text-secondary">Cover letter</h4>{selected.coverLetter ? <p className="mt-ds-xxs whitespace-pre-line text-ds-text-secondary">{selected.coverLetter}</p> : null}<a href={selected.coverLetterFileData ?? `data:text/plain;charset=utf-8,${encodeURIComponent(selected.coverLetter ?? "")}`} download={selected.coverLetterFileName ?? `${selected.id}-cover-letter.txt`} className="mt-ds-xs block text-ds-sm font-ds-strong text-ds-primary-text-active underline">Download cover letter</a></> : null}<div className="mt-ds-sm"><Link href={`/candidate-portal?token=${encodeURIComponent(selected.token)}`} className="text-ds-sm font-ds-strong text-ds-primary-text-active underline">Open Candidate Portal as {selected.name} →</Link></div></section>
              {selected.reviews[selected.stage] ? <section className="border-b border-ds-border-secondary pb-ds-base"><p className="font-ds-strong">Evaluation: {RATING_LABELS[selected.reviews[selected.stage].rating]}</p><p className="text-ds-sm text-ds-text-secondary">{selected.reviews[selected.stage].notes}</p></section> : null}
              {selected.tests[selected.stage] ? <section className="border-b border-ds-border-secondary pb-ds-base"><p className="font-ds-strong">Assessment: {selected.tests[selected.stage].title}</p><p className="text-ds-sm text-ds-text-secondary">Result: {selected.tests[selected.stage].result ?? "Assigned"}</p>{selected.tests[selected.stage].answers?.length ? <div className="mt-ds-xs grid gap-ds-xxs text-ds-sm text-ds-text-secondary">{selected.tests[selected.stage].answers?.map((ans, idx) => <p key={idx}><strong>A{idx + 1}:</strong> {ans || "(No answer)"}</p>)}</div> : null}{selected.tests[selected.stage].submitted ? <div className="mt-ds-xs flex flex-wrap gap-ds-xs"><Button size="sm" variant="secondary" onClick={() => handleGrade("Passed")}>Mark Passed</Button><Button size="sm" variant="danger" onClick={() => handleGrade("Failed")}>Mark Failed</Button><Button size="sm" onClick={() => setAcceptOpen(true)}>Evaluate stage</Button></div> : null}</section> : null}
              {selected.interviews[selected.stage] ? <section className="pb-ds-xxs"><p className="font-ds-strong">Interview · {selected.interviews[selected.stage].status}</p><p className="text-ds-sm text-ds-text-secondary">Interviewer: {selected.interviews[selected.stage].interviewer ?? "Hiring team"}</p>{selected.interviews[selected.stage].notes ? <p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">Note: {selected.interviews[selected.stage].notes}</p> : null}<div className="mt-ds-xs flex flex-wrap gap-ds-xs"><Button size="sm" variant="secondary" onClick={() => handleInterviewStatus("Completed")}>Mark Completed</Button><Button size="sm" variant="danger" onClick={() => handleInterviewStatus("Cancelled")}>Cancel Interview</Button><Button size="sm" onClick={() => setAcceptOpen(true)}>Evaluate stage</Button></div></section> : null}
            </> : null}
            {candidateSection === "activity" ? <section><h3 className="mb-ds-sm text-ds-base font-ds-strong text-ds-text">Timeline</h3>{selected.events.length ? <ol className="grid border-t border-ds-border-secondary">{selected.events.map((ev, i) => <li key={i} className="flex gap-ds-sm border-b border-ds-border-secondary py-ds-sm"><span className="mt-ds-xs h-ds-xs w-ds-xs shrink-0 rounded-ds-full bg-ds-primary-hover"/><div><p className="font-normal">{ev.message}</p><p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">{formatDateTime(ev.date)}</p></div></li>)}</ol> : <p className="text-ds-sm text-ds-text-secondary">No activity yet.</p>}</section> : null}
            {candidateSection === "inbox" ? <section><h3 className="mb-ds-sm text-ds-base font-ds-strong text-ds-text">Demo Inbox</h3>{selected.messages.length ? <ul className="grid divide-y divide-ds-border-secondary border-y border-ds-border-secondary">{selected.messages.map((m, i) => <li key={i} className="py-ds-sm"><p className="font-ds-strong">{m.subject}</p><p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">{m.body}</p></li>)}</ul> : <p className="text-ds-sm text-ds-text-secondary">No messages queued yet.</p>}</section> : null}
          </div>
        </section> : <div className="grid min-h-ds-sidebar place-items-center lg:col-span-1"><div className="p-ds-xl text-center"><p className="font-ds-strong text-ds-text">No applicants in this stage</p><p className="mt-ds-xxs text-ds-base text-ds-text-secondary">Choose another stage or clear the candidate filters.</p></div></div>}
      </div>

      <AcceptNextStageDialog
        key={`${selected?.id ?? "none"}:${acceptOpen}`}
        candidate={selected}
        job={job}
        mode="current"
        open={acceptOpen}
        onOpenChange={setAcceptOpen}
        onAssessmentAssigned={(candidate) => router.push(pipelineUrl("all", candidate.id), { scroll: false })}
        onPrepareAssessment={(t) => {
          setEditingAssessment(t ?? null);
          setAssessmentModalOpen(true);
        }}
        onPreviewAssessment={(t) => setPreviewAssessment(t)}
      />
      <DeclineCandidateDialog
        candidate={selected}
        job={job}
        open={declineOpen}
        onOpenChange={setDeclineOpen}
      />
      <AssessmentFormDialog
        assessment={editingAssessment}
        open={assessmentModalOpen}
        onOpenChange={setAssessmentModalOpen}
      />
      <PreviewAssessmentDialog
        assessment={previewAssessment}
        open={Boolean(previewAssessment)}
        onOpenChange={(o) => !o && setPreviewAssessment(null)}
      />
    </section>
  );
}
