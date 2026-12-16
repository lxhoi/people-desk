"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import React, { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { workflowMatchesJob } from "@/lib/pipelines";
import { useAppMutation, useAppState } from "@/lib/queries";
import {
  assessmentSchema,
  declineCandidateSchema,
  evaluateStageSchema,
  jobSchema,
  scheduleInterviewSchema,
} from "@/lib/schemas";
import {
  buildResumeText,
  EMAIL_TYPE_LABELS,
  getCandidateProfile,
  JOB_STATUS_LABELS,
  OUTCOME_LABELS,
  RATING_LABELS,
  STAGE_KIND_LABELS,
} from "@/lib/seed";
import { parseQuestionsText, queueCandidateEmail } from "@/lib/store";
import type {
  Assessment,
  CandidateApplication,
  EvaluationRating,
  Job,
  StageKind,
} from "@/lib/types";
import { fitLabel, scoreCandidateFit } from "@/lib/top-fits";
import { initials, uid } from "@/lib/utils";

type RejectionTemplateKey = "reject" | "rejectAfterInterview";

function defaultRejectionTemplate(candidate: CandidateApplication | null): RejectionTemplateKey {
  return candidate && Object.keys(candidate.interviews).length ? "rejectAfterInterview" : "reject";
}

function RejectionEmailField({
  value,
  onChange,
}: {
  value: RejectionTemplateKey;
  onChange: (value: RejectionTemplateKey) => void;
}) {
  const { data: state } = useAppState();
  const template = state.hiring.templates[value];
  return (
    <Field label="Rejection email">
      <Select value={value} onChange={(e) => onChange(e.target.value as RejectionTemplateKey)}>
        <option value="reject">{EMAIL_TYPE_LABELS.reject}</option>
        <option value="rejectAfterInterview">{EMAIL_TYPE_LABELS.rejectAfterInterview}</option>
      </Select>
      {template ? <span className="text-ds-sm font-normal text-ds-text-secondary">Subject: {template.subject}</span> : null}
    </Field>
  );
}

export function CandidateProfileDialog({
  candidate,
  job,
  open,
  onOpenChange,
}: {
  candidate: CandidateApplication | null;
  job?: Job;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!candidate) return null;
  const profile = getCandidateProfile(candidate, job);
  const resumeHref = candidate.cvFileData ?? `data:text/plain;charset=utf-8,${encodeURIComponent(
    buildResumeText(candidate, job)
  )}`;
  const resumeFileName = candidate.cvFileName ?? `${candidate.id}-resume.txt`;
  const hasCoverLetter = Boolean(candidate.coverLetter || candidate.coverLetterFileData);
  const coverLetterHref = candidate.coverLetterFileData ?? `data:text/plain;charset=utf-8,${encodeURIComponent(candidate.coverLetter ?? "")}`;
  const coverLetterFileName = candidate.coverLetterFileName ?? `${candidate.id}-cover-letter.txt`;
  const fit = job ? scoreCandidateFit(candidate, job) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(var(--spacing-ds-modal-lg),calc(100vw-var(--spacing-ds-xl)))]">
        <DialogHeader>
          <DialogTitle>{candidate.name}</DialogTitle>
          <DialogDescription>Candidate profile · {candidate.cvFileName ? "uploaded resume" : "sample resume"}</DialogDescription>
        </DialogHeader>

        <article className="grid gap-ds-base text-ds-base text-ds-text">
          <header className="flex items-center gap-ds-base rounded-ds-xl bg-ds-primary-bg p-ds-base">
            <div
              aria-hidden="true"
              className="grid h-ds-xxl w-ds-xxl shrink-0 place-items-center overflow-hidden rounded-ds-full border-(length:--ds-line-width-bold) border-ds-bg-container bg-ds-primary-bg text-ds-lg font-ds-strong text-ds-primary-text-active shadow-ds-tertiary"
            >
              {initials(candidate.name)}
            </div>
            <div>
              <p className="text-ds-lg font-ds-strong text-ds-primary-text-active">{candidate.cvFileName ? "Applicant" : profile.headline}</p>
              <p className="text-ds-sm text-ds-text-secondary">
                {candidate.email}{candidate.cvFileName ? "" : ` · ${profile.location}`}
              </p>
            </div>
          </header>

          <section className="border-t border-ds-border-secondary pt-ds-sm">
            <h3 className="mb-ds-xxs font-ds-strong">Professional summary</h3>
            <p className="text-ds-text-secondary">{candidate.cv || (candidate.cvFileName ? "Resume uploaded. Download it to review the candidate’s experience." : profile.summary)}</p>
          </section>

          {!candidate.cvFileName ? <>
          <section className="border-t border-ds-border-secondary pt-ds-sm">
            <h3 className="mb-ds-xs font-ds-strong">Core skills</h3>
            <div className="flex flex-wrap gap-ds-xs">
              {profile.skills.map((skill) => (
                <Badge key={skill} variant="muted">
                  {skill}
                </Badge>
              ))}
            </div>
          </section>

          <section className="border-t border-ds-border-secondary pt-ds-sm">
            <h3 className="mb-ds-xs font-ds-strong">Experience</h3>
            <div className="grid gap-ds-sm">
              {profile.experience.map((rec) => (
                <div key={rec.title}>
                  <h4 className="font-ds-strong">{rec.title}</h4>
                  <p className="text-ds-sm text-ds-text-secondary">
                    {rec.company} · {rec.dates}
                  </p>
                  <p className="mt-ds-xxs text-ds-text-secondary">{rec.details}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="border-t border-ds-border-secondary pt-ds-sm">
            <h3 className="mb-ds-xxs font-ds-strong">Education</h3>
            <p className="font-normal">{profile.degree}</p>
            <p className="text-ds-sm text-ds-text-secondary">{profile.education}</p>
          </section>

          <section className="border-t border-ds-border-secondary pt-ds-sm">
            <h3 className="mb-ds-xxs font-ds-strong">Portfolio</h3>
            <p className="text-ds-primary-text-active">{profile.portfolio}</p>
          </section>
          </> : null}

          <section className="border-t border-ds-border-secondary pt-ds-sm">
            <h3 className="mb-ds-xxs font-ds-strong">Application</h3>
            <p className="text-ds-text-secondary">{candidate.answer}</p>
            <p className="mt-ds-xs text-ds-sm font-normal text-ds-text-secondary">
              Applied for {job?.title} · Current stage: {candidate.stages[candidate.stage]?.name} ·{" "}
              {OUTCOME_LABELS[candidate.outcome]}
            </p>
          </section>

          {fit ? (
            <section className="border-t border-ds-border-secondary pt-ds-sm">
              <h3 className="mb-ds-xxs font-ds-strong">Top-fits score</h3>
              <p className="text-ds-text-secondary">
                <span className="font-ds-strong tabular-nums">{fit.score}/100</span> · {fitLabel(fit.score)}
                {fit.matched.length ? ` · Matches: ${fit.matched.join(", ")}` : ""}
              </p>
            </section>
          ) : null}

          {hasCoverLetter ? (
            <section className="border-t border-ds-border-secondary pt-ds-sm">
              <h3 className="mb-ds-xxs font-ds-strong">Cover letter</h3>
              {candidate.coverLetter ? (
                <p className="whitespace-pre-line text-ds-text-secondary">{candidate.coverLetter}</p>
              ) : (
                <p className="text-ds-text-secondary">Cover letter uploaded as {candidate.coverLetterFileName}.</p>
              )}
            </section>
          ) : null}
        </article>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {hasCoverLetter ? (
            <Button asChild variant="secondary">
              <a download={coverLetterFileName} href={coverLetterHref}>
                Download cover letter
              </a>
            </Button>
          ) : null}
          <Button asChild variant="secondary">
            <a download={resumeFileName} href={resumeHref}>
              Download resume
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DeclineCandidateDialog({
  candidate,
  job,
  open,
  onOpenChange,
}: {
  candidate: CandidateApplication | null;
  job?: Job;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const mutation = useAppMutation();
  const { notify } = useToast();
  const [rejectChoice, setRejectChoice] = useState<{ candidateId: string; value: RejectionTemplateKey } | null>(null);
  const rejectTemplate = rejectChoice && rejectChoice.candidateId === candidate?.id
    ? rejectChoice.value
    : defaultRejectionTemplate(candidate);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.infer<typeof declineCandidateSchema>>({
    resolver: zodResolver(declineCandidateSchema),
    defaultValues: { reason: "" },
  });

  useEffect(() => {
    if (open) reset({ reason: "" });
  }, [open, reset]);

  if (!candidate) return null;

  const onSubmit = async (values: z.infer<typeof declineCandidateSchema>) => {
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((a) => a.id === candidate.id);
      if (!target) return;
      target.outcome = "rejected";
      target.events.unshift({
        date: new Date().toISOString(),
        message: `Rejected. ${values.reason}`,
      });
      queueCandidateEmail(draft, target, rejectTemplate);
    });
    notify(`${candidate.name} declined and rejection email queued.`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-ds-base" noValidate>
          <DialogHeader>
            <DialogTitle>Confirm decline for this candidate</DialogTitle>
            <DialogDescription>
              {candidate.name} · {job?.title}
            </DialogDescription>
          </DialogHeader>
          <p className="text-ds-sm text-ds-text-secondary">
            System will mark this candidate as declined and send the selected rejection email to
            their demo inbox.
          </p>
          <RejectionEmailField
            value={rejectTemplate}
            onChange={(value) => setRejectChoice(candidate ? { candidateId: candidate.id, value } : null)}
          />
          <Field label="Reason / decision notes" error={errors.reason?.message}>
            <Textarea
              rows={3}
              placeholder="Enter the reason for declining this candidate..."
              {...register("reason")}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Confirm decline
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AcceptNextStageDialog({
  candidate,
  job,
  mode = "next",
  open,
  onOpenChange,
  onAssessmentAssigned,
  onPrepareAssessment,
  onPreviewAssessment,
}: {
  candidate: CandidateApplication | null;
  job?: Job;
  mode?: "next" | "current";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAssessmentAssigned: (candidate: CandidateApplication) => void;
  onPrepareAssessment: (assessment?: Assessment) => void;
  onPreviewAssessment: (assessment: Assessment) => void;
}) {
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();

  const liveCandidate = candidate
    ? state.hiring.applications.find((a) => a.id === candidate.id) ?? candidate
    : null;

  const [activeMode, setActiveMode] = useState<"next" | "current">(mode);
  const [confirmHireStep, setConfirmHireStep] = useState(false);

  const targetStageIndex = liveCandidate
    ? activeMode === "current"
      ? liveCandidate.stage
      : Math.min(liveCandidate.stage + 1, liveCandidate.stages.length - 1)
    : 0;
  const isFinal = liveCandidate
    ? activeMode === "next" && liveCandidate.stage >= liveCandidate.stages.length - 1
    : false;
  const targetStage = liveCandidate ? liveCandidate.stages[targetStageIndex] : null;
  const [stageKind, setStageKind] = useState<StageKind>(targetStage?.kind ?? "review");
  const [stagePassed, setStagePassed] = useState<"yes" | "no">(
    activeMode === "current" && liveCandidate?.tests[targetStageIndex]?.result === "Failed" ? "no" : "yes"
  );
  const [selectedTestId, setSelectedTestId] = useState<string>(
    () => state.hiring.tests.find((test) => test.status === "published")?.id ?? ""
  );
  const [hireTemplate, setHireTemplate] = useState<"offer" | "welcome">("offer");
  const [rejectTemplate, setRejectTemplate] = useState<RejectionTemplateKey>(() => defaultRejectionTemplate(candidate));
  const [hireNotes, setHireNotes] = useState("");

  const reviewForm = useForm<z.infer<typeof evaluateStageSchema>>({
    resolver: zodResolver(evaluateStageSchema),
    defaultValues: { rating: "meets", notes: "" },
  });
  const resetReviewForm = reviewForm.reset;

  const interviewForm = useForm<z.infer<typeof scheduleInterviewSchema>>({
    resolver: zodResolver(scheduleInterviewSchema),
    defaultValues: {
      interviewer: "Hiring Manager",
      first: "",
      second: "",
    },
  });
  const resetInterviewForm = interviewForm.reset;
  const defaultInterviewer =
    liveCandidate?.interviews[liveCandidate.stage]?.interviewer ?? job?.hiringTeam?.[0] ?? "Hiring Manager";

  useEffect(() => {
    if (!open) return;
    const tomorrow = new Date(Date.now() + 86400000);
    const dayAfter = new Date(Date.now() + 2 * 86400000);
    const formatInputDate = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
        date.getDate()
      ).padStart(2, "0")}T${String(date.getHours()).padStart(2, "0")}:${String(
        date.getMinutes()
      ).padStart(2, "0")}`;
    resetReviewForm({ rating: "meets", notes: "" });
    resetInterviewForm({
      interviewer: defaultInterviewer,
      first: formatInputDate(tomorrow),
      second: formatInputDate(dayAfter),
    });
  }, [open, liveCandidate?.id, liveCandidate?.stage, defaultInterviewer, resetInterviewForm, resetReviewForm]);

  if (!liveCandidate) return null;

  const workflow = state.hiring.workflows.find((w) => w.id === job?.workflow);
  const publishedTests = state.hiring.tests.filter((t) => t.status === "published");
  const isReschedulingInterview =
    activeMode === "current" &&
    targetStage?.kind === "interview" &&
    liveCandidate.interviews[targetStageIndex]?.status === "Change requested";

  const handleToggleTestStatus = async (test: Assessment) => {
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.tests.find((t) => t.id === test.id);
      if (!target) return;
      target.status = target.status === "published" ? "unpublished" : "published";
      if (target.status === "published") setSelectedTestId(target.id);
    });
    notify(`Assessment ${test.status === "published" ? "unpublished" : "published"}.`);
  };

  const handleConfirmHire = async (e: React.FormEvent) => {
    e.preventDefault();
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((a) => a.id === liveCandidate.id);
      if (!target) return;
      target.outcome = "hired";
      target.events.unshift({
        date: new Date().toISOString(),
        message: hireNotes.trim() ? `Hired. ${hireNotes.trim()}` : "Hired from candidate review.",
      });
      queueCandidateEmail(draft, target, hireTemplate);
    });
    notify(`${liveCandidate.name} hired and ${hireTemplate} email queued.`);
    onOpenChange(false);
  };

  const handlePassReview = async (values: z.infer<typeof evaluateStageSchema>) => {
    if (stagePassed === "no") {
      await mutation.mutateAsync((draft) => {
        const target = draft.hiring.applications.find((a) => a.id === liveCandidate.id);
        if (!target) return;
        target.outcome = "rejected";
        target.reviews[targetStageIndex] = {
          rating: values.rating as EvaluationRating,
          notes: values.notes,
        };
        target.events.unshift({
          date: new Date().toISOString(),
          message: `Rejected at ${target.stages[targetStageIndex]?.name}. ${values.notes}`,
        });
        queueCandidateEmail(draft, target, rejectTemplate);
      });
      notify(`${liveCandidate.name} rejected and rejection email queued.`);
      onOpenChange(false);
      return;
    }

    const wasLastStage = targetStageIndex >= liveCandidate.stages.length - 1;
    let newStageIdx = targetStageIndex;

    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((a) => a.id === liveCandidate.id);
      if (!target) return;
      target.reviews[targetStageIndex] = {
        rating: values.rating as EvaluationRating,
        notes: values.notes,
      };
      if (targetStageIndex < target.stages.length - 1) {
        const prevName = target.stages[targetStageIndex].name;
        newStageIdx = targetStageIndex + 1;
        target.stage = newStageIdx;
        target.outcome = "active";
        target.events.unshift({
          date: new Date().toISOString(),
          message: `${prevName} → ${target.stages[newStageIdx].name} (Evaluated: ${
            RATING_LABELS[values.rating]
          }).`,
        });
      } else {
        target.events.unshift({
          date: new Date().toISOString(),
          message: `${target.stages[targetStageIndex].name} evaluated: ${
            RATING_LABELS[values.rating]
          }.`,
        });
      }
    });

    if (wasLastStage) {
      setConfirmHireStep(true);
      notify("All stages passed · Confirm hire or send offer.");
    } else {
      setActiveMode("current");
      setStageKind(liveCandidate.stages[newStageIdx]?.kind ?? "review");
      reviewForm.reset({ rating: "meets", notes: "" });
      notify("Advanced to next stage · Loaded next stage from JD’s workflow.");
    }
  };

  const handleSendAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = state.hiring.tests.find(
      (t) => t.id === (selectedTestId || publishedTests[0]?.id) && t.status === "published"
    );
    if (!chosen) return;
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((a) => a.id === liveCandidate.id);
      if (!target) return;
      const destStage =
        activeMode === "current"
          ? target.stage
          : Math.min(target.stage + 1, target.stages.length - 1);
      const prevName = target.stages[target.stage].name;
      target.stage = destStage;
      target.outcome = "active";
      target.tests[destStage] = {
        ...structuredClone(chosen),
        stage: destStage,
      };
      const now = new Date().toISOString();
      target.events.unshift({
        date: now,
        message:
          activeMode === "current"
            ? `Assessment assigned for ${target.stages[destStage].name}: ${chosen.title}.`
            : `${prevName} → ${target.stages[destStage].name}. Assessment assigned: ${chosen.title}.`,
      });
      target.messages.unshift({
        type: "assessment",
        date: now,
        subject: "Assessment invitation",
        body: `Complete ${chosen.title} from the Assessment section on your Candidate Portal.`,
      });
    });
    notify("Assessment link sent and stage status updated.");
    onOpenChange(false);
    onAssessmentAssigned(liveCandidate);
  };

  const handleScheduleInterview = async (values: z.infer<typeof scheduleInterviewSchema>) => {
    const slots = [...new Set([values.first, values.second].filter(Boolean) as string[])];
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((a) => a.id === liveCandidate.id);
      if (!target) return;
      const destStage =
        activeMode === "current"
          ? target.stage
          : Math.min(target.stage + 1, target.stages.length - 1);
      const prevName = target.stages[target.stage].name;
      target.stage = destStage;
      target.outcome = "active";
      target.interviews[destStage] = {
        stage: destStage,
        interviewer: values.interviewer,
        slots,
        selected: "",
        status: "Invited",
      };
      target.events.unshift({
        date: new Date().toISOString(),
        message:
          activeMode === "current"
            ? `${isReschedulingInterview ? "Interview rescheduled" : "Interview scheduled"} for ${target.stages[destStage].name} with ${values.interviewer}.`
            : `${prevName} → ${target.stages[destStage].name}. Interview scheduled with ${values.interviewer}.`,
      });
      queueCandidateEmail(draft, target, "invite");
    });
    notify("Interview scheduled and invitation sent to demo inbox.");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(var(--spacing-ds-modal-md),calc(100vw-var(--spacing-ds-xl)))]">
        {isFinal || confirmHireStep ? (
          <form onSubmit={handleConfirmHire} className="grid gap-ds-base">
            <DialogHeader>
              <DialogTitle>Confirm hire</DialogTitle>
              <DialogDescription>
                {liveCandidate.name} · {job?.title}
              </DialogDescription>
            </DialogHeader>
            <p className="text-ds-base text-ds-text-secondary">
              All configured stages in <strong>{workflow?.name ?? "JD workflow"}</strong> are
              complete.
            </p>
            <Field label="Email template">
              <Select
                value={hireTemplate}
                onChange={(e) => setHireTemplate(e.target.value as "offer" | "welcome")}
              >
                <option value="offer">{EMAIL_TYPE_LABELS.offer}</option>
                <option value="welcome">{EMAIL_TYPE_LABELS.welcome}</option>
              </Select>
            </Field>
            <Field label="Hiring notes (optional)">
              <Textarea
                rows={2}
                value={hireNotes}
                onChange={(e) => setHireNotes(e.target.value)}
                placeholder="Optional notes for the hiring timeline..."
              />
            </Field>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit">Confirm hire</Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="grid gap-ds-base">
            <DialogHeader>
              <DialogTitle>
                {isReschedulingInterview
                  ? "Offer new interview times"
                  : activeMode === "current"
                    ? "Review current stage"
                    : "Load the next stage from this JD’s workflow"}
              </DialogTitle>
              <DialogDescription>
                {liveCandidate.name} · {job?.title} · {workflow?.name ?? "JD workflow"}
              </DialogDescription>
            </DialogHeader>

            <p className="text-ds-base text-ds-text">
              {activeMode === "current" ? "Current stage:" : "Next stage:"}{" "}
              <strong>{targetStage?.name}</strong> (
              {STAGE_KIND_LABELS[targetStage?.kind ?? "review"]})
            </p>

            <ol className="grid gap-ds-xs rounded-ds-xl border border-ds-border-secondary bg-ds-fill-alter p-ds-base text-ds-base">
              {liveCandidate.stages.map((row, idx) => {
                const marker =
                  idx === liveCandidate.stage
                    ? " (Current)"
                    : activeMode === "next" && idx === targetStageIndex
                    ? " → Next"
                    : "";
                return (
                  <li key={row.id} className="flex items-center justify-between gap-ds-xs">
                    <span className="font-ds-strong text-ds-text">
                      {idx + 1}. {row.name}
                      {marker}
                    </span>
                    <Badge variant={idx === targetStageIndex ? "default" : "muted"}>
                      {STAGE_KIND_LABELS[row.kind]}
                    </Badge>
                  </li>
                );
              })}
            </ol>

            <Field label="Configured stage type">
              <Select
                value={stageKind}
                onChange={(e) => setStageKind(e.target.value as StageKind)}
              >
                <option value="review">Review</option>
                <option value="test">Assessment</option>
                <option value="interview">Interview</option>
              </Select>
            </Field>

            {stageKind === "review" ? (
              <form
                onSubmit={reviewForm.handleSubmit(handlePassReview)}
                className="grid gap-ds-sm border-t border-ds-border-secondary pt-ds-sm"
                noValidate
              >
                <p className="text-ds-sm text-ds-text-secondary">
                  <strong>Evaluate against criteria:</strong> {targetStage?.criteria}
                </p>
                <Field label="Rating" error={reviewForm.formState.errors.rating?.message}>
                  <Select {...reviewForm.register("rating")}>
                    <option value="strong">{RATING_LABELS.strong}</option>
                    <option value="meets">{RATING_LABELS.meets}</option>
                    <option value="needs">{RATING_LABELS.needs}</option>
                  </Select>
                </Field>
                <Field label="Evidence / notes" error={reviewForm.formState.errors.notes?.message}>
                  <Textarea
                    rows={3}
                    placeholder="Summarize evaluation evidence..."
                    {...reviewForm.register("notes")}
                  />
                </Field>
                <Field label="Stage passed?">
                  <Select
                    value={stagePassed}
                    onChange={(e) => setStagePassed(e.target.value as "yes" | "no")}
                  >
                    <option value="yes">
                      Yes —{" "}
                      {targetStageIndex >= liveCandidate.stages.length - 1
                        ? "Proceed to Confirm hire"
                        : "Advance to next configured stage"}
                    </option>
                    <option value="no">No — Confirm rejection (Send rejection email)</option>
                  </Select>
                </Field>
                {stagePassed === "no" ? <RejectionEmailField value={rejectTemplate} onChange={setRejectTemplate} /> : null}
                <DialogFooter>
                  <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant={stagePassed === "no" ? "danger" : "default"}>
                    {stagePassed === "no" ? "Confirm rejection" : "Advance to next stage"}
                  </Button>
                </DialogFooter>
              </form>
            ) : null}

            {stageKind === "test" ? (
              <form
                onSubmit={handleSendAssessment}
                className="grid gap-ds-sm border-t border-ds-border-secondary pt-ds-sm"
              >
                <div className="flex items-center justify-between">
                  <p className="text-ds-base font-ds-strong text-ds-text">Assessment List</p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => onPrepareAssessment(undefined)}
                  >
                    Create
                  </Button>
                </div>

                <ul className="grid gap-ds-xs">
                  {state.hiring.tests.map((test) => {
                    const isPublished = test.status === "published";
                    const activeTestId = selectedTestId || publishedTests[0]?.id;
                    const isSelected = isPublished && activeTestId === test.id;
                    return (
                      <li
                        key={test.id}
                        onClick={() => {
                          if (isPublished) setSelectedTestId(test.id);
                        }}
                        className={`flex flex-wrap items-center justify-between gap-ds-xs rounded-ds-xl border p-ds-sm text-ds-base transition-colors ${
                          isSelected
                            ? "border-ds-primary bg-ds-primary-bg"
                            : "border-ds-border-secondary bg-ds-bg-container"
                        } ${isPublished ? "cursor-pointer hover:border-ds-primary-border" : ""}`}
                      >
                        <div className="flex items-center gap-ds-sm">
                          <input
                            type="radio"
                            name="selectedAssessment"
                            checked={isSelected}
                            disabled={!isPublished}
                            onChange={() => setSelectedTestId(test.id)}
                            aria-label={`Select ${test.title}`}
                            className="h-ds-base w-ds-base accent-ds-primary"
                          />
                          <span className="font-ds-strong text-ds-text">{test.title}</span>
                          <Badge variant={isPublished ? "success" : "muted"}>
                            {JOB_STATUS_LABELS[test.status]}
                          </Badge>
                        </div>
                        <div
                          className="flex items-center gap-ds-xs"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => onPrepareAssessment(test)}
                          >
                            Prepare
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => onPreviewAssessment(test)}
                          >
                            Preview
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => handleToggleTestStatus(test)}
                          >
                            {isPublished ? "Unpublish" : "Publish"}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {!publishedTests.length ? (
                  <p className="text-ds-sm font-normal text-ds-red-7">
                    Publish an assessment above before sending.
                  </p>
                ) : null}

                <DialogFooter>
                  <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                    Cancel
                  </Button>
                  {publishedTests.length ? (
                    <Button type="submit">Send assessment link & update stage</Button>
                  ) : null}
                </DialogFooter>
              </form>
            ) : null}

            {stageKind === "interview" ? (
              <form
                onSubmit={interviewForm.handleSubmit(handleScheduleInterview)}
                className="grid gap-ds-sm border-t border-ds-border-secondary pt-ds-sm"
                noValidate
              >
                <Field
                  label="Interviewer"
                  error={interviewForm.formState.errors.interviewer?.message}
                >
                  <Input list="interviewer-options" {...interviewForm.register("interviewer")} />
                  <datalist id="interviewer-options">
                    {(job?.hiringTeam ?? []).map((person) => <option key={person} value={person} />)}
                  </datalist>
                </Field>
                <Field label="First time option" error={interviewForm.formState.errors.first?.message}>
                  <Input type="datetime-local" {...interviewForm.register("first")} />
                </Field>
                <Field label="Second time option (optional)">
                  <Input type="datetime-local" {...interviewForm.register("second")} />
                </Field>
                <DialogFooter>
                  <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">
                    {isReschedulingInterview ? "Send updated interview times" : "Send interview invitation"}
                  </Button>
                </DialogFooter>
              </form>
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function JobFormDialog({
  job,
  open,
  onOpenChange,
}: {
  job?: Job | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors },
  } = useForm<z.infer<typeof jobSchema>>({
    resolver: zodResolver(jobSchema),
  });
  const [department, location, workflowId] = useWatch({
    control,
    name: ["department", "location", "workflow"],
  });
  const availableWorkflows = state.hiring.workflows.filter((workflow) => workflowMatchesJob(workflow, {
    department: department ?? "",
    location: location ?? "",
  }));
  const selectedWorkflow = state.hiring.workflows.find((workflow) => workflow.id === workflowId);
  const unavailableSelection = state.hiring.workflows.find(
    (workflow) => workflow.id === workflowId && !availableWorkflows.includes(workflow),
  );

  useEffect(() => {
    if (!open) return;
    const wf =
      state.hiring.workflows.find((w) => w.id === job?.workflow) ?? state.hiring.workflows[0];
    reset({
      title: job?.title ?? "",
      department: job?.department ?? "Design",
      team: job?.team ?? job?.department ?? "Product",
      location: job?.location ?? "Ho Chi Minh City · Hybrid",
      employmentType: job?.employmentType ?? "Full time",
      hiringTeam: job?.hiringTeam?.join(", ") ?? "Hà Linh",
      description: job?.description ?? "",
      workflow: wf?.id ?? "",
    });
  }, [open, job, state.hiring.workflows, reset]);

  const onSubmit = async (values: z.infer<typeof jobSchema>) => {
    const workflow = state.hiring.workflows.find((item) => item.id === values.workflow);
    const scopeUnchanged = job?.workflow === values.workflow && job.department === values.department && job.location === values.location;
    if (!workflow || (!scopeUnchanged && !workflowMatchesJob(workflow, values))) {
      setError("workflow", { message: "Choose a workflow available for this department and location." });
      return;
    }
    // Stages come from the selected saved workflow; a job keeps its own stages while its workflow is unchanged.
    const stages = job?.workflow === workflow.id
      ? job.stages
      : workflow.stages.map((stage) => ({ ...stage }));
    await mutation.mutateAsync((draft) => {
      if (job) {
        const idx = draft.hiring.jobs.findIndex((j) => j.id === job.id);
        if (idx >= 0) {
          const target = draft.hiring.jobs[idx];
          if (target.workflow !== values.workflow) target.workflowPhaseOrder = workflow.phaseOrder;
          target.workflow = values.workflow;
          target.stages = stages;
          Object.assign(target, {
            title: values.title,
            department: values.department,
            team: values.team ?? "",
            location: values.location,
            employmentType: values.employmentType ?? "Full time",
            hiringTeam: values.hiringTeam?.split(",").map((person) => person.trim()).filter(Boolean) ?? [],
            description: values.description,
          });
        }
      } else {
        draft.hiring.jobs.unshift({
          id: uid().slice(0, 8),
          title: values.title,
          department: values.department,
          team: values.team ?? "",
          location: values.location,
          employmentType: values.employmentType ?? "Full time",
          hiringTeam: values.hiringTeam?.split(",").map((person) => person.trim()).filter(Boolean) ?? [],
          description: values.description,
          workflow: values.workflow,
          workflowPhaseOrder: workflow.phaseOrder,
          stages,
          status: "draft",
        });
      }
    });
    notify(job ? "Job updated." : "Job saved as draft.");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-ds-base" noValidate>
          <DialogHeader>
            <DialogTitle>{job ? "Edit Job" : "New Job"}</DialogTitle>
            <DialogDescription>
              {job ? "Update the job details and its recruitment workflow." : "Choose a saved recruitment workflow. The job is saved as a draft."}
            </DialogDescription>
          </DialogHeader>
          <Field label="Job title" error={errors.title?.message}>
            <Input {...register("title")} />
          </Field>
          <div className="grid gap-ds-sm sm:grid-cols-2">
            <Field label="Department" error={errors.department?.message}>
              <Input {...register("department")} />
            </Field>
            <Field label="Team">
              <Input {...register("team")} />
            </Field>
          </div>
          <div className="grid gap-ds-sm sm:grid-cols-2">
            <Field label="Location" error={errors.location?.message}>
              <Input {...register("location")} />
            </Field>
          </div>
          <div className="grid gap-ds-sm sm:grid-cols-2">
            <Field label="Employment type">
              <Select {...register("employmentType")}><option>Full time</option><option>Part time</option><option>Contract</option><option>Temporary</option><option>Internship</option></Select>
            </Field>
            <Field label="Hiring team" error={errors.hiringTeam?.message}>
              <Input {...register("hiringTeam")} placeholder="Names separated by commas" />
            </Field>
          </div>
          <Field label="Description" error={errors.description?.message}>
            <Textarea rows={3} {...register("description")} />
          </Field>
          <Field label="Recruitment workflow" error={errors.workflow?.message}>
            <Select {...register("workflow")}>
              {unavailableSelection ? <option value={unavailableSelection.id} disabled>{unavailableSelection.name} (outside scope)</option> : null}
              {availableWorkflows.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>
          </Field>
          {selectedWorkflow ? (
            <p className="text-ds-sm text-ds-text-secondary">
              Stages: {(job?.workflow === selectedWorkflow.id ? job.stages : selectedWorkflow.stages).map((stage) => stage.name).join(" → ")}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AssessmentFormDialog({
  assessment,
  open,
  onOpenChange,
}: {
  assessment?: Assessment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const mutation = useAppMutation();
  const { notify } = useToast();
  const [qError, setQError] = useState("");
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(assessmentSchema),
  });

  useEffect(() => {
    if (!open) return;
    reset({
      title: assessment?.title ?? "",
      minutes: assessment?.minutes ?? 30,
      questionsText: (assessment?.questions ?? [])
        .map((q) => `${q.prompt} | ${q.answer}`)
        .join("\n"),
    });
  }, [open, assessment, reset]);

  const onSubmit = async (values: { title: string; minutes: number; questionsText: string }) => {
    const questions = parseQuestionsText(values.questionsText);
    if (!questions) {
      setQError("Each line must be: Question | Answer guide");
      return;
    }
    await mutation.mutateAsync((draft) => {
      if (assessment) {
        const idx = draft.hiring.tests.findIndex((t) => t.id === assessment.id);
        if (idx >= 0) {
          draft.hiring.tests[idx] = {
            ...draft.hiring.tests[idx],
            title: values.title,
            minutes: values.minutes,
            questions,
          };
        }
      } else {
        draft.hiring.tests.push({
          id: uid().slice(0, 8),
          title: values.title,
          minutes: values.minutes,
          status: "draft",
          questions,
        });
      }
    });
    notify("Assessment saved.");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) setQError(""); onOpenChange(next); }}>
      <DialogContent>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-ds-base" noValidate>
          <DialogHeader>
            <DialogTitle>{assessment ? "Prepare assessment" : "New assessment"}</DialogTitle>
            <DialogDescription>
              Enter one question per line as Question | Answer guide.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-ds-sm sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Field label="Title" error={errors.title?.message as string}>
                <Input {...register("title")} />
              </Field>
            </div>
            <Field label="Minutes" error={errors.minutes?.message as string}>
              <Input type="number" {...register("minutes")} />
            </Field>
          </div>
          <Field
            label="Questions"
            error={(errors.questionsText?.message as string) || qError}
          >
            <Textarea rows={4} {...register("questionsText")} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PreviewAssessmentDialog({
  assessment,
  open,
  onOpenChange,
}: {
  assessment: Assessment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!assessment) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{assessment.title}</DialogTitle>
          <DialogDescription>
            {assessment.minutes} minutes · {JOB_STATUS_LABELS[assessment.status]}
          </DialogDescription>
        </DialogHeader>
        <ol className="grid gap-ds-sm text-ds-base">
          {assessment.questions.map((q, i) => (
            <li key={i} className="rounded-ds-xl border border-ds-border-secondary p-ds-sm">
              <p className="font-ds-strong text-ds-text">
                {i + 1}. {q.prompt}
              </p>
              <p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">Answer guide: {q.answer}</p>
            </li>
          ))}
        </ol>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
