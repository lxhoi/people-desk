"use client";

import {
  ArrowUpRight,
  ChevronDown,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useState } from "react";
import { AppShell, HeaderUtilities } from "@/components/app-shell";
import {
  AssessmentFormDialog,
  JobFormDialog,
  PreviewAssessmentDialog,
} from "@/components/hiring/candidate-modals";
import { WorkflowBuilderDialog } from "@/components/hiring/workflow-builder-dialog";
import { WorkflowStageOverview } from "@/components/hiring/workflow-stage-overview";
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
import { DropdownMenuItem, RowActionsMenu } from "@/components/ui/dropdown-menu";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import {
  Table,
  TableActionsHead,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAppMutation, useAppState } from "@/lib/queries";
import { formatCount } from "@/lib/utils";
import { isHiringAdmin } from "@/lib/permissions";
import { AccessDenied } from "@/components/access-denied";
import { InterviewerHiring } from "@/components/hiring/interviewer-view";
import { DEFAULT_PIPELINE_ID, EMAIL_TYPE_LABELS, JOB_STATUS_LABELS } from "@/lib/seed";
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

function HiringContent({ activeTab }: { activeTab: HiringTab }) {
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();

  const [jobSearch, setJobSearch] = useState("");
  const [jobFilters, setJobFilters] = useState<FilterClause[]>([]);
  const [activeSavedFilter, setActiveSavedFilter] = useState("new");
  const [forecastJob, setForecastJob] = useState<Job | null>(null);
  const [collapsedDepartments, setCollapsedDepartments] = useState<Set<string>>(new Set());

  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);

  const [workflowBuilder, setWorkflowBuilder] = useState<{ workflow?: Workflow } | null>(null);
  const [collapsedWorkflows, setCollapsedWorkflows] = useState<Set<string>>(new Set());
  const [viewingWorkflow, setViewingWorkflow] = useState<Workflow | null>(null);
  const [deletingWorkflow, setDeletingWorkflow] = useState<Workflow | null>(null);
  const [confirmDeleteJobs, setConfirmDeleteJobs] = useState<Job[] | null>(null);
  const [selectedJobIds, setSelectedJobIds] = useState<Set<string>>(new Set());

  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [previewAssessment, setPreviewAssessment] = useState<Assessment | null>(null);

  const [editingTemplateKey, setEditingTemplateKey] = useState<EmailTemplateKey | null>(null);
  const [tplSubject, setTplSubject] = useState("");
  const [tplBody, setTplBody] = useState("");

  if (state.role === "manager" && activeTab === "jobs") return <InterviewerHiring />;
  if (!isHiringAdmin(state.role)) {
    return <AccessDenied message={state.role === "manager" ? "Workflows, Assessments and Email Templates are managed by Admin / HR." : "Hiring is available to Managers and Admin / HR."} />;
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
    if (status === "open" && !canOpenJob(job)) { notify("Complete the job title, department, location, description and workflow before opening this job."); return; }
    await mutation.mutateAsync((draft) => {
      const target = draft.hiring.jobs.find((item) => item.id === job.id);
      if (target) {
        target.lifecycleStatus = status;
        if (status === "closed") target.status = "unpublished";
      }
    });
    notify(`${job.title} is now ${status === "open" ? "Open" : status === "closed" ? "Closed" : "Draft"}.`);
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
    setSelectedJobIds((previous) => new Set([...previous].filter((id) => !ids.has(id))));
  };

  const handleConfirmDeleteWorkflow = async () => {
    if (!deletingWorkflow || deletingWorkflow.id === DEFAULT_PIPELINE_ID) return;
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
    jobs: { title: "Job postings" },
    workflows: {
      title: "Workflows",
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
  const workflows = state.hiring.workflows;

  const filteredJobs = state.hiring.jobs.filter((job) => {
    const query = jobSearch.trim().toLowerCase();
    const matchesSearch =
      !query ||
      [job.title, job.team ?? "", job.department, job.location].some((value) => value.toLowerCase().includes(query));
    return (
      matchesSearch && (activeSavedFilter !== "my-jobs" || job.hiringTeam?.includes("Hà Linh") || job.followers?.includes("Hà Linh")) && matchesFilters({ ...job, lifecycleStatus: lifecycleStatus(job) }, jobFilters, JOB_FILTER_FIELDS)
    );
  });
  const selectedJobs = state.hiring.jobs.filter((job) => selectedJobIds.has(job.id));
  const jobsByDepartment = filteredJobs.reduce<Record<string, Job[]>>((groups, job) => {
    (groups[job.department] ??= []).push(job);
    return groups;
  }, {});
  const maxStageColumns = Math.max(
    1,
    ...state.hiring.jobs.map((job) => job.stages.length),
  );
  return (
    <div className="grid gap-ds-md">
      <header className="flex flex-wrap items-center justify-between gap-ds-base">
        <div>
          <h1 className="text-ds-h2 font-ds-strong text-ds-text">
            {headingByTab[activeTab].title}
          </h1>
          {headingByTab[activeTab].subtitle ? (
            <p className="mt-ds-xs text-ds-base text-ds-text-secondary">{headingByTab[activeTab].subtitle}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-ds-sm">
          {activeTab === "jobs" ? (
            <div className="flex flex-wrap items-center gap-ds-xs">
              <Button asChild variant="secondary">
                <Link href="/careers">
                  Public Career
                  <ArrowUpRight className="size-ds-base" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                onClick={() => {
                  setEditingJob(null);
                  setJobModalOpen(true);
                }}
              >
                <Plus className="size-ds-base" aria-hidden="true" />
                New job
              </Button>
            </div>
          ) : null}
          {activeTab === "workflows" ? (
            <Button type="button" onClick={() => setWorkflowBuilder({})}>
              <Plus className="size-ds-base" aria-hidden="true" />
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
              <Plus className="size-ds-base" aria-hidden="true" />
              New assessment
            </Button>
          ) : null}
          <HeaderUtilities />
        </div>
      </header>

      {activeTab === "jobs" ? (
        <div className="grid gap-ds-base">
          <SavedFilterBar scope="jobs" fields={JOB_FILTER_FIELDS} clauses={jobFilters} onClausesChange={setJobFilters} onUndoClear={setJobFilters} canSeeShared={state.role === "admin"} onViewChange={setActiveSavedFilter} compact />
      <section>
          <div className="flex flex-wrap items-center justify-between gap-ds-sm border-b border-ds-border py-ds-sm">
            <label className="relative block w-full max-w-ds-notification">
              <Search className="pointer-events-none absolute left-ds-sm top-1/2 h-ds-base w-ds-base -translate-y-1/2 text-ds-text-secondary" />
              <Input aria-label="Search jobs" placeholder="Search jobs..." value={jobSearch} onChange={(event) => setJobSearch(event.target.value)} className="h-ds-control-lg rounded-ds-xl border-ds-border pl-ds-xxl" />
            </label>
            <div className="flex flex-wrap items-center gap-ds-sm">
              <label className="inline-flex min-h-ds-control-lg items-center gap-ds-xs text-ds-base font-normal text-ds-text">
                <input
                  type="checkbox"
                  className="size-ds-base accent-ds-primary"
                  checked={filteredJobs.length > 0 && filteredJobs.every((job) => selectedJobIds.has(job.id))}
                  onChange={(event) => setSelectedJobIds(event.target.checked ? new Set(filteredJobs.map((job) => job.id)) : new Set())}
                />
                Select all
              </label>
              {selectedJobs.length ? (
                <>
                  <span className="text-ds-base tabular-nums text-ds-text-secondary">{formatCount(selectedJobs.length)} selected</span>
                  <Button type="button" size="sm" variant="secondary" onClick={() => setSelectedJobIds(new Set())}>Clear</Button>
                  <Button type="button" size="sm" variant="danger" onClick={() => setConfirmDeleteJobs(selectedJobs)}>Delete selected</Button>
                </>
              ) : null}
            </div>
          </div>
            <div className="grid gap-ds-md py-ds-base">
              {Object.entries(jobsByDepartment).map(([department, jobs]) => {
                const isExpanded = !collapsedDepartments.has(department);
                const groupId = `jobs-${encodeURIComponent(department)}`;
                return (
                <section key={department}>
                  <div className="flex items-center gap-ds-xs">
                  <Button
                    variant="secondary"
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={groupId}
                    onClick={() => setCollapsedDepartments((previous) => {
                      const next = new Set(previous);
                      if (!next.delete(department)) next.add(department);
                      return next;
                    })}
                  >
                    <ChevronDown aria-hidden="true" className={`size-ds-base text-ds-text-secondary transition-transform ${isExpanded ? "" : "-rotate-90"}`} />
                    {department}
                  </Button>
                  {/* DS Tag (filled, default) carries the job count, as in Figma. */}
                  <span className="inline-flex min-h-ds-control-sm items-center rounded-ds-sm bg-ds-tag-default-bg px-ds-xs text-ds-sm tabular-nums text-ds-text">{formatCount(jobs.length)}</span>
                  </div>
                  <div id={groupId} hidden={!isExpanded} className={isExpanded ? "mt-ds-sm grid gap-ds-sm" : undefined}>
                    {jobs.map((job) => {
                      const workflow = state.hiring.workflows.find((item) => item.id === job.workflow);
                      const applications = state.hiring.applications.filter((item) => item.job === job.id);
                      return (
                        <article key={job.id} className="overflow-hidden rounded-ds-xl border border-ds-border bg-ds-bg-container">
                          <div className="flex flex-wrap items-center justify-between gap-ds-base px-ds-base py-ds-base sm:px-ds-md">
                            <input
                              type="checkbox"
                              aria-label={`Select ${job.title}`}
                              className="size-ds-base shrink-0 self-start accent-ds-primary sm:mt-ds-xs"
                              checked={selectedJobIds.has(job.id)}
                              onChange={(event) => setSelectedJobIds((previous) => {
                                const next = new Set(previous);
                                if (event.target.checked) next.add(job.id); else next.delete(job.id);
                                return next;
                              })}
                            />
                            <div className="min-w-0 flex-1">
                              <Link href={`/hiring/jobs/${job.id}`} className="text-ds-lg font-ds-strong text-ds-text hover:text-ds-primary-text-active hover:underline">{job.title}</Link>
                              <p className="mt-ds-xxs text-ds-base text-ds-text-secondary">
                                {[job.department, job.location, job.employmentType ?? "Full time"].filter(Boolean).join(" · ")}
                              </p>
                              <div className="mt-ds-xs flex flex-wrap items-center gap-ds-xs text-ds-sm font-normal text-ds-text-secondary">
                                <label className={`inline-flex min-h-ds-xl items-center gap-ds-xs rounded-ds-full border px-ds-sm ${lifecycleStatus(job) === "open" ? "border-ds-success-border bg-ds-success-bg text-ds-success-text-active" : "border-transparent bg-ds-fill-tertiary text-ds-text-tertiary"}`}><span aria-hidden="true" className={`size-ds-xs shrink-0 rounded-ds-full ${lifecycleStatus(job) === "open" ? "bg-ds-success" : "bg-ds-text-tertiary"}`} /><Select aria-label={`${job.title} status`} value={lifecycleStatus(job)} onChange={(event) => changeLifecycleStatus(job, event.target.value as JobLifecycleStatus)} className="h-ds-control border-0 bg-transparent px-0 py-0 text-ds-sm font-ds-strong text-inherit focus-visible:ring-0"><option value="draft">Draft</option><option value="open" disabled={!canOpenJob(job)}>Open{!canOpenJob(job) ? " · missing details" : ""}</option><option value="closed">Closed</option></Select></label>
                                {job.status === "published" ? <span className="inline-flex min-h-ds-xl items-center gap-ds-xs rounded-ds-full border border-ds-border bg-ds-bg-container px-ds-sm text-ds-text"><Eye className="size-ds-base" aria-hidden="true" />Visible</span> : <span className="inline-flex min-h-ds-xl items-center gap-ds-xs rounded-ds-full border border-transparent bg-ds-fill-tertiary px-ds-sm text-ds-text-tertiary"><EyeOff className="size-ds-base" aria-hidden="true" />Not visible</span>}
                                <span className="px-ds-xxs">{job.hiringTeam?.join(", ") || workflow?.name || "Hiring team"}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-ds-sm">
                              <div className="text-right text-ds-sm text-ds-text-secondary"><p>Active candidates</p><p className="mt-ds-xxs text-ds-lg font-ds-strong tabular-nums text-ds-text">{formatCount(applications.filter((item) => item.outcome === "active").length)}</p><Link href={`/hiring/jobs/${job.id}?tab=candidates`} className="mt-ds-xxs block font-ds-strong text-ds-primary-text-active hover:underline focus-visible:rounded-ds-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary">View candidates</Link></div>
                              <RowActionsMenu label={`More actions for ${job.title}`}>
                                <DropdownMenuItem onSelect={() => { setEditingJob(job); setJobModalOpen(true); }}>Edit</DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => setForecastJob(job)}>View hiring forecast</DropdownMenuItem>
                                <DropdownMenuItem asChild><Link href={`/hiring/pipeline?job=${job.id}`}>Open candidate workflow</Link></DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => handleToggleJobStatus(job)}>{job.status === "published" ? "Unpublish" : "Publish"}</DropdownMenuItem>
                                <DropdownMenuItem destructive onSelect={() => setConfirmDeleteJobs([job])}>Delete</DropdownMenuItem>
                              </RowActionsMenu>
                            </div>
                          </div>
                          <div className="flex overflow-x-auto border-t border-ds-border px-ds-base py-ds-sm sm:px-ds-md">
                            <div className="w-ds-steps-desc shrink-0 border-r border-ds-border py-ds-xs pr-ds-sm text-ds-text-secondary">
                              <span className="block truncate text-ds-sm">Applicants</span>
                              <span className="text-ds-base font-ds-strong tabular-nums text-ds-text">{formatCount(applications.length)}</span>
                            </div>
                            <div className="grid min-w-0 justify-start" style={{ gridTemplateColumns: `repeat(${maxStageColumns}, minmax(120px, 168px))` }}>
                              {job.stages.map((stage, index) => {
                                const count = applications.filter((app) => app.outcome === "active" && app.stage === index).length;
                                return (
                                  <Link
                                    key={stage.id}
                                    href={{ pathname: "/hiring/pipeline", query: { job: job.id, stage: index } }}
                                    className="min-w-0 border-l border-ds-border px-ds-sm py-ds-xs text-ds-text-secondary outline-none first:border-l-0 hover:bg-ds-bg-layout hover:text-ds-primary-text-active focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ds-primary"
                                  >
                                    <span className="block truncate text-ds-sm">{stage.name}</span>
                                    <span className={`text-ds-base font-ds-strong tabular-nums ${count ? "text-ds-text" : "text-ds-text-secondary"}`}>{formatCount(count)}<span className="sr-only"> active</span></span>
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
                );
              })}
              {!filteredJobs.length ? <div className="rounded-ds-xl border border-dashed border-ds-border bg-ds-bg-container p-ds-xxl text-center"><p className="text-ds-base text-ds-text-secondary">No jobs match these filters.</p><Button type="button" variant="secondary" size="sm" className="mt-ds-sm" onClick={() => { setJobFilters([]); setJobSearch(""); }}>Clear filters</Button></div> : null}
            </div>
          </section>
        </div>
      ) : null}

      {activeTab === "workflows" ? (
        <div className="grid min-w-0 gap-ds-base">
          {workflows.map((workflow) => {
            const assignedJobs = state.hiring.jobs.filter((job) => job.workflow === workflow.id).length;
            const expanded = !collapsedWorkflows.has(workflow.id);
            const stagesId = `workflow-stages-${workflow.id}`;
            return (
              <Card key={workflow.id} className="min-w-0">
                <CardHeader className="flex-wrap">
                  <div>
                    <CardTitle>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={stagesId}
                        className="flex cursor-pointer items-center gap-ds-xs rounded-ds-sm text-left hover:text-ds-primary-text-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-primary"
                        onClick={() => setCollapsedWorkflows((current) => {
                          const next = new Set(current);
                          if (next.has(workflow.id)) next.delete(workflow.id);
                          else next.add(workflow.id);
                          return next;
                        })}
                      >
                        <ChevronDown className={`size-ds-base shrink-0 text-ds-text-secondary transition-transform motion-reduce:transition-none ${expanded ? "" : "-rotate-90"}`} aria-hidden="true" />
                        {workflow.name}
                      </button>
                    </CardTitle>
                    <p className="mt-ds-xxs text-ds-base text-ds-text-secondary">
                      {assignedJobs} {assignedJobs === 1 ? "assigned job" : "assigned jobs"} · {workflow.department ?? "All departments"} · {workflow.location ?? "All locations"}
                    </p>
                  </div>
                  <div className="flex items-center gap-ds-xs">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Edit ${workflow.name}`}
                      onClick={() => setWorkflowBuilder({ workflow })}
                    >
                      <Pencil className="size-ds-base" aria-hidden="true" />
                      Edit
                    </Button>
                    {workflow.id !== DEFAULT_PIPELINE_ID ? (
                      <RowActionsMenu label={`More actions for ${workflow.name}`}>
                        <DropdownMenuItem onSelect={() => setViewingWorkflow(workflow)}>View</DropdownMenuItem>
                        <DropdownMenuItem destructive onSelect={() => setDeletingWorkflow(workflow)}>Delete</DropdownMenuItem>
                      </RowActionsMenu>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent id={stagesId} hidden={!expanded}>
                  <WorkflowStageOverview name={workflow.name} stages={workflow.stages} />
                </CardContent>
              </Card>
            );
          })}
        </div>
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
                <TableActionsHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.hiring.tests.map((test) => (
                <TableRow key={test.id}>
                  <TableCell>
                    <p className="font-ds-strong">{test.title}</p>
                    <p className="text-ds-sm text-ds-text-secondary">{test.questions.length} questions</p>
                  </TableCell>
                  <TableCell>{test.minutes} min</TableCell>
                  <TableCell>
                    <Badge variant={test.status === "published" ? "success" : "muted"}>
                      {JOB_STATUS_LABELS[test.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <RowActionsMenu label={`More actions for ${test.title}`}>
                      <DropdownMenuItem onSelect={() => setPreviewAssessment(test)}>Preview</DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => {
                          setEditingAssessment(test);
                          setAssessmentModalOpen(true);
                        }}
                      >
                        Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => handleToggleTest(test)}>
                        {test.status === "published" ? "Unpublish" : "Publish"}
                      </DropdownMenuItem>
                    </RowActionsMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      {activeTab === "templates" ? (
        <div className="grid gap-ds-base md:grid-cols-2">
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
                <CardContent className="grid gap-ds-xs text-ds-base">
                  <p className="font-ds-strong text-ds-text">{tpl.subject}</p>
                  <p className="text-ds-text-secondary">{tpl.body}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}

      <JobFormDialog job={editingJob} open={jobModalOpen} onOpenChange={setJobModalOpen} />
      <Dialog open={Boolean(forecastJob)} onOpenChange={(open) => !open && setForecastJob(null)}>
        <DialogContent className="max-w-ds-modal-dialog">
          <DialogHeader><DialogTitle>Projected hires</DialogTitle><DialogDescription>{forecastJob?.title} · Opening and hiring activity</DialogDescription></DialogHeader>
          {forecastJob ? (
            <form
              key={forecastJob.id}
              className="grid gap-ds-base"
              onSubmit={async (event) => {
                event.preventDefault();
                const openings = Number(new FormData(event.currentTarget).get("openings"));
                if (!Number.isSafeInteger(openings) || openings < 0) return;
                if (openings !== (forecastJob.openings ?? 0)) {
                  await mutation.mutateAsync((draft) => {
                    const target = draft.hiring.jobs.find((job) => job.id === forecastJob.id);
                    if (target) target.openings = openings;
                  });
                  notify("Planned openings updated.");
                }
                setForecastJob(null);
              }}
            >
              <div className="grid gap-ds-sm rounded-ds-xl bg-ds-fill-alter p-ds-base text-ds-base text-ds-text-secondary">
                <label className="flex items-center justify-between gap-ds-sm">
                  Planned openings
                  <Input name="openings" type="number" min={0} step={1} required defaultValue={forecastJob.openings ?? 0} className="w-ds-input-number" />
                </label>
                <p className="flex justify-between"><span>Active candidates</span><strong>{state.hiring.applications.filter((item) => item.job === forecastJob.id && item.outcome === "active").length}</strong></p>
                <p className="border-t border-ds-border pt-ds-sm text-ds-sm text-ds-text-secondary">Projected hires are not available yet. This view summarizes opening capacity and current workflow activity.</p>
              </div>
              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => setForecastJob(null)}>Close</Button>
                <Button type="submit" disabled={mutation.isPending}>Save openings</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
      {workflowBuilder ? (
        <WorkflowBuilderDialog workflow={workflowBuilder.workflow} onClose={() => setWorkflowBuilder(null)} />
      ) : null}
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
          <ol className="grid gap-ds-xs text-ds-base">
            {viewingWorkflow?.stages.map((s, idx) => (
              <li key={s.id} className="rounded-ds-xl border border-ds-border-secondary p-ds-sm">
                <div className="flex items-center justify-between gap-ds-xs">
                  <span className="font-ds-strong text-ds-text">
                    {idx + 1}. {s.name}
                  </span>
                  <Badge variant="muted">{s.kind}</Badge>
                </div>
                <p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">{s.criteria}</p>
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
          <form onSubmit={handleSaveTemplate} className="grid gap-ds-base">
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

function HiringWorkspace() {
  const tab = useSearchParams().get("tab");
  const activeTab = tab === "workflows" || tab === "assessments" || tab === "templates" ? tab : "jobs";

  return (
    <AppShell>
      <HiringContent activeTab={activeTab} />
    </AppShell>
  );
}

export default function HiringPage() {
  return (
    <Suspense fallback={<AppShell><div className="p-ds-lg text-ds-base text-ds-text-secondary">Loading hiring...</div></AppShell>}>
      <HiringWorkspace />
    </Suspense>
  );
}
