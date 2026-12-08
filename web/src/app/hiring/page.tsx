"use client";

import {
  BriefcaseBusiness,
  Clock3,
  Eye,
  List,
  MapPin,
  MoreVertical,
  Search,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useState } from "react";
import { AppShell } from "@/components/app-shell";
import {
  AssessmentFormDialog,
  JobFormDialog,
  PreviewAssessmentDialog,
  WorkflowFormDialog,
} from "@/components/hiring/candidate-modals";
import type { HiringTab } from "@/components/hiring/hiring-nav";
import { useToast } from "@/components/providers";
import { matchesFilters, SavedFilterBar, type FilterClause, type FilterField } from "@/components/ui/saved-filter-bar";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAppMutation, useAppState } from "@/lib/queries";
import { EMAIL_TYPE_LABELS, JOB_STATUS_LABELS } from "@/lib/seed";
import type { Assessment, EmailTemplateKey, Job, JobLifecycleStatus, Workflow } from "@/lib/types";

const JOB_FILTER_FIELDS: FilterField[] = [
  { id: "status", label: "Posting Visibility", type: "select", options: ["published", "draft", "unpublished"], optionLabels: { published: "Visible", draft: "Draft", unpublished: "Not visible" } },
  { id: "lifecycleStatus", label: "Job Status", type: "select", options: ["open", "draft", "closed"], optionLabels: { open: "Open", draft: "Draft", closed: "Archived" } },
  { id: "title", label: "Title", type: "text", operators: ["contains", "does not contain", "equals", "is not"] },
  { id: "team", label: "Team", type: "text", operators: ["contains", "does not contain", "equals", "is not"] },
  { id: "department", label: "Department", type: "text", operators: ["contains", "does not contain", "equals", "is not"] },
  { id: "employmentType", label: "Employment Type", type: "select", options: ["Full time", "Part time", "Contract", "Temporary", "Internship"] },
  { id: "hiringTeam", label: "Hiring Team", type: "text", options: ["Hà Linh", "An Nguyễn", "Mai Tú", "Võ Hà", "Ngọc Mai", "Tuấn Nam"], operators: ["contains", "does not contain", "equals", "is not"] },
  { id: "location", label: "Location", type: "text", operators: ["contains", "does not contain", "equals", "is not"] },
];

function HiringContent() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab: HiringTab =
    tabParam === "workflows" || tabParam === "assessments" || tabParam === "templates"
      ? tabParam
      : "jobs";

  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();

  const [jobSearch, setJobSearch] = useState("");
  const [jobFilters, setJobFilters] = useState<FilterClause[]>([]);
  const [activeSavedFilter, setActiveSavedFilter] = useState("new");
  const [jobsView, setJobsView] = useState<"pipeline" | "list">("pipeline");
  const [forecastJob, setForecastJob] = useState<Job | null>(null);
  const [collapsedDepartments, setCollapsedDepartments] = useState<Set<string>>(new Set());

  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);

  const [workflowModalOpen, setWorkflowModalOpen] = useState(false);
  const [editingWorkflow, setEditingWorkflow] = useState<Workflow | null>(null);
  const [viewingWorkflow, setViewingWorkflow] = useState<Workflow | null>(null);
  const [deletingWorkflow, setDeletingWorkflow] = useState<Workflow | null>(null);
  const [confirmDeleteJobs, setConfirmDeleteJobs] = useState<Job[] | null>(null);

  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [previewAssessment, setPreviewAssessment] = useState<Assessment | null>(null);

  const [editingTemplateKey, setEditingTemplateKey] = useState<EmailTemplateKey | null>(null);
  const [tplSubject, setTplSubject] = useState("");
  const [tplBody, setTplBody] = useState("");

  if (state.role !== "admin") {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <h1 className="text-xl font-bold text-[#29213d]">Access restricted</h1>
          <p className="mt-2 text-sm text-[#625878]">
            Hiring setup and the candidate pipeline require the Admin / HR demo role.
          </p>
        </CardContent>
      </Card>
    );
  }

  const handleToggleJobStatus = async (job: Job) => {
    const nextStatus = job.status === "published" ? "unpublished" : "published";
    if (nextStatus === "published" && lifecycleStatus(job) !== "open") {
      notify("Open this job before publishing its posting.");
      return;
    }
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.jobs.find((j) => j.id === job.id);
      if (target) target.status = nextStatus;
    });
    notify(`${job.title} ${nextStatus}.`);
  };

  const lifecycleStatus = (job: Job): JobLifecycleStatus => job.lifecycleStatus ?? (job.status === "draft" ? "draft" : "open");
  const canOpenJob = (job: Job) => Boolean(job.title.trim() && job.department.trim() && job.location.trim() && job.description.trim() && job.workflow && (job.stages.length > 0));
  const changeLifecycleStatus = async (job: Job, status: JobLifecycleStatus) => {
    if (status === "open" && !canOpenJob(job)) { notify("Complete the job title, department, location, description and interview plan before opening this job."); return; }
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.jobs.find((item) => item.id === job.id);
      if (target) {
        target.lifecycleStatus = status;
        if (status === "closed") target.status = "unpublished";
      }
    });
    notify(`${job.title} is now ${status === "open" ? "Open" : status === "closed" ? "Closed" : "Draft"}.`);
  };
  const updateJob = async (job: Job, patch: Partial<Job>) => {
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.jobs.find((item) => item.id === job.id);
      if (target) Object.assign(target, patch);
    });
  };

  const handleConfirmDeleteJobs = async () => {
    if (!confirmDeleteJobs?.length) return;
    const ids = new Set(confirmDeleteJobs.map((j) => j.id));
    await mutation.mutateAsync((draft) => {
      draft.hiring.jobs = draft.hiring.jobs.filter((j) => !ids.has(j.id));
      draft.hiring.applications = draft.hiring.applications.filter((a) => !ids.has(a.job));
    });
    notify(`${confirmDeleteJobs.length} job description(s) deleted.`);
    setConfirmDeleteJobs(null);
  };

  const handleConfirmDeleteWorkflow = async () => {
    if (!deletingWorkflow) return;
    const inUse = state.hiring.jobs.some((j) => j.workflow === deletingWorkflow.id);
    if (inUse) return;
    await mutation.mutateAsync((draft) => {
      draft.hiring.workflows = draft.hiring.workflows.filter((w) => w.id !== deletingWorkflow.id);
    });
    notify("Workflow deleted.");
    setDeletingWorkflow(null);
  };

  const handleToggleTest = async (test: Assessment) => {
    await mutation.mutateAsync((draft) => {
      const t = draft.hiring.tests.find((x) => x.id === test.id);
      if (t) t.status = t.status === "published" ? "unpublished" : "published";
    });
    notify("Assessment status updated.");
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplateKey || !tplSubject.trim() || !tplBody.trim()) return;
    await mutation.mutateAsync((draft) => {
      draft.hiring.templates[editingTemplateKey] = {
        subject: tplSubject.trim(),
        body: tplBody.trim(),
      };
    });
    notify("Email template saved.");
    setEditingTemplateKey(null);
  };

  const headingByTab: Record<HiringTab, { title: string; subtitle?: string }> = {
    jobs: { title: "Hiring" },
    workflows: {
      title: "Recruitment Workflow Settings",
      subtitle: "Save reusable stages, then configure and reorder the stages for each job description.",
    },
    assessments: {
      title: "Assessments",
      subtitle: "Prepare tests before assigning one to a candidate.",
    },
    templates: {
      title: "Email Templates",
      subtitle: "Customize automated interview, offer, welcome and rejection messages.",
    },
  };

  const filteredJobs = state.hiring.jobs.filter((job) => {
    const query = jobSearch.trim().toLowerCase();
    const matchesSearch =
      !query ||
      [job.title, job.team ?? "", job.department, job.location].some((value) => value.toLowerCase().includes(query));
    return (
      matchesSearch && (activeSavedFilter !== "my-jobs" || job.hiringTeam?.includes("Hà Linh") || job.followers?.includes("Hà Linh")) && matchesFilters({ ...job, lifecycleStatus: lifecycleStatus(job) }, jobFilters, JOB_FILTER_FIELDS)
    );
  });
  const jobsByDepartment = filteredJobs.reduce<Record<string, Job[]>>((groups, job) => {
    (groups[job.department] ??= []).push(job);
    return groups;
  }, {});
  const maxStageColumns = Math.max(
    1,
    ...state.hiring.jobs.map((job) => {
      const workflow = state.hiring.workflows.find((item) => item.id === job.workflow);
      return (workflow?.stages ?? job.stages).length;
    }),
  );
  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#29213d]">
            {headingByTab[activeTab].title}
          </h1>
          {headingByTab[activeTab].subtitle ? (
            <p className="mt-1.5 text-sm text-[#625878]">{headingByTab[activeTab].subtitle}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeTab === "jobs" ? (
            <>
              <Button asChild variant="secondary" className="h-11 rounded-xl px-5">
                <Link href="/careers">Public Career <span aria-hidden="true">↗</span></Link>
              </Button>
              <Button
                className="h-11 rounded-xl px-5"
                onClick={() => {
                  setEditingJob(null);
                  setJobModalOpen(true);
                }}
              >
                + Create Job
              </Button>
            </>
          ) : null}
          {activeTab === "workflows" ? (
            <Button
              onClick={() => {
                setEditingWorkflow(null);
                setWorkflowModalOpen(true);
              }}
            >
              New workflow
            </Button>
          ) : null}
          {activeTab === "assessments" ? (
            <Button
              onClick={() => {
                setEditingAssessment(null);
                setAssessmentModalOpen(true);
              }}
            >
              New assessment
            </Button>
          ) : null}
        </div>
      </header>

      {activeTab === "jobs" ? (
        <div className="grid gap-4">
          <SavedFilterBar scope="jobs" fields={JOB_FILTER_FIELDS} clauses={jobFilters} onClausesChange={setJobFilters} onUndoClear={setJobFilters} canSeeShared={state.role === "admin"} onViewChange={setActiveSavedFilter} compact />
      <section>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4e5eb] py-3">
            <label className="relative block w-full max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#777782]" />
              <Input aria-label="Search jobs" placeholder="Search jobs..." value={jobSearch} onChange={(event) => setJobSearch(event.target.value)} className="h-10 rounded-xl border-[#dfe1e7] pl-10" />
            </label>
            <div className="relative ml-auto flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#898795] p-0.5" role="group" aria-label="Jobs view">
              <button type="button" aria-pressed={jobsView === "pipeline"} onClick={() => setJobsView("pipeline")} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5] ${jobsView === "pipeline" ? "bg-[#5147bd] text-white hover:bg-[#453aa8]" : "text-[#5f5e68] hover:bg-[#f0efff]"}`}>▤ Pipeline</button>
              <button type="button" aria-pressed={jobsView === "list"} onClick={() => setJobsView("list")} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5] ${jobsView === "list" ? "bg-[#5147bd] text-white hover:bg-[#453aa8]" : "text-[#5f5e68] hover:bg-[#f0efff]"}`}><List className="h-4 w-4" />List</button>
            </div>
            </div>
          </div>
          {jobsView === "pipeline" ? (
            <div className="grid gap-5 py-4">
              {Object.entries(jobsByDepartment).map(([department, jobs]) => (
                <section key={department}>
                  <button type="button" onClick={() => setCollapsedDepartments((previous) => { const next = new Set(previous); if (next.has(department)) next.delete(department); else next.add(department); return next; })} className="mb-3 inline-flex items-center gap-2 px-1 text-sm font-semibold text-[#6c6b75]">
                    {department}<span className={`transition-transform ${collapsedDepartments.has(department) ? "-rotate-90" : "rotate-90"}`}>⌄</span><span className="text-xs font-normal text-[#96959e]">{jobs.length}</span>
                  </button>
                  {!collapsedDepartments.has(department) ? <div className="grid gap-3">
                    {jobs.map((job) => {
                      const workflow = state.hiring.workflows.find((item) => item.id === job.workflow);
                      const applications = state.hiring.applications.filter((item) => item.job === job.id);
                      return (
                        <article key={job.id} className="overflow-hidden rounded-xl border border-[#e1e2e8] bg-white">
                          <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-5">
                            <div className="min-w-0 flex-1">
                              <Link href={`/hiring/jobs/${job.id}`} className="text-xl font-bold tracking-tight text-[#25242a] hover:text-[#5147bd]">{job.title}</Link>
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-[#53525b]">
                                <label className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[#e1e2e8] bg-white px-2.5"><BriefcaseBusiness className="h-3.5 w-3.5" /><Select aria-label={`${job.title} status`} value={lifecycleStatus(job)} onChange={(event) => changeLifecycleStatus(job, event.target.value as JobLifecycleStatus)} className="h-7 border-0 bg-transparent px-0 py-0 text-xs font-semibold focus-visible:ring-0"><option value="draft">Draft</option><option value="open" disabled={!canOpenJob(job)}>Open{!canOpenJob(job) ? " · missing details" : ""}</option><option value="closed">Closed</option></Select></label>
                                <button type="button" onClick={() => handleToggleJobStatus(job)} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#e1e2e8] px-2.5 hover:border-[#613ae5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><Eye className="h-3.5 w-3.5" />{job.status === "published" ? "Visible" : "Not visible"}</button>
                                <button type="button" onClick={() => { setEditingJob(job); setJobModalOpen(true); }} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#e1e2e8] px-2.5 hover:border-[#613ae5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><Users className="h-3.5 w-3.5" />{job.department}</button>
                                <button type="button" onClick={() => { setEditingJob(job); setJobModalOpen(true); }} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#e1e2e8] px-2.5 hover:border-[#613ae5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><MapPin className="h-3.5 w-3.5" />{job.location}</button>
                                <button type="button" onClick={() => { setEditingJob(job); setJobModalOpen(true); }} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#e1e2e8] px-2.5 hover:border-[#613ae5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><BriefcaseBusiness className="h-3.5 w-3.5" />{job.employmentType ?? "Full time"}</button>
                                <button type="button" onClick={() => { setEditingJob(job); setJobModalOpen(true); }} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#e1e2e8] px-2.5 hover:border-[#613ae5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><Users className="h-3.5 w-3.5" />{job.hiringTeam?.join(", ") || workflow?.name || "Hiring team"}</button>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="text-right text-xs text-[#777680]"><p>Active candidates</p><p className="mt-0.5 text-base font-semibold text-[#45444d]">{applications.filter((item) => item.outcome === "active").length}</p><Link href={`/hiring/jobs/${job.id}#top-fits`} className="mt-1 block font-semibold text-[#5147bd] hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]">View Top-fits</Link></div>
                              <button type="button" onClick={() => setForecastJob(job)} aria-label={`View projected hires for ${job.title}`} title="Projected hires and openings" className="grid h-10 w-10 place-items-center rounded-lg border border-[#e1e2e8] text-[#5147bd] hover:bg-[#f4f0ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><Clock3 className="h-4 w-4" /></button>
                              <div className="h-10 w-px bg-[#e1e2e8]" />
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="secondary" size="icon" aria-label={`More actions for ${job.title}`}><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent>
                                  <DropdownMenuItem onSelect={() => { setEditingJob(job); setJobModalOpen(true); }}>Edit</DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => handleToggleJobStatus(job)}>{job.status === "published" ? "Unpublish" : "Publish"}</DropdownMenuItem>
                                  <DropdownMenuItem destructive onSelect={() => setConfirmDeleteJobs([job])}>Delete</DropdownMenuItem>
                                  <DropdownMenuItem asChild><Link href={`/hiring/pipeline?job=${job.id}`}>Open candidate pipeline</Link></DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                          <div className="flex overflow-x-auto border-t border-[#e1e2e8] px-4 py-3 sm:px-5">
                            <div className="mr-3 grid min-w-[116px] shrink-0 content-center gap-1 border-r border-[#e1e2e8] pr-4 text-xs text-[#777680]">
                              <span>Lead stages <strong className="float-right text-[#44434c]">{applications.filter((app) => app.outcome === "active" && app.stage === 0).length}</strong></span>
                              <span>Applicants <strong className="float-right text-[#44434c]">{applications.length}</strong></span>
                            </div>
                            <div className="grid min-w-0 flex-1" style={{ gridTemplateColumns: `repeat(${maxStageColumns}, minmax(130px, 1fr))` }}>
                              {(workflow?.stages ?? job.stages).map((stage, index) => {
                                const count = applications.filter((app) => app.outcome === "active" && app.stage === index).length;
                                const accent = ["#db5a5c", "#e7c944", "#54a477", "#8b7bea"][index % 4];
                                return <Link key={stage.id} href={`/hiring/pipeline?job=${job.id}`} className="flex min-w-0 items-center gap-2 px-3 py-1.5 hover:bg-[#fafaff]">
                                  <span className="h-11 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: accent }} />
                                  <span className="min-w-0"><span className="block truncate text-xs text-[#777680]">{stage.name}</span><strong className="mt-0.5 block text-lg font-medium leading-none text-[#48474f]">{count}</strong></span>
                                </Link>;
                              })}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div> : null}
                </section>
              ))}
              {!filteredJobs.length ? <div className="rounded-xl border border-dashed border-[#d9dae1] bg-white p-10 text-center"><p className="text-sm text-[#625878]">No jobs match these filters.</p><Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => { setJobFilters([]); setJobSearch(""); }}>Clear filters</Button></div> : null}
            </div>
          ) : (
            <div className="grid gap-3 py-4">
              {filteredJobs.map((job) => {
                const workflow = state.hiring.workflows.find((item) => item.id === job.workflow);
                const applications = state.hiring.applications.filter((item) => item.job === job.id);
                const activeCandidates = applications.filter((item) => item.outcome === "active").length;
                const status = lifecycleStatus(job);
                const teamLabel = job.team && job.team !== job.department ? `${job.team} · ${job.department}` : job.department;
                return (
                  <article key={job.id} className="rounded-xl border border-[#e1e2e8] bg-white px-4 py-4 transition-colors hover:border-[#d5d0e6] sm:px-5">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/hiring/jobs/${job.id}`} className="text-base font-bold tracking-tight text-[#29213d] hover:text-[#5147bd] hover:underline">{job.title}</Link>
                          <span className={`text-xs font-semibold ${status === "open" ? "text-[#267347]" : status === "closed" ? "text-[#625878]" : "text-[#5147bd]"}`}>{status === "open" ? "Open" : status === "closed" ? "Closed" : "Draft"}</span>
                          <span aria-hidden="true" className="text-xs text-[#9a97a5]">·</span>
                          <span className={`text-xs font-medium ${job.status === "published" ? "text-[#267347]" : "text-[#625878]"}`}>{job.status === "published" ? "Visible" : job.status === "draft" ? "Draft posting" : "Not visible"}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#625878]">
                          <span>{teamLabel}</span><span aria-hidden="true">·</span><span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{job.location}</span><span aria-hidden="true">·</span><span>{job.employmentType ?? "Full time"}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 md:justify-end">
                        <Link href={`/hiring/jobs/${job.id}?tab=openings`} className="min-w-20 rounded-md px-1 py-1 text-left hover:bg-[#f4f0ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]">
                          <span className="block text-xs text-[#777680]">Openings</span><strong className="mt-0.5 block text-base font-semibold text-[#29213d]">{job.openings ?? 0}</strong>
                        </Link>
                        <Link href={`/hiring/pipeline?job=${job.id}`} className="min-w-28 rounded-md px-1 py-1 text-left hover:bg-[#f4f0ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]">
                          <span className="block text-xs text-[#777680]">Active candidates</span><strong className="mt-0.5 block text-base font-semibold text-[#29213d]">{activeCandidates}</strong>
                        </Link>
                        <Link href={`/hiring/jobs/${job.id}#top-fits`} className="text-sm font-semibold text-[#5147bd] hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]">Top fits</Link>
                        <Button type="button" variant="secondary" size="sm" onClick={() => { setEditingJob(job); setJobModalOpen(true); }}>Edit</Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button variant="secondary" size="icon" aria-label={`More actions for ${job.title}`}><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent>
                            <DropdownMenuItem onSelect={() => { setEditingJob(job); setJobModalOpen(true); }}>Edit</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => handleToggleJobStatus(job)}>{job.status === "published" ? "Unpublish" : "Publish"}</DropdownMenuItem>
                            <DropdownMenuItem destructive onSelect={() => setConfirmDeleteJobs([job])}>Delete</DropdownMenuItem>
                            <DropdownMenuItem asChild><Link href={`/hiring/pipeline?job=${job.id}`}>Open candidate pipeline</Link></DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    <div className="mt-3 overflow-x-auto border-t border-[#e1e2e8] pt-2">
                      <div className="grid" style={{ gridTemplateColumns: `repeat(${maxStageColumns}, minmax(132px, 1fr))` }}>
                        {(workflow?.stages ?? job.stages).map((stage, index) => {
                          const count = applications.filter((item) => item.outcome === "active" && item.stage === index).length;
                          return (
                            <Link key={stage.id} href={`/hiring/pipeline?job=${job.id}&stage=${index}`} className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-md px-3 py-2 text-center hover:bg-[#f6f4fc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5] ${index ? "border-l border-[#e1e2e8]" : ""}`}>
                              <strong className="text-base font-semibold leading-none text-[#45444d]">{count}</strong><span className="max-w-full truncate text-xs text-[#777680]">{stage.name}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>

                    <details className="group mt-1">
                      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-[#625878] hover:text-[#5147bd] focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]">More job details<span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span></summary>
                      <div className="mt-2 grid gap-2 rounded-lg bg-[#f8f7fb] p-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                        <p><span className="block text-[#777680]">Requisition ID</span><span className="mt-0.5 block font-medium text-[#29213d]">{job.requisitionId || "—"}</span></p>
                        <p><span className="block text-[#777680]">Interview plan</span><span className="mt-0.5 block font-medium text-[#29213d]">{workflow?.name ?? "—"}</span></p>
                        <p><span className="block text-[#777680]">Hiring team</span><span className="mt-0.5 block font-medium text-[#29213d]">{job.hiringTeam?.join(", ") || "—"}</span></p>
                        <p><span className="block text-[#777680]">Applicants</span><span className="mt-0.5 block font-medium text-[#29213d]">{applications.length}</span></p>
                      </div>
                    </details>
                  </article>
                );
              })}
              {!filteredJobs.length ? <div className="p-10 text-center"><p className="text-sm text-[#625878]">No jobs match these filters.</p><Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => { setJobFilters([]); setJobSearch(""); }}>Clear filters</Button></div> : null}
            </div>
          )}
          </section>
        </div>
      ) : null}

      {activeTab === "workflows" ? (
        <Card>
          <CardHeader>
            <CardTitle>Workflows</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Workflow</TableHead>
                <TableHead>Stage order</TableHead>
                <TableHead>Assigned jobs</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.hiring.workflows.map((wf) => (
                <TableRow key={wf.id}>
                  <TableCell className="font-bold">{wf.name}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {wf.stages.map((s) => (
                        <Badge key={s.id} variant="muted">
                          {s.name}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    {state.hiring.jobs.filter((j) => j.workflow === wf.id).length}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setViewingWorkflow(wf)}
                      >
                        View
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingWorkflow(wf);
                          setWorkflowModalOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setDeletingWorkflow(wf)}
                      >
                        Delete
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      {activeTab === "assessments" ? (
        <Card>
          <CardHeader>
            <CardTitle>Assessment list</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Assessment</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.hiring.tests.map((test) => (
                <TableRow key={test.id}>
                  <TableCell>
                    <p className="font-bold">{test.title}</p>
                    <p className="text-xs text-[#625878]">{test.questions.length} questions</p>
                  </TableCell>
                  <TableCell>{test.minutes} min</TableCell>
                  <TableCell>
                    <Badge variant={test.status === "published" ? "success" : "muted"}>
                      {JOB_STATUS_LABELS[test.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setPreviewAssessment(test)}
                      >
                        Preview
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingAssessment(test);
                          setAssessmentModalOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleToggleTest(test)}
                      >
                        {test.status === "published" ? "Unpublish" : "Publish"}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      {activeTab === "templates" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {(Object.keys(EMAIL_TYPE_LABELS) as EmailTemplateKey[]).map((key) => {
            const tpl = state.hiring.templates[key];
            return (
              <Card key={key}>
                <CardHeader>
                  <CardTitle>{EMAIL_TYPE_LABELS[key]}</CardTitle>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setEditingTemplateKey(key);
                      setTplSubject(tpl.subject);
                      setTplBody(tpl.body);
                    }}
                  >
                    Edit
                  </Button>
                </CardHeader>
                <CardContent className="grid gap-1.5 text-sm">
                  <p className="font-semibold text-[#29213d]">{tpl.subject}</p>
                  <p className="text-[#625878]">{tpl.body}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}

      <JobFormDialog job={editingJob} open={jobModalOpen} onOpenChange={setJobModalOpen} />
      <Dialog open={Boolean(forecastJob)} onOpenChange={(open) => !open && setForecastJob(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Projected hires</DialogTitle><DialogDescription>{forecastJob?.title} · Opening and hiring activity</DialogDescription></DialogHeader>
          <div className="grid gap-3 rounded-xl bg-[#f7f6fb] p-4 text-sm text-[#4a4160]">
            <p className="flex justify-between"><span>Planned openings</span><strong>{forecastJob?.openings ?? 0}</strong></p>
            <p className="flex justify-between"><span>Active candidates</span><strong>{state.hiring.applications.filter((item) => item.job === forecastJob?.id && item.outcome === "active").length}</strong></p>
            <p className="border-t border-[#e7e1f7] pt-3 text-xs text-[#625878]">Projected hires are not available yet. This view summarizes opening capacity and current pipeline activity.</p>
          </div>
          <DialogFooter><Button variant="secondary" onClick={() => setForecastJob(null)}>Close</Button><Button asChild><Link href={`/hiring/jobs/${forecastJob?.id}?tab=openings`}>Manage openings</Link></Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <WorkflowFormDialog
        workflow={editingWorkflow}
        open={workflowModalOpen}
        onOpenChange={setWorkflowModalOpen}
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

      <Dialog
        open={Boolean(viewingWorkflow)}
        onOpenChange={(o) => !o && setViewingWorkflow(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{viewingWorkflow?.name}</DialogTitle>
            <DialogDescription>Stage order and types</DialogDescription>
          </DialogHeader>
          <ol className="grid gap-2 text-sm">
            {viewingWorkflow?.stages.map((s, idx) => (
              <li key={s.id} className="rounded-xl border border-[#efeafd] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#29213d]">
                    {idx + 1}. {s.name}
                  </span>
                  <Badge variant="muted">{s.kind}</Badge>
                </div>
                <p className="mt-1 text-xs text-[#625878]">{s.criteria}</p>
              </li>
            ))}
          </ol>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setViewingWorkflow(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deletingWorkflow)}
        onOpenChange={(o) => !o && setDeletingWorkflow(null)}
      >
        <DialogContent>
          {deletingWorkflow &&
          state.hiring.jobs.some((j) => j.workflow === deletingWorkflow.id) ? (
            <>
              <DialogHeader>
                <DialogTitle>Deletion blocked</DialogTitle>
                <DialogDescription>
                  Workflow “{deletingWorkflow.name}” is assigned to{" "}
                  {state.hiring.jobs.filter((j) => j.workflow === deletingWorkflow.id).length} job
                  description(s). Reassign or delete those JDs first.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="secondary" onClick={() => setDeletingWorkflow(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Confirm and delete workflow?</DialogTitle>
                <DialogDescription>
                  “{deletingWorkflow?.name}” will be removed permanently.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="secondary" onClick={() => setDeletingWorkflow(null)}>
                  Cancel
                </Button>
                <Button variant="danger" onClick={handleConfirmDeleteWorkflow}>
                  Delete workflow
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(confirmDeleteJobs?.length)}
        onOpenChange={(o) => !o && setConfirmDeleteJobs(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm JD deletion?</DialogTitle>
            <DialogDescription>
              {confirmDeleteJobs?.length === 1
                ? `Delete “${confirmDeleteJobs[0].title}” and its applications?`
                : `Delete ${confirmDeleteJobs?.length} selected job descriptions and their applications?`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmDeleteJobs(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmDeleteJobs}>
              Delete selected JDs
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(editingTemplateKey)}
        onOpenChange={(o) => !o && setEditingTemplateKey(null)}
      >
        <DialogContent>
          <form onSubmit={handleSaveTemplate} className="grid gap-3.5">
            <DialogHeader>
              <DialogTitle>
                Edit {editingTemplateKey ? EMAIL_TYPE_LABELS[editingTemplateKey] : ""} template
              </DialogTitle>
              <DialogDescription>
                Use {"{{candidate}}"} and {"{{job}}"} placeholders.
              </DialogDescription>
            </DialogHeader>
            <Field label="Subject">
              <Input value={tplSubject} onChange={(e) => setTplSubject(e.target.value)} required />
            </Field>
            <Field label="Message">
              <Textarea
                rows={4}
                value={tplBody}
                onChange={(e) => setTplBody(e.target.value)}
                required
              />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditingTemplateKey(null)}
              >
                Cancel
              </Button>
              <Button type="submit">Save template</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function HiringPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-6 text-sm text-[#625878]">Loading hiring...</div>}>
        <HiringContent />
      </Suspense>
    </AppShell>
  );
}
