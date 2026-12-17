"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { CandidateProfileDialog } from "@/components/hiring/candidate-modals";
import { JobDescriptionContent } from "@/components/hiring/job-description-content";
import { WorkflowStageOverview } from "@/components/hiring/workflow-stage-overview";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/input";
import { CURRENT_USER_NAME, isInterviewer, isOnHiringTeam } from "@/lib/permissions";
import { useAppMutation, useAppState } from "@/lib/queries";
import { JOB_STATUS_LABELS, RATING_LABELS } from "@/lib/seed";
import { notifyHiringTeam } from "@/lib/store";
import type { CandidateApplication, EvaluationRating, Job } from "@/lib/types";
import { formatCount, formatDateTime, initials } from "@/lib/utils";

/** Candidates whose current stage is an interview assigned to the signed-in user. */
function useMyInterviews(jobId?: string) {
  const { data: state } = useAppState();
  return state.hiring.applications.filter(
    (candidate) =>
      candidate.outcome === "active" &&
      (!jobId || candidate.job === jobId) &&
      isInterviewer(candidate.interviews[candidate.stage]?.interviewer)
  );
}

function EvaluateInterviewDialog({
  candidate,
  job,
  onClose,
}: {
  candidate: CandidateApplication;
  job?: Job;
  onClose: () => void;
}) {
  const mutation = useAppMutation();
  const { notify } = useToast();
  const existing = candidate.reviews[candidate.stage];
  const [rating, setRating] = useState<EvaluationRating>(existing?.rating ?? "meets");
  const [recommendation, setRecommendation] = useState<"advance" | "reject">("advance");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [error, setError] = useState("");
  const stageName = candidate.stages[candidate.stage]?.name ?? "Interview";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (notes.trim().length < 3) {
      setError("Enter evidence or evaluation notes.");
      return;
    }
    const now = new Date().toISOString();
    const verdict = recommendation === "advance" ? "recommends advancing" : "recommends rejecting";
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((item) => item.id === candidate.id);
      if (!target) return;
      target.reviews[target.stage] = { rating, notes: notes.trim() };
      const interview = target.interviews[target.stage];
      if (interview) interview.status = "Completed";
      target.events.unshift({
        date: now,
        message: `${CURRENT_USER_NAME} evaluated ${stageName}: ${RATING_LABELS[rating]}, ${verdict}. ${notes.trim()}`,
      });
      notifyHiringTeam(
        draft,
        target,
        `${CURRENT_USER_NAME} evaluated ${target.name} (${stageName}) and ${verdict}.`
      );
    });
    notify("Evaluation sent to HR.");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-ds-base" noValidate>
          <DialogHeader>
            <DialogTitle>Evaluate interview</DialogTitle>
            <DialogDescription>
              {candidate.name} · {job?.title} · {stageName}
            </DialogDescription>
          </DialogHeader>
          <p className="text-ds-sm text-ds-text-secondary">
            Criteria: {candidate.stages[candidate.stage]?.criteria || "Role fit and examples of past work"}
          </p>
          <Field label="Rating">
            <Select value={rating} onChange={(e) => setRating(e.target.value as EvaluationRating)}>
              <option value="strong">{RATING_LABELS.strong}</option>
              <option value="meets">{RATING_LABELS.meets}</option>
              <option value="needs">{RATING_LABELS.needs}</option>
            </Select>
          </Field>
          <Field label="Recommendation">
            <Select value={recommendation} onChange={(e) => setRecommendation(e.target.value as "advance" | "reject")}>
              <option value="advance">Advance to the next stage</option>
              <option value="reject">Do not advance</option>
            </Select>
          </Field>
          <Field label="Evidence / notes" error={error}>
            <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What did you observe against the criteria?" />
          </Field>
          <p className="text-ds-sm text-ds-text-secondary">HR makes the final decision and contacts the candidate.</p>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>Send evaluation</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function InterviewList({ candidates, showJob }: { candidates: CandidateApplication[]; showJob: boolean }) {
  const { data: state } = useAppState();
  const searchParams = useSearchParams();
  const [evaluating, setEvaluating] = useState<string | null>(() => searchParams.get("candidate"));
  const [profileId, setProfileId] = useState<string | null>(null);
  const jobFor = (candidate: CandidateApplication) => state.hiring.jobs.find((job) => job.id === candidate.job);
  const evaluatingCandidate = candidates.find((item) => item.id === evaluating);
  const profileCandidate = candidates.find((item) => item.id === profileId) ?? null;

  if (!candidates.length) {
    return <p className="px-ds-md py-ds-lg text-ds-base text-ds-text-secondary">No interviews are assigned to you right now.</p>;
  }

  return (
    <>
      <ul role="list" className="divide-y divide-ds-border">
        {candidates.map((item) => {
          const interview = item.interviews[item.stage];
          const evaluated = interview?.status === "Completed" && Boolean(item.reviews[item.stage]);
          return (
            <li key={item.id} className="flex flex-wrap items-center gap-ds-sm px-ds-md py-ds-base">
              <span aria-hidden="true" className="grid size-ds-control-lg shrink-0 place-items-center rounded-ds-full bg-ds-primary-bg text-ds-base font-ds-strong text-ds-primary-text-active">
                {initials(item.name)}
              </span>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setProfileId(item.id)}
                  className="block rounded-ds-sm text-left font-ds-strong text-ds-text hover:text-ds-primary-text-active hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-primary"
                >
                  {item.name}
                </button>
                <p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">
                  {showJob ? `${jobFor(item)?.title ?? item.job} · ` : ""}
                  {item.stages[item.stage]?.name}
                  {interview?.selected ? ` · ${formatDateTime(interview.selected)}` : interview?.slots.length ? ` · proposed ${interview.slots.map(formatDateTime).join(" or ")}` : ""}
                </p>
              </div>
              <Badge variant={evaluated ? "success" : interview?.status === "Confirmed" ? "default" : "muted"}>
                {evaluated ? "Evaluated" : interview?.status ?? "Scheduled"}
              </Badge>
              <Button size="sm" variant={evaluated ? "secondary" : "default"} onClick={() => setEvaluating(item.id)}>
                {evaluated ? "Update evaluation" : "Evaluate"}
              </Button>
            </li>
          );
        })}
      </ul>
      {evaluatingCandidate ? (
        <EvaluateInterviewDialog
          key={evaluatingCandidate.id}
          candidate={evaluatingCandidate}
          job={jobFor(evaluatingCandidate)}
          onClose={() => setEvaluating(null)}
        />
      ) : null}
      <CandidateProfileDialog
        candidate={profileCandidate}
        job={profileCandidate ? jobFor(profileCandidate) : undefined}
        open={Boolean(profileCandidate)}
        onOpenChange={(open) => !open && setProfileId(null)}
      />
    </>
  );
}

/** Hiring home for Managers: interviewer-only access. */
export function InterviewerHiring() {
  const { data: state } = useAppState();
  const myInterviews = useMyInterviews();
  const jobs = state.hiring.jobs.filter(
    (job) => isOnHiringTeam(job) || myInterviews.some((candidate) => candidate.job === job.id)
  );

  return (
    <div className="grid gap-ds-md">
      <header>
        <h1 className="text-ds-h2 font-ds-strong text-ds-text">Hiring</h1>
        <p className="mt-ds-xs text-ds-base text-ds-text-secondary">
          Interviews assigned to you and the jobs you help hire for. HR manages jobs, workflows and candidate decisions.
        </p>
      </header>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>My interviews</CardTitle>
            <p className="mt-ds-xxs text-ds-base text-ds-text-secondary">{formatCount(myInterviews.length)} candidate{myInterviews.length === 1 ? "" : "s"} to interview</p>
          </div>
        </CardHeader>
        <CardContent className="border-t border-ds-border p-0">
          <InterviewList candidates={myInterviews} showJob />
        </CardContent>
      </Card>

      <section className="grid gap-ds-sm">
        <h2 className="text-ds-lg font-ds-strong text-ds-text">My jobs</h2>
        {jobs.length ? jobs.map((job) => {
          const count = myInterviews.filter((candidate) => candidate.job === job.id).length;
          return (
            <article key={job.id} className="flex flex-wrap items-center justify-between gap-ds-sm rounded-ds-xl border border-ds-border bg-ds-bg-container px-ds-md py-ds-base">
              <div className="min-w-0">
                <Link href={`/hiring/jobs/${job.id}`} className="text-ds-lg font-ds-strong text-ds-text hover:text-ds-primary-text-active hover:underline">
                  {job.title}
                </Link>
                <p className="mt-ds-xxs text-ds-base text-ds-text-secondary">{[job.department, job.location].join(" · ")}</p>
              </div>
              <div className="flex items-center gap-ds-sm text-ds-base text-ds-text-secondary">
                <Badge variant={job.status === "published" ? "success" : "muted"}>{JOB_STATUS_LABELS[job.status]}</Badge>
                <span className="tabular-nums">{formatCount(count)} interview{count === 1 ? "" : "s"}</span>
              </div>
            </article>
          );
        }) : <p className="text-ds-base text-ds-text-secondary">You are not on the hiring team for any job.</p>}
      </section>
    </div>
  );
}

/** Read-only job details for Managers, with the interviews they own for this job. */
export function InterviewerJobDetail({ job }: { job: Job }) {
  const myInterviews = useMyInterviews(job.id);
  return (
    <div className="grid gap-ds-md">
      <Link href="/hiring" className="text-ds-base font-ds-strong text-ds-primary-text-active hover:underline">← Back to Job list</Link>
      <header className="rounded-ds-xl border border-ds-border bg-ds-bg-container px-ds-lg py-ds-md">
        <h1 className="text-ds-h2 font-ds-strong text-ds-text">{job.title}</h1>
        <p className="mt-ds-xxs text-ds-base text-ds-text-secondary">{[job.department, job.location].join(" · ")}</p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>My interviews for this job</CardTitle>
        </CardHeader>
        <CardContent className="border-t border-ds-border p-0">
          <InterviewList candidates={myInterviews} showJob={false} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Recruitment stages</CardTitle></CardHeader>
        <CardContent><WorkflowStageOverview name={job.title} stages={job.stages} /></CardContent>
      </Card>
      <Card>
        <CardHeader className="border-b border-ds-border"><CardTitle>Job description</CardTitle></CardHeader>
        <JobDescriptionContent job={job} />
      </Card>
    </div>
  );
}
