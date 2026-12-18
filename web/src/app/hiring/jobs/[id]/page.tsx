"use client";

import { Archive, ArrowUpRight, CalendarClock, ChevronDown, CircleCheck, CircleX, Download, FilePen, Pencil, Send, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import {
  AcceptNextStageDialog,
  AssessmentFormDialog,
  CandidateProfileDialog,
  DeclineCandidateDialog,
  JobFormDialog,
  PreviewAssessmentDialog,
} from "@/components/hiring/candidate-modals";
import { CandidateWorkflow } from "@/components/hiring/candidate-workflow";
import { JobDescriptionContent } from "@/components/hiring/job-description-content";
import { WorkflowBuilderDialog } from "@/components/hiring/workflow-builder-dialog";
import { WorkflowStageOverview } from "@/components/hiring/workflow-stage-overview";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  RowActionsMenu,
} from "@/components/ui/dropdown-menu";
import { useAppMutation, useAppState } from "@/lib/queries";
import { buildJdText, JOB_STATUS_LABELS, OUTCOME_LABELS } from "@/lib/seed";
import type { Assessment, CandidateApplication, JobLifecycleStatus } from "@/lib/types";
import { fitLabel, scoreCandidateFit } from "@/lib/top-fits";
import { formatCount, initials } from "@/lib/utils";
import { canAccess, isHiringAdmin } from "@/lib/permissions";
import { AccessDenied } from "@/components/access-denied";
import { InterviewerJobDetail } from "@/components/hiring/interviewer-view";

const CANDIDATE_PREVIEW_LIMIT = 3;

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeDetailTab = requestedTab === "pipeline" || requestedTab === "interview-plan"
    ? "pipeline"
    : requestedTab === "candidates" ? "candidates" : requestedTab === "top-fits" ? "top-fits" : "overview";
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();

  const job = state.hiring.jobs.find((j) => j.id === id);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [jobEditorOpen, setJobEditorOpen] = useState(false);
  const [workflowEditorOpen, setWorkflowEditorOpen] = useState(false);
  const [expandedCandidateListJobId, setExpandedCandidateListJobId] = useState<string | null>(null);
  const [jobDescriptionExpanded, setJobDescriptionExpanded] = useState(true);

  const [profileCandidate, setProfileCandidate] = useState<CandidateApplication | null>(null);
  const [acceptCandidate, setAcceptCandidate] = useState<CandidateApplication | null>(null);
  const [acceptMode, setAcceptMode] = useState<"next" | "current">("next");
  const [declineCandidate, setDeclineCandidate] = useState<CandidateApplication | null>(null);

  const [assessmentFormOpen, setAssessmentFormOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [previewAssessment, setPreviewAssessment] = useState<Assessment | null>(null);

  if (!canAccess(state.role, "hiring")) {
    return <AppShell><AccessDenied message="Hiring is available to Managers and Admin / HR." /></AppShell>;
  }
  if (!isHiringAdmin(state.role)) {
    return (
      <AppShell>
        {job ? <InterviewerJobDetail job={job} /> : <AccessDenied message="This job is not available." />}
      </AppShell>
    );
  }

  if (!job) {
    return (
      <AppShell>
        <Card>
          <CardContent className="p-ds-xl text-center">
            <h1 className="text-ds-xl font-ds-strong">Job description not found</h1>
            <Button asChild className="mt-ds-base" variant="secondary">
              <Link href="/hiring">← Back to Job list</Link>
            </Button>
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const candidates = state.hiring.applications
    .filter((a) => a.job === job.id)
    .sort((a, b) => b.stage - a.stage);
  const candidateListExpanded = expandedCandidateListJobId === job.id;
  const visibleCandidates = candidateListExpanded ? candidates : candidates.slice(0, CANDIDATE_PREVIEW_LIMIT);
  const activeCandidates = candidates.filter((candidate) => candidate.outcome === "active");
  const rankedCandidates = activeCandidates
    .map((candidate) => ({ candidate, fit: scoreCandidateFit(candidate, job) }))
    .sort((a, b) => b.fit.score - a.fit.score);

  const jdHref = `data:text/plain;charset=utf-8,${encodeURIComponent(buildJdText(job))}`;
  const lifecycleStatus: JobLifecycleStatus = job.lifecycleStatus ?? (job.status === "draft" ? "draft" : "open");
  const canOpenJob = Boolean(job.title.trim() && job.department.trim() && job.location.trim() && job.description.trim() && job.workflow && job.stages.length);

  const changeLifecycleStatus = async (status: JobLifecycleStatus) => {
    if (status === "open" && !canOpenJob) {
      notify("Complete the job title, department, location, description and workflow before opening this job.");
      return;
    }
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.jobs.find((item) => item.id === job.id);
      if (target) {
        target.lifecycleStatus = status;
        if (status === "closed") target.status = "unpublished";
      }
    });
    notify(`${job.title} is now ${status === "closed" ? "Archived" : status === "open" ? "Open" : "Draft"}.`);
  };

  const handleToggleStatus = async () => {
    const next = job.status === "published" ? "unpublished" : "published";
    if (next === "published" && lifecycleStatus !== "open") {
      notify("Open this job before publishing its posting.");
      return;
    }
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.jobs.find((j) => j.id === job.id);
      if (target) target.status = next;
    });
    notify(`${job.title} ${next}.`);
  };

  const handleDeleteJob = async () => {
    await mutation.mutateAsync((draft) => {
      draft.hiring.jobs = draft.hiring.jobs.filter((j) => j.id !== job.id);
      draft.hiring.applications = draft.hiring.applications.filter((a) => a.job !== job.id);
    });
    setConfirmDeleteOpen(false);
    notify(`${job.title} deleted.`);
    router.push("/hiring");
  };

  return (
    <AppShell>
      <div className="grid gap-ds-md">
        <div>
          <Link href="/hiring" className="text-ds-base font-ds-strong text-ds-primary-text-active hover:underline">
            ← Back to Job list
          </Link>
        </div>

        <section aria-labelledby="job-overview-title" className="rounded-ds-xl border border-ds-border bg-ds-bg-container px-ds-md sm:px-ds-lg">
          <header className="flex flex-wrap items-center justify-between gap-ds-base py-ds-md">
            <div>
              <h1 id="job-overview-title" className="text-ds-h3 font-ds-strong text-ds-text">{job.title}</h1>
              <p className="mt-ds-xs text-ds-base text-ds-text-secondary">{job.department} · {job.location}</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="secondary">Job status: {lifecycleStatus === "closed" ? "Archived" : lifecycleStatus === "open" ? "Open" : "Draft"} <ChevronDown className="size-ds-base" aria-hidden="true" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem icon={CircleCheck} disabled={lifecycleStatus === "open" || !canOpenJob} onSelect={() => changeLifecycleStatus("open")}>
                  <span><span className="block">Mark as Open</span>{!canOpenJob ? <span className="mt-ds-xxs block max-w-ds-sidebar text-ds-sm font-normal text-ds-text-secondary">Missing required job details: title, department, location, description or workflow.</span> : null}</span>
                </DropdownMenuItem>
                <DropdownMenuItem icon={FilePen} disabled={lifecycleStatus === "draft"} onSelect={() => changeLifecycleStatus("draft")}>Mark as Draft</DropdownMenuItem>
                <DropdownMenuItem icon={Archive} disabled={lifecycleStatus === "closed"} destructive onSelect={() => changeLifecycleStatus("closed")}><span><span className="block">Archive</span><span className="mt-ds-xxs block text-ds-sm font-normal">Close this job and hide it from the job list.</span></span></DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>
          <div aria-labelledby="posting-status-title" className="flex flex-wrap items-center justify-between gap-ds-sm border-t border-ds-border py-ds-base">
            <div>
              <h2 id="posting-status-title" className="text-ds-base font-ds-strong text-ds-text">Public posting</h2>
              <p className="mt-ds-xxs text-ds-base text-ds-text-secondary">
                {job.status === "published" ? "Live on the careers site" : JOB_STATUS_LABELS[job.status]}
              </p>
            </div>
            {job.status === "published" ? (
              <Button asChild size="sm" variant="ghost">
                <Link href={`/careers/${job.id}`} target="_blank" rel="noreferrer">
                  View public posting <ArrowUpRight className="size-ds-base" aria-hidden="true" />
                </Link>
              </Button>
            ) : lifecycleStatus === "open" ? (
              <Button size="sm" variant="secondary" onClick={handleToggleStatus}>Publish posting</Button>
            ) : null}
          </div>
        </section>

        <nav aria-label="Job details" className="flex flex-wrap items-center gap-x-ds-lg border-b border-ds-border sm:gap-x-ds-xl">
          {([
            ["overview", "Overview"],
            ["top-fits", "Top-fits"],
            ["candidates", "Candidates"],
            ["pipeline", "Workflow"],
          ] as const).map(([tab, label]) => {
            const selected = activeDetailTab === tab;
            return (
              <Link
                key={label}
                href={tab === "overview" ? `/hiring/jobs/${job.id}` : `/hiring/jobs/${job.id}?tab=${tab}`}
                aria-current={selected ? "page" : undefined}
                className={`py-ds-sm text-ds-base font-ds-strong transition-colors focus-visible:rounded-ds-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ds-primary ${selected ? "text-ds-text" : "text-ds-text-secondary hover:text-ds-text"}`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        {activeDetailTab === "pipeline" ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Workflow</CardTitle>
                <p className="mt-ds-xxs text-ds-base text-ds-text-secondary">
                  {state.hiring.workflows.find((workflow) => workflow.id === job.workflow)?.name ?? "Custom workflow"}
                </p>
              </div>
              {state.role === "admin" ? <Button variant="secondary" onClick={() => setWorkflowEditorOpen(true)}>Edit workflow</Button> : null}
            </CardHeader>
            <CardContent>
              <WorkflowStageOverview name={job.title} stages={job.stages} />
            </CardContent>
          </Card>
        ) : null}

        {activeDetailTab === "candidates" ? <CandidateWorkflow key={job.id} jobId={job.id} /> : null}

        {activeDetailTab === "top-fits" ? (
          <section aria-labelledby="top-fits-title" className="rounded-ds-xl border border-ds-border bg-ds-bg-container px-ds-md py-ds-md sm:px-ds-lg">
            <header>
              <h2 id="top-fits-title" className="text-ds-xl font-ds-strong text-ds-text">Top-fits</h2>
              <p className="mt-ds-xxs text-ds-base text-ds-text-secondary">
                Active candidates ranked by how well their application matches this job description. Review a profile, then accept to move them to the next stage or decline.
              </p>
            </header>
            {rankedCandidates.length ? (
              <ol role="list" className="mt-ds-base divide-y divide-ds-border border-t border-ds-border">
                {rankedCandidates.map(({ candidate: item, fit }, index) => (
                  <li key={item.id} className="flex flex-wrap items-center gap-ds-sm py-ds-base sm:flex-nowrap sm:gap-ds-base">
                    <span className="w-ds-lg shrink-0 text-center text-ds-base font-ds-strong tabular-nums text-ds-text-secondary">{index + 1}</span>
                    <span aria-hidden="true" className="grid size-ds-control-lg shrink-0 place-items-center rounded-ds-full bg-ds-primary-bg text-ds-base font-ds-strong text-ds-primary-text-active">
                      {initials(item.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setProfileCandidate(item)}
                        className="block rounded-ds-sm text-left font-ds-strong text-ds-text hover:text-ds-primary-text-active hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-primary"
                      >
                        {item.name}
                      </button>
                      <p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">
                        {item.stages[item.stage]?.name}
                        {fit.matched.length ? ` · Matches: ${fit.matched.join(", ")}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-ds-lg font-ds-strong tabular-nums text-ds-text">{fit.score}<span className="text-ds-sm font-normal text-ds-text-secondary">/100</span></p>
                      <Badge variant={fit.score >= 75 ? "success" : fit.score >= 50 ? "default" : "muted"}>{fitLabel(fit.score)}</Badge>
                    </div>
                    <div className="flex gap-ds-xs">
                      <Button size="sm" variant="secondary" onClick={() => setProfileCandidate(item)}>Review profile</Button>
                      <Button size="sm" onClick={() => { setAcceptMode("next"); setAcceptCandidate(item); }}>Accept</Button>
                      <Button size="sm" variant="danger" onClick={() => setDeclineCandidate(item)}>Decline</Button>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-ds-base border-t border-ds-border py-ds-md text-ds-base text-ds-text-secondary">No active candidates to rank yet.</p>
            )}
          </section>
        ) : null}

        {activeDetailTab === "overview" ? (
          <section id="candidates-overview" aria-labelledby="candidates-overview-title" className="scroll-mt-ds-xxl rounded-ds-xl border border-ds-border bg-ds-bg-container px-ds-md py-ds-md sm:px-ds-lg">
            <header className="flex flex-wrap items-center justify-between gap-ds-sm">
              <div>
                <h2 id="candidates-overview-title" className="text-ds-xl font-ds-strong text-ds-text">Candidates</h2>
                <p className="mt-ds-xxs text-ds-base tabular-nums text-ds-text-secondary">{formatCount(activeCandidates.length)} active · {formatCount(candidates.length)} total</p>
              </div>
              <Button asChild size="sm" variant="secondary">
                <Link href={`/hiring/jobs/${job.id}?tab=candidates`}>View candidates</Link>
              </Button>
            </header>
            <div role="group" aria-label="Active candidates by stage" className="mt-ds-base overflow-x-auto border-y border-ds-border py-ds-sm">
              <div className="grid" style={{ gridTemplateColumns: `repeat(${Math.max(job.stages.length, 1)}, minmax(130px, 1fr))` }}>
                {job.stages.map((stage, index) => (
                  <div key={stage.id} className="min-w-0 border-l border-ds-border px-ds-sm py-ds-xs first:border-l-0">
                    <p className="truncate text-ds-sm text-ds-text-secondary" title={stage.name}>{stage.name}</p>
                    <p className="mt-ds-xxs text-ds-lg font-ds-strong text-ds-text">
                      {formatCount(activeCandidates.filter((candidate) => candidate.stage === index).length)}
                      <span className="sr-only"> active candidates</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
            {candidates.length ? (
              <ul id="candidate-preview-list" role="list" className="mt-ds-xxs divide-y divide-ds-border">
                {visibleCandidates.map((item) => (
                  <li key={item.id} className="flex items-start gap-ds-sm py-ds-base sm:items-center sm:gap-ds-base sm:py-ds-md">
                    <span aria-hidden="true" className="grid size-ds-control-lg shrink-0 place-items-center rounded-ds-full bg-ds-primary-bg text-ds-base font-ds-strong text-ds-primary-text-active">
                      {initials(item.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setProfileCandidate(item)}
                        className="block cursor-pointer rounded-ds-sm text-left text-ds-lg font-ds-strong text-ds-text wrap-anywhere hover:text-ds-primary-text-active hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-primary"
                      >
                        {item.name}
                      </button>
                      <p className="mt-ds-xxs text-ds-base text-ds-text-secondary wrap-anywhere">{item.email}</p>
                      <div className="mt-ds-xs flex flex-wrap items-center gap-x-ds-xs gap-y-ds-xxs text-ds-sm text-ds-text-secondary">
                        {item.stages[item.stage]?.name}
                        <Badge
                          variant={item.outcome === "hired" ? "success" : item.outcome === "rejected" ? "danger" : "default"}
                        >
                          {OUTCOME_LABELS[item.outcome]}
                        </Badge>
                      </div>
                    </div>
                    {item.outcome === "active" ? (
                      <RowActionsMenu label={`More actions for ${item.name}`}>
                        <DropdownMenuItem
                          icon={CircleCheck}
                          onSelect={() => {
                            setAcceptMode("next");
                            setAcceptCandidate(item);
                          }}
                        >
                          Accept
                        </DropdownMenuItem>
                        {item.interviews[item.stage]?.status === "Change requested" ? (
                          <DropdownMenuItem
                            icon={CalendarClock}
                            onSelect={() => {
                              setAcceptMode("current");
                              setAcceptCandidate(item);
                            }}
                          >
                            Offer new times
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuItem icon={CircleX} destructive onSelect={() => setDeclineCandidate(item)}>
                          Decline
                        </DropdownMenuItem>
                      </RowActionsMenu>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-ds-base border-t border-ds-border py-ds-md text-ds-base text-ds-text-secondary">No candidates for this role yet.</p>
            )}
            {candidates.length > CANDIDATE_PREVIEW_LIMIT ? (
              <div className="flex justify-center py-ds-xs">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-expanded={candidateListExpanded}
                  aria-controls="candidate-preview-list"
                  onClick={() => setExpandedCandidateListJobId(candidateListExpanded ? null : job.id)}
                >
                  {candidateListExpanded ? "Show less" : "Show more"}
                </Button>
              </div>
            ) : null}
          </section>
        ) : null}

        {activeDetailTab === "overview" ? (
          <Card>
            <CardHeader className="border-b border-ds-border">
              <button
                type="button"
                aria-expanded={jobDescriptionExpanded}
                aria-controls="job-description-content"
                onClick={() => setJobDescriptionExpanded((expanded) => !expanded)}
                className="flex items-center gap-ds-xs rounded-ds-sm text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-primary"
              >
                <CardTitle>Job description</CardTitle>
                <ChevronDown aria-hidden="true" className={`size-ds-base text-ds-text-secondary transition-transform ${jobDescriptionExpanded ? "rotate-180" : ""}`} />
              </button>
              <RowActionsMenu label="Job description actions">
                <DropdownMenuItem icon={Download} asChild><a download={`${job.id}-job-description.txt`} href={jdHref}>Download</a></DropdownMenuItem>
                <DropdownMenuItem icon={Pencil} onSelect={() => setJobEditorOpen(true)}>Edit</DropdownMenuItem>
                <DropdownMenuItem icon={job.status === "published" ? Undo2 : Send} disabled={job.status !== "published" && lifecycleStatus !== "open"} onSelect={handleToggleStatus}>
                  {job.status === "published" ? "Unpublish" : "Publish"}
                </DropdownMenuItem>
                <DropdownMenuItem icon={Trash2} destructive onSelect={() => setConfirmDeleteOpen(true)}>Delete</DropdownMenuItem>
              </RowActionsMenu>
            </CardHeader>
            {jobDescriptionExpanded ? <div id="job-description-content"><JobDescriptionContent job={job} /></div> : null}
          </Card>
        ) : null}
      </div>

      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete job description?</DialogTitle>
            <DialogDescription>Delete “{job.title}” and its applications?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmDeleteOpen(false)}>Cancel</Button>
            <Button variant="danger" disabled={mutation.isPending} onClick={handleDeleteJob}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <JobFormDialog job={job} open={jobEditorOpen} onOpenChange={setJobEditorOpen} />
      {workflowEditorOpen ? <WorkflowBuilderDialog job={job} onClose={() => setWorkflowEditorOpen(false)} /> : null}

      <CandidateProfileDialog
        candidate={profileCandidate}
        job={job}
        open={Boolean(profileCandidate)}
        onOpenChange={(o) => !o && setProfileCandidate(null)}
      />

      <AcceptNextStageDialog
        key={`${acceptCandidate?.id ?? "none"}:${acceptMode}:${Boolean(acceptCandidate)}`}
        candidate={acceptCandidate}
        job={job}
        mode={acceptMode}
        open={Boolean(acceptCandidate)}
        onOpenChange={(o) => !o && setAcceptCandidate(null)}
        onAssessmentAssigned={(candidate) => router.push(
          `/hiring/jobs/${job.id}?tab=candidates&candidate=${encodeURIComponent(candidate.id)}#candidate-workflow`,
        )}
        onPrepareAssessment={(test) => {
          setEditingAssessment(test ?? null);
          setAssessmentFormOpen(true);
        }}
        onPreviewAssessment={(test) => setPreviewAssessment(test)}
      />

      <DeclineCandidateDialog
        candidate={declineCandidate}
        job={job}
        open={Boolean(declineCandidate)}
        onOpenChange={(o) => !o && setDeclineCandidate(null)}
      />

      <AssessmentFormDialog
        assessment={editingAssessment}
        open={assessmentFormOpen}
        onOpenChange={setAssessmentFormOpen}
      />

      <PreviewAssessmentDialog
        assessment={previewAssessment}
        open={Boolean(previewAssessment)}
        onOpenChange={(o) => !o && setPreviewAssessment(null)}
      />
    </AppShell>
  );
}
