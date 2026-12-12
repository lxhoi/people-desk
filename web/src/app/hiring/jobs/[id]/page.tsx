"use client";

import { ArrowUpRight, ChevronDown } from "lucide-react";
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
import { buildJdText, getJobDescription, JOB_STATUS_LABELS, OUTCOME_LABELS } from "@/lib/seed";
import type { Assessment, CandidateApplication, JobLifecycleStatus } from "@/lib/types";
import { initials } from "@/lib/utils";

const TOP_FITS_LIMIT = 3;

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeDetailTab = requestedTab === "pipeline" || requestedTab === "interview-plan"
    ? "pipeline"
    : requestedTab === "candidates" ? "candidates" : "overview";
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();

  const job = state.hiring.jobs.find((j) => j.id === id);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [jobEditorOpen, setJobEditorOpen] = useState(false);
  const [workflowEditorOpen, setWorkflowEditorOpen] = useState(false);
  const [expandedTopFitsJobId, setExpandedTopFitsJobId] = useState<string | null>(null);

  const [profileCandidate, setProfileCandidate] = useState<CandidateApplication | null>(null);
  const [acceptCandidate, setAcceptCandidate] = useState<CandidateApplication | null>(null);
  const [acceptMode, setAcceptMode] = useState<"next" | "current">("next");
  const [declineCandidate, setDeclineCandidate] = useState<CandidateApplication | null>(null);

  const [assessmentFormOpen, setAssessmentFormOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [previewAssessment, setPreviewAssessment] = useState<Assessment | null>(null);

  if (state.role !== "admin") {
    return (
      <AppShell>
        <Card>
          <CardContent className="p-8 text-center">
            <h1 className="text-xl font-bold">Access restricted</h1>
            <p className="mt-2 text-sm text-[#625878]">
              Hiring setup requires the Admin / HR demo role.
            </p>
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  if (!job) {
    return (
      <AppShell>
        <Card>
          <CardContent className="p-8 text-center">
            <h1 className="text-xl font-bold">Job description not found</h1>
            <Button asChild className="mt-4" variant="secondary">
              <Link href="/hiring">← Back to job list</Link>
            </Button>
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const candidates = state.hiring.applications
    .filter((a) => a.job === job.id)
    .sort((a, b) => b.stage - a.stage);
  const topFitsExpanded = expandedTopFitsJobId === job.id;
  const visibleTopFits = topFitsExpanded ? candidates : candidates.slice(0, TOP_FITS_LIMIT);

  const details = getJobDescription(job);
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
      <div className="grid gap-5">
        <div>
          <Link href="/hiring" className="text-sm font-semibold text-[#613ae5] hover:underline">
            ← Back to Hiring
          </Link>
        </div>

        <header>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#29213d]">{job.title}</h1>
          <p className="mt-1.5 text-sm text-[#625878]">
            {job.department} · {job.location}
          </p>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="secondary" size="sm" className="mt-3">Job status: {lifecycleStatus === "closed" ? "Archived" : lifecycleStatus === "open" ? "Open" : "Draft"} <ChevronDown className="size-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem disabled={lifecycleStatus === "open" || !canOpenJob} onSelect={() => changeLifecycleStatus("open")}>
                <span><span className="block">Mark as Open</span>{!canOpenJob ? <span className="mt-1 block max-w-60 text-xs font-normal text-[#777680]">Missing required job details: title, department, location, description or workflow.</span> : null}</span>
              </DropdownMenuItem>
              <DropdownMenuItem disabled={lifecycleStatus === "draft"} onSelect={() => changeLifecycleStatus("draft")}>Mark as Draft</DropdownMenuItem>
              <DropdownMenuItem disabled={lifecycleStatus === "closed"} destructive onSelect={() => changeLifecycleStatus("closed")}><span><span className="block">Archive</span><span className="mt-1 block text-xs font-normal">Close this job and hide it from the job list.</span></span></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <section aria-labelledby="public-posting-title" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-5 py-4 sm:px-6">
          <div>
            <h2 id="public-posting-title" className="text-base font-semibold text-foreground">Public job posting</h2>
            <p className="mt-1 text-sm text-muted">
              {job.status === "published" ? "Live on the careers site" : JOB_STATUS_LABELS[job.status]}
            </p>
          </div>
          {job.status === "published" ? (
            <Button asChild size="sm" variant="ghost">
              <Link href={`/careers/${job.id}`} target="_blank" rel="noreferrer">
                View public job posting <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          ) : lifecycleStatus === "open" ? (
            <Button size="sm" variant="secondary" onClick={handleToggleStatus}>Publish posting</Button>
          ) : null}
        </section>

        <nav aria-label="Job details" className="flex flex-wrap items-center gap-x-6 border-b border-line sm:gap-x-8">
          {([
            ["overview", "Overview"],
            ["candidates", "Candidates"],
            ["pipeline", "Workflow"],
          ] as const).map(([tab, label]) => {
            const selected = activeDetailTab === tab;
            return (
              <Link
                key={label}
                href={tab === "overview" ? `/hiring/jobs/${job.id}` : `/hiring/jobs/${job.id}?tab=${tab}`}
                aria-current={selected ? "page" : undefined}
                className={`py-3 text-sm font-semibold transition-colors focus-visible:rounded-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${selected ? "text-foreground" : "text-muted hover:text-foreground"}`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        {activeDetailTab === "overview" ? (
          <Card>
            <CardHeader className="border-b border-line">
              <CardTitle>Job description</CardTitle>
              <RowActionsMenu label="Job description actions">
                <DropdownMenuItem asChild>
                  <a download={`${job.id}-job-description.txt`} href={jdHref}>Download</a>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setJobEditorOpen(true)}>Edit</DropdownMenuItem>
                <DropdownMenuItem disabled={job.status !== "published" && lifecycleStatus !== "open"} onSelect={handleToggleStatus}>
                  {job.status === "published" ? "Unpublish" : "Publish"}
                </DropdownMenuItem>
                <DropdownMenuItem destructive onSelect={() => setConfirmDeleteOpen(true)}>Delete</DropdownMenuItem>
              </RowActionsMenu>
            </CardHeader>
            <CardContent className="grid gap-5 pt-5 text-sm leading-relaxed text-muted">
              <dl className="flex flex-wrap gap-x-8 gap-y-3">
                <div>
                  <dt className="font-semibold text-foreground">Employment type</dt>
                  <dd>{details.employment}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-foreground">Compensation</dt>
                  <dd>{details.salary}</dd>
                </div>
              </dl>
              <section>
                <h3 className="mb-1 font-semibold text-foreground">About the role</h3>
                <p className="whitespace-pre-wrap">{job.description}</p>
              </section>
              {([
                ["What you’ll do", details.duties],
                ["What you bring", details.requirements],
                ["Nice to have", details.nice],
              ] as const).map(([title, items]) => (
                <section key={title}>
                  <h3 className="mb-1 font-semibold text-foreground">{title}</h3>
                  <ul className="list-disc space-y-1 pl-5">
                    {items.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </section>
              ))}
              <section>
                <h3 className="mb-1 font-semibold text-foreground">What we offer</h3>
                <p>{details.benefits}</p>
              </section>
              <section>
                <h3 className="mb-1 font-semibold text-foreground">About Kobizo</h3>
                <p>{details.company}</p>
              </section>
              {job.stages.length > 0 ? (
                <section>
                  <h3 className="mb-1 font-semibold text-foreground">Hiring process</h3>
                  <ol className="list-decimal space-y-1 pl-5">
                    {job.stages.map((stage) => <li key={stage.id}>{stage.name}</li>)}
                  </ol>
                </section>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {activeDetailTab === "pipeline" ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Workflow</CardTitle>
                <p className="mt-1 text-sm text-muted">
                  {state.hiring.workflows.find((workflow) => workflow.id === job.workflow)?.name ?? "Custom workflow"}
                </p>
              </div>
              <Button variant="secondary" onClick={() => setWorkflowEditorOpen(true)}>Edit workflow</Button>
            </CardHeader>
            <CardContent>
              <WorkflowStageOverview name={job.title} stages={job.stages} />
            </CardContent>
          </Card>
        ) : null}

        {activeDetailTab === "candidates" ? <CandidateWorkflow key={job.id} jobId={job.id} /> : null}

        {activeDetailTab === "candidates" ? (
          <section id="top-fits" aria-labelledby="top-fits-title" className="scroll-mt-20 rounded-xl bg-surface px-5 pt-5 pb-2 sm:px-6">
            <h2 id="top-fits-title" className="text-xl font-semibold tracking-tight text-foreground">Top-fits</h2>
            <p className="mt-1 text-sm text-muted">Candidates ordered by hiring stage.</p>
            {candidates.length ? (
              <ul id="top-fits-list" role="list" className="mt-4 divide-y divide-line border-y border-line">
                {visibleTopFits.map((item) => (
                  <li key={item.id} className="flex items-start gap-3 py-4 sm:items-center sm:gap-4 sm:py-5">
                    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent-hover">
                      {initials(item.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setProfileCandidate(item)}
                        className="block cursor-pointer rounded-sm text-left text-base font-semibold text-foreground wrap-anywhere hover:text-accent-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {item.name}
                      </button>
                      <p className="mt-0.5 text-sm text-muted wrap-anywhere">{item.email}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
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
                          onSelect={() => {
                            setAcceptMode("next");
                            setAcceptCandidate(item);
                          }}
                        >
                          Accept
                        </DropdownMenuItem>
                        {item.interviews[item.stage]?.status === "Change requested" ? (
                          <DropdownMenuItem
                            onSelect={() => {
                              setAcceptMode("current");
                              setAcceptCandidate(item);
                            }}
                          >
                            Offer new times
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuItem destructive onSelect={() => setDeclineCandidate(item)}>
                          Decline
                        </DropdownMenuItem>
                      </RowActionsMenu>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 border-t border-line py-5 text-sm text-muted">No candidates for this role yet.</p>
            )}
            {candidates.length > TOP_FITS_LIMIT ? (
              <div className="flex justify-center py-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-expanded={topFitsExpanded}
                  aria-controls="top-fits-list"
                  onClick={() => setExpandedTopFitsJobId(topFitsExpanded ? null : job.id)}
                >
                  {topFitsExpanded ? "Show less" : "Show more"}
                </Button>
              </div>
            ) : null}
          </section>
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
