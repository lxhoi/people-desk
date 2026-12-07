"use client";

import { MoreVertical } from "lucide-react";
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
  PreviewJdDialog,
} from "@/components/hiring/candidate-modals";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAppMutation, useAppState } from "@/lib/queries";
import { buildJdText, JOB_STATUS_LABELS, OUTCOME_LABELS } from "@/lib/seed";
import type { Assessment, CandidateApplication, JobLifecycleStatus } from "@/lib/types";

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeDetailTab = requestedTab === "openings" || requestedTab === "interview-plan" || requestedTab === "postings" ? requestedTab : "settings";
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();

  const job = state.hiring.jobs.find((j) => j.id === id);

  const [previewJdOpen, setPreviewJdOpen] = useState(false);
  const [editJobOpen, setEditJobOpen] = useState(false);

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

  const jdHref = `data:text/plain;charset=utf-8,${encodeURIComponent(buildJdText(job))}`;
  const lifecycleStatus: JobLifecycleStatus = job.lifecycleStatus ?? (job.status === "draft" ? "draft" : "open");
  const canOpenJob = Boolean(job.title.trim() && job.department.trim() && job.location.trim() && job.description.trim() && job.workflow && job.stages.length);

  const changeLifecycleStatus = async (status: JobLifecycleStatus) => {
    if (status === "open" && !canOpenJob) {
      notify("Complete the job title, department, location, description and interview plan before opening this job.");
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

  const changeOpeningCount = async (openings: number) => {
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.jobs.find((item) => item.id === job.id);
      if (target) target.openings = Math.max(0, openings);
    });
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

        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#29213d]">{job.title}</h1>
            <p className="mt-1.5 text-sm text-[#625878]">
              {job.department} · {job.location} · {lifecycleStatus === "closed" ? "Archived" : lifecycleStatus === "open" ? "Open" : "Draft"} · Posting {JOB_STATUS_LABELS[job.status]}
            </p>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="secondary" size="sm" className="mt-3">{lifecycleStatus === "closed" ? "Archived" : lifecycleStatus === "open" ? "Open" : "Draft"} <span aria-hidden="true">⌄</span></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuItem disabled={lifecycleStatus === "open" || !canOpenJob} onSelect={() => changeLifecycleStatus("open")}>
                  <span><span className="block">Mark as Open</span>{!canOpenJob ? <span className="mt-1 block max-w-60 text-xs font-normal text-[#777680]">Missing required job details: title, department, location, description or interview plan.</span> : null}</span>
                </DropdownMenuItem>
                <DropdownMenuItem disabled={lifecycleStatus === "draft"} onSelect={() => changeLifecycleStatus("draft")}>Mark as Draft</DropdownMenuItem>
                <DropdownMenuItem disabled={lifecycleStatus === "closed"} destructive onSelect={() => changeLifecycleStatus("closed")}><span><span className="block">Archive</span><span className="mt-1 block text-xs font-normal">Close this job and hide it from the job list.</span></span></DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="flex items-center gap-2">
            <Button asChild>
              <Link href={`/hiring/pipeline?job=${job.id}`}>View candidates</Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="icon" aria-label={`More actions for ${job.title}`}>
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => setEditJobOpen(true)}>Edit</DropdownMenuItem>
                <DropdownMenuItem disabled={job.status !== "published" && lifecycleStatus !== "open"} onSelect={handleToggleStatus}>
                  {job.status === "published" ? "Unpublish" : "Publish"}
                </DropdownMenuItem>
                <DropdownMenuItem destructive onSelect={handleDeleteJob}>
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <nav aria-label="Job settings" className="flex flex-wrap gap-2 border-b border-[#e4e5eb]">
          {([ ["settings", "Settings"], ["openings", "Openings"], ["interview-plan", "Interview Plan"], ["postings", "Job Postings"] ] as const).map(([tab, label]) => <Link key={tab} href={tab === "settings" ? `/hiring/jobs/${job.id}` : `/hiring/jobs/${job.id}?tab=${tab}`} aria-current={activeDetailTab === tab ? "page" : undefined} className={`rounded-t-lg px-4 py-2 text-sm font-semibold ${activeDetailTab === tab ? "border border-b-white border-[#e4e5eb] bg-white text-[#5147bd]" : "text-[#625878] hover:bg-[#f7f6fb]"}`}>{label}</Link>)}
        </nav>

        {activeDetailTab === "openings" ? <Card>
          <CardHeader><div><CardTitle>Openings</CardTitle><p className="mt-1 text-sm text-[#625878]">Manage planned hiring capacity for this job.</p></div></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <label className="rounded-xl border border-[#e4e5eb] p-4"><span className="text-sm text-[#625878]">Planned openings</span><Input type="number" min="0" aria-label="Planned openings" defaultValue={job.openings ?? 0} className="mt-2 max-w-36" onBlur={(event) => changeOpeningCount(Number(event.target.value))} /></label>
            <div className="rounded-xl border border-[#e4e5eb] p-4"><p className="text-sm text-[#625878]">Active candidates</p><p className="mt-1 text-2xl font-bold text-[#29213d]">{candidates.filter((candidate) => candidate.outcome === "active").length}</p></div>
            <p className="text-sm text-[#625878] sm:col-span-2">Projected hires are not available yet. Use active candidate activity alongside planned openings for now.</p>
          </CardContent>
        </Card> : null}

        {activeDetailTab === "interview-plan" ? <Card><CardHeader><div><CardTitle>Interview Plan</CardTitle><p className="mt-1 text-sm text-[#625878]">{state.hiring.workflows.find((workflow) => workflow.id === job.workflow)?.name ?? "Custom interview plan"}</p></div></CardHeader><CardContent><ol className="grid gap-2">{job.stages.map((stage, index) => <li key={stage.id} className="flex items-start gap-3 rounded-lg border border-[#e4e5eb] p-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#efeaff] text-sm font-bold text-[#5147bd]">{index + 1}</span><div><p className="font-semibold text-[#29213d]">{stage.name}</p><p className="text-xs capitalize text-[#625878]">{stage.kind}</p>{stage.criteria ? <p className="mt-1 text-sm text-[#625878]">{stage.criteria}</p> : null}</div></li>)}</ol><Button className="mt-4" variant="secondary" onClick={() => setEditJobOpen(true)}>Edit interview plan</Button></CardContent></Card> : null}

        {activeDetailTab === "postings" ? <Card><CardHeader><div><CardTitle>Job Postings</CardTitle><p className="mt-1 text-sm text-[#625878]">Posting visibility is separate from the job’s Open / Draft / Archived status.</p></div></CardHeader><CardContent className="flex flex-wrap items-center justify-between gap-4"><div><p className="font-semibold text-[#29213d]">Career site posting</p><p className="text-sm text-[#625878]">{JOB_STATUS_LABELS[job.status]}</p></div><div className="flex flex-wrap items-center gap-2"><Button variant={job.status === "published" ? "secondary" : "default"} disabled={job.status !== "published" && lifecycleStatus !== "open"} onClick={handleToggleStatus}>{job.status === "published" ? "Unpublish" : "Publish"}</Button>{job.status === "published" ? <Button asChild variant="secondary"><Link href={`/careers/${job.id}`} target="_blank" rel="noreferrer">Preview public posting ↗</Link></Button> : null}</div></CardContent></Card> : null}

        {activeDetailTab === "settings" ? <Card>
          <CardHeader>
            <CardTitle>Job description</CardTitle>
            <div className="flex shrink-0 items-center gap-2">
              <Button onClick={() => setPreviewJdOpen(true)}>Preview full JD</Button>
              <Button asChild variant="secondary">
                <a download={`${job.id}-job-description.txt`} href={jdHref}>
                  Download
                </a>
              </Button>
            </div>
          </CardHeader>
        </Card> : null}

        {activeDetailTab === "settings" ? <Card id="top-fits">
          <CardHeader>
            <div>
              <CardTitle>Top-fits</CardTitle>
              <p className="mt-0.5 text-xs text-[#625878]">
                Review submitted applications against this job’s configured stages. Candidate order
                is not an automated ranking.
              </p>
            </div>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Candidate</TableHead>
                <TableHead>Current stage</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {candidates.length ? (
                candidates.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => setProfileCandidate(item)}
                        className="cursor-pointer font-bold text-[#5833d8] hover:underline"
                      >
                        {item.name}
                      </button>
                      <p className="text-xs text-[#625878]">{item.email}</p>
                    </TableCell>
                    <TableCell>{item.stages[item.stage]?.name}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          item.outcome === "hired"
                            ? "success"
                            : item.outcome === "rejected"
                            ? "danger"
                            : "default"
                        }
                      >
                        {OUTCOME_LABELS[item.outcome]}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {item.outcome === "active" ? (
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setAcceptMode("next");
                              setAcceptCandidate(item);
                            }}
                          >
                            Accept
                          </Button>
                          {item.interviews[item.stage]?.status === "Change requested" ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setAcceptMode("current");
                                setAcceptCandidate(item);
                              }}
                            >
                              Offer new times
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setDeclineCandidate(item)}
                          >
                            Decline
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-[#8b81a3]">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-[#625878]">
                    No candidates for this role yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card> : null}
      </div>

      <PreviewJdDialog job={job} open={previewJdOpen} onOpenChange={setPreviewJdOpen} />
      <JobFormDialog job={job} open={editJobOpen} onOpenChange={setEditJobOpen} />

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
