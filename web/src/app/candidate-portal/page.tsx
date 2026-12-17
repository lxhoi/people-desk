"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useRef, useState } from "react";
import { WorkspaceLink } from "@/components/demo-role";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Select, Textarea } from "@/components/ui/input";
import { useAppMutation, useAppState } from "@/lib/queries";
import { OUTCOME_LABELS } from "@/lib/seed";
import { notifyHiringTeam } from "@/lib/store";
import { setCandidateSession, useCandidateSession } from "@/lib/candidate-session";
import { formatDateTime } from "@/lib/utils";

const EMPTY_ANSWERS: string[] = [];

function CandidatePortalContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();
  const sessionEmail = useCandidateSession();

  const candidate = state.hiring.applications.find((a) => a.token === token);
  const job = candidate ? state.hiring.jobs.find((j) => j.id === candidate.job) : null;
  const assignedTest = candidate?.tests[candidate.stage];
  const candidateId = candidate?.id ?? "";
  const candidateStage = candidate?.stage ?? -1;
  const candidateKey = `${candidateId}:${candidateStage}`;

  const [answerState, setAnswerState] = useState<{ key: string; values: string[] } | null>(null);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [changeReason, setChangeReason] = useState("");
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const storedAnswers = assignedTest?.draft ?? assignedTest?.answers ?? EMPTY_ANSWERS;
  const answers = answerState?.key === candidateKey ? answerState.values : storedAnswers;
  const answersRef = useRef<string[]>(storedAnswers);
  const submittedTestRef = useRef("");
  const submitAssessmentRef = useRef<((finalAnswers: string[]) => Promise<void>) | null>(null);

  const submitAssessment = async (finalAnswers: string[]) => {
    if (!candidateId) return;
    const testKey = `${candidateId}:${candidateStage}`;
    if (submittedTestRef.current === testKey) return;
    submittedTestRef.current = testKey;
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((a) => a.id === candidateId);
      const test = target?.stage === candidateStage ? target.tests[target.stage] : undefined;
      if (!target || !test || !test.started || test.submitted) return;
      test.answers = (test.questions ?? []).map((_, idx) => finalAnswers[idx] ?? "");
      test.draft = test.answers;
      test.submitted = new Date().toISOString();
      test.result = "Pending review";
      const timedOut = Date.now() >= (test.expires ?? test.started + (test.minutes ?? 30) * 60_000);
      target.events.unshift({
        date: test.submitted,
        message: timedOut
          ? "Assessment time expired; saved answers submitted automatically."
          : "Assessment submitted.",
      });
      notifyHiringTeam(draft, target, `${target.name} submitted the ${test.title} assessment. It is ready to grade.`);
    });
    notify("Assessment submitted!");
  };

  useEffect(() => {
    submitAssessmentRef.current = submitAssessment;
  });

  useEffect(() => {
    answersRef.current = storedAnswers;
  }, [storedAnswers]);

  useEffect(() => {
    submittedTestRef.current = "";
  }, [candidateKey, assignedTest?.started, assignedTest?.submitted]);

  useEffect(() => {
    if (!assignedTest?.started || assignedTest.submitted) {
      return;
    }
    const deadline = assignedTest.expires ?? assignedTest.started + (assignedTest.minutes ?? 30) * 60_000;
    const updateRemainingTime = () => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemainingSeconds(seconds);
      if (seconds === 0 && submitAssessmentRef.current) {
        void submitAssessmentRef.current(answersRef.current);
      }
    };
    const timer = window.setInterval(updateRemainingTime, 1000);
    return () => window.clearInterval(timer);
  }, [assignedTest?.expires, assignedTest?.minutes, assignedTest?.started, assignedTest?.submitted]);

  const account = state.hiring.candidateAccounts?.find((item) => item.email === sessionEmail);
  if (!candidate && account) {
    const myApplications = state.hiring.applications.filter(
      (item) => item.accountEmail === account.email
    );
    return (
      <div className="mx-auto grid max-w-ds-screen-md gap-ds-md px-ds-lg py-ds-xxl">
        <header className="flex flex-wrap items-center justify-between gap-ds-sm">
          <div>
            <p className="text-ds-sm font-ds-strong uppercase text-ds-primary-text-active">Candidate Portal</p>
            <h1 className="text-ds-xl font-ds-strong text-ds-text">My applications</h1>
            <p className="text-ds-base text-ds-text-secondary">Signed in as {account.email}</p>
          </div>
          <div className="flex gap-ds-xs">
            <Button asChild variant="secondary"><Link href="/careers">Browse open roles</Link></Button>
            <Button variant="ghost" onClick={() => setCandidateSession("")}>Sign out</Button>
          </div>
        </header>
        <Card>
          <CardContent className="p-0">
            {myApplications.length ? (
              <ul className="divide-y divide-ds-border-secondary">
                {myApplications.map((item) => {
                  const appliedJob = state.hiring.jobs.find((j) => j.id === item.job);
                  return (
                    <li key={item.id}>
                      <Link
                        href={`/candidate-portal?token=${encodeURIComponent(item.token)}`}
                        className="flex items-center justify-between gap-ds-sm px-ds-md py-ds-base hover:bg-ds-fill-alter"
                      >
                        <span>
                          <span className="block font-ds-strong text-ds-text">{appliedJob?.title ?? "Role"}</span>
                          <span className="block text-ds-sm text-ds-text-secondary">
                            Applied {formatDateTime(item.created)} · {item.stages[item.stage]?.name}
                          </span>
                        </span>
                        <Badge variant={item.outcome === "hired" ? "success" : item.outcome === "rejected" ? "danger" : "default"}>
                          {OUTCOME_LABELS[item.outcome]}
                        </Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="p-ds-xl text-center text-ds-base text-ds-text-secondary">You have not applied for any role yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!candidate) {
    return (
      <div className="mx-auto max-w-ds-screen-md px-ds-lg py-ds-xxl">
        <Card>
          <CardContent className="p-ds-xl text-center">
            <h1 className="text-ds-xl font-ds-strong text-ds-text">Candidate link not found</h1>
            <p className="mt-ds-xs text-ds-base text-ds-text-secondary">
              Open a candidate from Hiring Workflow or apply on Public Careers.
            </p>
            <Button asChild className="mt-ds-base">
              <Link href="/careers">Go to Public Careers</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const currentStage = candidate.stages[candidate.stage];
  const test = assignedTest;
  const interview = candidate.interviews[candidate.stage];

  const handleStartTest = async () => {
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((a) => a.id === candidate.id);
      const test = target?.tests[target.stage];
      if (!test || test.started || test.submitted) return;
      test.started = Date.now();
      test.expires = test.started + (test.minutes ?? 30) * 60_000;
      test.draft = test.draft ?? [];
    });
    notify("Assessment started.");
  };

  const handleSubmitTest = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitAssessment(answersRef.current);
  };

  const handleConfirmInterview = async () => {
    const slot = selectedSlot || interview?.slots[0] || "";
    if (!slot) return;
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((a) => a.id === candidate.id);
      const iv = target?.interviews[target.stage];
      if (!target || !iv) return;
      iv.selected = slot;
      iv.status = "Confirmed";
      target.events.unshift({
        date: new Date().toISOString(),
        message: `Candidate confirmed interview slot: ${formatDateTime(slot)}.`,
      });
      notifyHiringTeam(draft, target, `${target.name} confirmed the interview for ${formatDateTime(slot)}.`);
    });
    notify("Interview confirmed. The hiring team has been notified.");
  };

  const handleRequestChange = async () => {
    if (!changeReason.trim()) return;
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.applications.find((a) => a.id === candidate.id);
      const iv = target?.interviews[target.stage];
      if (!target || !iv) return;
      iv.status = "Change requested";
      iv.notes = changeReason.trim();
      target.events.unshift({
        date: new Date().toISOString(),
        message: `Candidate requested new interview time: ${changeReason.trim()}`,
      });
      notifyHiringTeam(draft, target, `${target.name} asked for a different interview time: ${changeReason.trim()}`);
    });
    setChangeReason("");
    notify("Schedule change request sent to HR.");
  };

  return (
    <div className="min-h-screen bg-ds-fill-alter">
      <header className="border-b border-ds-border bg-ds-bg-container">
        <div className="mx-auto flex max-w-ds-screen-lg items-center justify-between px-ds-lg py-ds-base">
          <div>
            <p className="text-ds-sm font-ds-strong uppercase text-ds-primary-text-active">Candidate Portal</p>
            <h1 className="text-ds-lg font-ds-strong text-ds-text">
              {candidate.name} · {job?.title}
            </h1>
          </div>
          {account && candidate.accountEmail === account.email ? (
            <Link href="/candidate-portal" className="text-ds-base font-ds-strong text-ds-primary-text-active hover:underline">
              My applications
            </Link>
          ) : null}
          <WorkspaceLink className="text-ds-base font-ds-strong text-ds-primary-text-active hover:underline" />
        </div>
      </header>

      <main className="mx-auto grid max-w-ds-screen-lg gap-ds-md px-ds-lg py-ds-xl">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Application status</CardTitle>
              <p className="text-ds-sm text-ds-text-secondary">Current stage: {currentStage?.name}</p>
            </div>
            <Badge
              variant={
                candidate.outcome === "hired"
                  ? "success"
                  : candidate.outcome === "rejected"
                  ? "danger"
                  : "default"
              }
            >
              {OUTCOME_LABELS[candidate.outcome]}
            </Badge>
          </CardHeader>
        </Card>

        {test && candidate.outcome === "active" ? (
          <Card>
            <CardHeader>
              <CardTitle>Assessment: {test.title}</CardTitle>
              <Badge aria-live="polite">
                {test.submitted
                  ? "Submitted"
                  : test.started && remainingSeconds !== null
                    ? `Time left ${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, "0")}`
                    : `${test.minutes ?? 30} min`}
              </Badge>
            </CardHeader>
            <CardContent>
              {test.submitted ? (
                <p className="text-ds-base text-ds-text-secondary">
                  Submitted on {formatDateTime(test.submitted)}. Result: {test.result}.
                </p>
              ) : !test.started ? (
                <div className="grid gap-ds-sm">
                  <p className="text-ds-base text-ds-text-secondary">
                    You have one timed attempt. Start when you are ready.
                  </p>
                  <Button onClick={handleStartTest} className="w-fit">
                    Start assessment
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmitTest} className="grid gap-ds-base">
                  {(test.questions ?? []).map((q, idx) => (
                    <Field key={idx} label={`${idx + 1}. ${q.prompt}`}>
                      <Textarea
                        rows={3}
                        value={answers[idx] ?? ""}
                        disabled={remainingSeconds === 0}
                        onChange={(e) => {
                          const next = [...answers];
                          next[idx] = e.target.value;
                          answersRef.current = next;
                          setAnswerState({ key: candidateKey, values: next });
                          void mutation.mutateAsync((draft) => {
                            const target = draft.hiring.applications.find((a) => a.id === candidate.id);
                            if (target?.tests[target.stage] && !target.tests[target.stage].submitted) {
                              target.tests[target.stage].draft = next;
                            }
                          }).catch(() => notify("Could not save your assessment draft."));
                        }}
                      />
                    </Field>
                  ))}
                  <Button type="submit" className="w-fit" disabled={remainingSeconds === 0}>
                    Submit assessment
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        ) : null}

        {interview && candidate.outcome === "active" ? (
          <Card>
            <CardHeader>
              <CardTitle>Interview scheduling</CardTitle>
              <Badge>{interview.status}</Badge>
            </CardHeader>
            <CardContent className="grid gap-ds-base text-ds-base">
              <p className="text-ds-text-secondary">
                Interviewer: <strong>{interview.interviewer ?? "Hiring Manager"}</strong>
              </p>
              {interview.status === "Confirmed" && interview.selected ? (
                <p className="font-ds-strong text-ds-green-8">
                  Confirmed for {formatDateTime(interview.selected)}
                </p>
              ) : (
                <div className="grid gap-ds-sm">
                  <Field label="Choose an available slot">
                    <Select
                      value={selectedSlot || interview.slots[0] || ""}
                      onChange={(e) => setSelectedSlot(e.target.value)}
                    >
                      {interview.slots.map((slot) => (
                        <option key={slot} value={slot}>
                          {formatDateTime(slot)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Button onClick={handleConfirmInterview} className="w-fit">
                    Confirm interview time
                  </Button>
                </div>
              )}
              <div className="border-t border-ds-border-secondary pt-ds-sm">
                <Field label="Need a different time?">
                  <Textarea
                    rows={2}
                    value={changeReason}
                    onChange={(e) => setChangeReason(e.target.value)}
                    placeholder="Share your availability..."
                  />
                </Field>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-ds-xs"
                  onClick={handleRequestChange}
                  disabled={!changeReason.trim()}
                >
                  Request another time
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Demo Inbox ({candidate.messages.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {candidate.messages.length ? (
              <ul className="grid gap-ds-sm">
                {candidate.messages.map((m, i) => (
                  <li key={i} className="rounded-ds-xl border border-ds-border-secondary bg-ds-fill-alter p-ds-base">
                    <p className="font-ds-strong text-ds-text">{m.subject}</p>
                    <p className="mt-ds-xxs text-ds-base text-ds-text-secondary">{m.body}</p>
                    <p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">{formatDateTime(m.date)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ds-base text-ds-text-secondary">No emails received yet.</p>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

export default function CandidatePortalPage() {
  return (
    <Suspense fallback={<div className="p-ds-xl text-ds-base text-ds-text-secondary">Loading portal...</div>}>
      <CandidatePortalContent />
    </Suspense>
  );
}
