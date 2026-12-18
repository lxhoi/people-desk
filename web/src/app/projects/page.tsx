"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Check, CircleCheck, CornerDownRight, Download, Filter, FolderOpen, ListPlus, Lock, Pencil, Plus, RotateCcw, Search, Trash2, UserMinus, UserPlus } from "lucide-react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { AppShell, HeaderUtilities, PAGE_HEADER_CLASS } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { PageLoadingSkeleton } from "@/components/ui/page-skeleton";
import {
  Table,
  TableActionsHead,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { canSeeMoney } from "@/lib/permissions";
import { useAppMutation, useAppState, useIsHydrated } from "@/lib/queries";
import { projectSchema, taskSchema } from "@/lib/schemas";
import { PEOPLE, personAvatar } from "@/lib/seed";
import { Avatar } from "@/components/ui/avatar";
import type { Project, Task } from "@/lib/types";
import { formatDecimalHours, uid } from "@/lib/utils";

const CURRENT_USER = "linh";

type ProjectSettings = Pick<Project, "name" | "department" | "lead" | "description" | "health" | "phase"> & {
  billable: boolean;
  alertThreshold: number;
};

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

const PROJECT_TABS = ["TASKS", "ACCESS", "STATUS", "FORECAST", "NOTE", "SETTINGS"] as const;
type ProjectTab = (typeof PROJECT_TABS)[number];

function MultiSelectFilter({ label, options, value, onChange, className = "" }: {
  label: string;
  options: string[];
  value: string[];
  onChange: (value: string[]) => void;
  className?: string;
}) {
  const summary = value.length === 0 ? `All ${label.toLowerCase()}` : value.length === 1 ? value[0] : `${value.length} selected`;
  return (
    <details className={`group relative ${className}`}>
      <summary aria-label={`Filter by ${label.toLowerCase()}`} className="flex h-9 cursor-pointer list-none items-center justify-between gap-ds-xs rounded-ds-lg border border-ds-border bg-white px-ds-sm text-ds-sm text-ds-text hover:bg-ds-fill-alter">
        <span className="truncate">{summary}</span><span aria-hidden="true">⌄</span>
      </summary>
      <div className="absolute left-0 top-10 z-30 grid max-h-64 min-w-full gap-ds-xxs overflow-y-auto rounded-ds-lg border border-ds-border bg-white p-ds-xs shadow-ds-secondary">
        <div className="flex justify-between gap-ds-base border-b border-ds-border-secondary pb-ds-xxs text-ds-xs">
          <button type="button" className="text-ds-primary-text-active" onClick={() => onChange(options)}>Select all</button>
          <button type="button" className="text-ds-text-secondary" onClick={() => onChange([])}>Clear</button>
        </div>
        {options.map((option) => (
          <label key={option} className="flex cursor-pointer items-center gap-ds-xs rounded-ds-sm px-ds-xs py-ds-xxs text-ds-sm hover:bg-ds-primary-bg">
            <input type="checkbox" checked={value.includes(option)} onChange={() => onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option])} className="h-3.5 w-3.5 accent-ds-primary" />
            <span className="whitespace-nowrap">{option}</span>
          </label>
        ))}
      </div>
    </details>
  );
}

function taskFormValues(project: string, today: string, task?: Task, parent?: string): z.infer<typeof taskSchema> {
  return {
    project: task?.project ?? project,
    name: task?.name ?? "",
    description: task?.description ?? "",
    type: task?.type ?? "task",
    parent: task?.parent ?? parent ?? "",
    priority: task?.priority ?? "Medium",
    owner: task?.owner ?? CURRENT_USER,
    due: task?.due ?? today,
    estimate: task?.estimate ?? 4,
    label: task?.label ?? "Delivery",
  };
}

function ProjectsContent() {
  const searchParams = useSearchParams();
  const linkedProjectId = searchParams.get("project");
  const linkedTaskId = searchParams.get("task");
  const createLinkedTask = searchParams.get("newTask") === "1";
  const focusLinkedTask = useCallback((node: HTMLParagraphElement | null) => {
    if (!node) return;
    requestAnimationFrame(() => {
      if (!node.isConnected) return;
      node.scrollIntoView({ block: "nearest" });
      node.focus({ preventScroll: true });
    });
  }, []);
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();
  const isHydrated = useIsHydrated();
  const [taskPermissionError, setTaskPermissionError] = useState<string | null>(null);

  const projectDirectory = useMemo(
    () =>
      state.projects.filter(
        (p) => state.role !== "employee" || p.members.includes("linh")
      ),
    [state.projects, state.role]
  );
  const activeProjects = useMemo(
    () => projectDirectory.filter((project) => !project.deleted),
    [projectDirectory]
  );

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const selectedProject =
    activeProjects.find((p) => p.id === (selectedProjectId ?? linkedProjectId)) ?? null;
  const [projectDetailTab, setProjectDetailTab] = useState<ProjectTab>("TASKS");
  const [taskStatusFilter, setTaskStatusFilter] = useState<"all" | "open" | "done">("all");
  const [taskSearch, setTaskSearch] = useState("");
  const [noteChange, setNoteChange] = useState<string | null>(null);
  const [settingsChanges, setSettingsChanges] = useState<Partial<ProjectSettings>>({});
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const noteDraft = noteChange ?? selectedProject?.note ?? "";
  const settingsDraft: ProjectSettings = {
    name: selectedProject?.name ?? "",
    department: selectedProject?.department ?? "Engineering",
    lead: selectedProject?.lead ?? "Hà Linh",
    description: selectedProject?.description ?? "",
    health: selectedProject?.health ?? "On track",
    phase: selectedProject?.phase ?? "Build",
    billable: selectedProject?.billable ?? true,
    alertThreshold: selectedProject?.alertThreshold ?? 80,
    ...settingsChanges,
  };

  const resetProjectDetail = () => {
    setProjectDetailTab("TASKS");
    setSelectedTaskIds(new Set());
    setTaskPermissionError(null);
    setTaskStatusFilter("all");
    setTaskSearch("");
    setNoteChange(null);
    setSettingsChanges({});
  };

  const openProjectDetail = (project: Project) => {
    resetProjectDetail();
    setSelectedProjectId(project.id);
  };

  const closeProjectDetail = () => {
    resetProjectDetail();
    setSelectedProjectId(null);
    if (linkedProjectId) {
      const url = new URL(window.location.href);
      url.searchParams.delete("project");
      url.searchParams.delete("task");
      url.searchParams.delete("newTask");
      window.history.replaceState(null, "", url);
    }
  };

  const today = useMemo(() => todayKey(), []);

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<Project | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [confirmDeleteTask, setConfirmDeleteTask] = useState<Task | null>(null);
  const [departmentFilter, setDepartmentFilter] = useState<string[]>([]);
  const [healthFilter, setHealthFilter] = useState<string[]>([]);
  const [billingFilter, setBillingFilter] = useState<string[]>([]);
  const [clientFilter, setClientFilter] = useState<string[]>([]);
  const [managerFilter, setManagerFilter] = useState<string[]>([]);
  const [projectFiltersOpen, setProjectFiltersOpen] = useState(false);
  const [appliedFilters, setAppliedFilters] = useState({
    department: [] as string[],
    health: [] as string[],
    billing: [] as string[],
    client: [] as string[],
    manager: [] as string[],
  });
  const [sort, setSort] = useState<{ key: "name" | "tracked" | "amount" | "progress"; direction: "asc" | "desc" }>({
    key: "name",
    direction: "asc",
  });
  const [selectedProjectRows, setSelectedProjectRows] = useState<Set<string>>(new Set());

  const projectForm = useForm<z.infer<typeof projectSchema>>({
    resolver: zodResolver(projectSchema),
  });

  const taskForm = useForm({
    resolver: zodResolver(taskSchema),
  });

  const linkedTaskProject = createLinkedTask && selectedProject?.id === linkedProjectId
    ? selectedProject.id
    : null;
  const resetTaskForm = taskForm.reset;
  useEffect(() => {
    if (linkedTaskProject) resetTaskForm(taskFormValues(linkedTaskProject, today));
  }, [linkedTaskProject, resetTaskForm, today]);

  const closeTaskModal = () => {
    setTaskModalOpen(false);
    if (createLinkedTask) {
      const url = new URL(window.location.href);
      url.searchParams.delete("newTask");
      window.history.replaceState(null, "", url);
    }
  };

  const canManageProjects = state.role === "admin" || state.role === "manager";
  const showMoney = canSeeMoney(state.role);
  const canEditTask = (task: Task) => canManageProjects || task.owner === CURRENT_USER;

  const openProjectModal = (project?: Project) => {
    setEditingProject(project ?? null);
    projectForm.reset({
      name: project?.name ?? "",
      department: project?.department ?? "Engineering",
      lead: project?.lead ?? "Hà Linh",
      description: project?.description ?? "",
      health: project?.health ?? "On track",
      phase: project?.phase ?? "Build",
    });
    setProjectModalOpen(true);
  };

  const openTaskModal = (task?: Task, defaultParentId?: string) => {
    if (!selectedProject) return;
    setEditingTask(task ?? null);
    taskForm.reset(taskFormValues(selectedProject.id, today, task, defaultParentId));
    setTaskModalOpen(true);
  };

  const handleSaveProject = async (values: z.infer<typeof projectSchema>) => {
    let createdId = "";
    await mutation.mutateAsync((draft) => {
      if (editingProject) {
        const idx = draft.projects.findIndex((p) => p.id === editingProject.id);
        if (idx >= 0) draft.projects[idx] = { ...draft.projects[idx], ...values };
      } else {
        createdId = `proj-${uid().slice(0, 8)}`;
        draft.projects.unshift({
          id: createdId,
          ...values,
          members: ["linh", "an", "ha"],
        });
      }
    });
    if (createdId) setSelectedProjectId(createdId);
    notify(editingProject ? "Project details saved." : "Project created.");
    setProjectModalOpen(false);
  };

  const handleDeleteProject = async () => {
    if (!confirmDeleteProject) return;
    await mutation.mutateAsync((draft) => {
      const target = draft.projects.find((p) => p.id === confirmDeleteProject.id);
      if (target) target.deleted = true;
      for (const t of draft.tasks) {
        if (t.project === confirmDeleteProject.id) t.deleted = true;
      }
    });
    setSelectedTaskIds(new Set());
    setSelectedProjectRows((prev) => {
      const next = new Set(prev);
      next.delete(confirmDeleteProject.id);
      return next;
    });
    notify(`Project “${confirmDeleteProject.name}” deleted.`);
    setConfirmDeleteProject(null);
  };

  const handleSaveTask = async (values: z.infer<typeof taskSchema>) => {
    if (editingTask && !canEditTask(editingTask)) {
      notify("You can only edit tasks you created.");
      return;
    }
    await mutation.mutateAsync((draft) => {
      if (editingTask) {
        const idx = draft.tasks.findIndex((t) => t.id === editingTask.id);
        if (idx >= 0) draft.tasks[idx] = { ...draft.tasks[idx], ...values };
      } else {
        draft.tasks.unshift({
          id: `task-${uid().slice(0, 8)}`,
          status: "open",
          ...values,
        });
      }
    });
    notify(editingTask ? "Task updated." : "Task created.");
    closeTaskModal();
  };

  const toggleTaskDone = async (taskId: string) => {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task || !canEditTask(task)) {
      notify("You can only update tasks you created.");
      return;
    }
    await mutation.mutateAsync((draft) => {
      const t = draft.tasks.find((x) => x.id === taskId);
      if (t) t.status = t.status === "done" ? "open" : "done";
    });
    notify("Task status updated.");
  };

  const handleBulkDeleteTasks = async () => {
    if (!selectedTaskIds.size) return;
    const deletableIds = new Set(
      state.tasks
        .filter((t) => selectedTaskIds.has(t.id) && t.owner === CURRENT_USER)
        .map((t) => t.id)
    );
    if (!deletableIds.size) {
      const msg = "Cannot delete tasks or sub-tasks created by others.";
      setTaskPermissionError(msg);
      notify(msg);
      return;
    }
    setTaskPermissionError(null);
    await mutation.mutateAsync((draft) => {
      for (const t of draft.tasks) {
        if (deletableIds.has(t.id)) t.deleted = true;
      }
    });
    notify(`${deletableIds.size} task(s) deleted.`);
    setSelectedTaskIds(new Set());
  };

  const handleDeleteTask = async () => {
    if (!confirmDeleteTask) return;
    if (confirmDeleteTask.owner !== CURRENT_USER) {
      const msg = "Cannot delete tasks or sub-tasks created by others.";
      setTaskPermissionError(msg);
      notify(msg);
      setConfirmDeleteTask(null);
      return;
    }
    await mutation.mutateAsync((draft) => {
      const target = draft.tasks.find((task) => task.id === confirmDeleteTask.id);
      if (target) target.deleted = true;
      for (const task of draft.tasks) {
        if (task.parent === confirmDeleteTask.id) task.deleted = true;
      }
    });
    setSelectedTaskIds((previous) => {
      const next = new Set(previous);
      next.delete(confirmDeleteTask.id);
      return next;
    });
    notify(`Task “${confirmDeleteTask.name}” deleted.`);
    setConfirmDeleteTask(null);
  };

  const deleteProjectTaskCount = confirmDeleteProject
    ? state.tasks.filter((t) => !t.deleted && t.project === confirmDeleteProject.id).length
    : 0;

  const projectTasks = useMemo(() => {
    if (!selectedProject) return [];
    const tasks = state.tasks.filter(
      (t) => !t.deleted && t.project === selectedProject.id
    );
    const parentIds = new Set(tasks.map((t) => t.id));
    const roots = tasks.filter((t) => !t.parent || !parentIds.has(t.parent));
    const childrenByParent = new Map<string, Task[]>();
    for (const t of tasks) {
      if (t.parent && parentIds.has(t.parent)) {
        const list = childrenByParent.get(t.parent) ?? [];
        list.push(t);
        childrenByParent.set(t.parent, list);
      }
    }
    const ordered: Array<{ task: Task; isSubtask: boolean }> = [];
    for (const root of roots) {
      ordered.push({ task: root, isSubtask: false });
      for (const child of childrenByParent.get(root.id) ?? []) {
        ordered.push({ task: child, isSubtask: true });
      }
    }
    return ordered;
  }, [selectedProject, state.tasks]);

  const projectMetrics = useMemo(() => {
    return new Map(
      projectDirectory.map((project) => {
        const tracked = state.entries
          .filter((entry) => entry.project === project.id)
          .reduce((total, entry) => total + entry.seconds, 0);
        const estimates = state.tasks
          .filter((task) => !task.deleted && task.project === project.id)
          .reduce((total, task) => total + task.estimate, 0);
        const invoices = state.invoices.filter((invoice) => invoice.project === project.id);
        const amount = invoices.reduce((total, invoice) => total + invoice.amount, 0);
        const currency = invoices[0]?.currency ?? "USD";
        const progress = estimates > 0 ? Math.round((tracked / (estimates * 3600)) * 100) : null;
        return [project.id, { tracked, estimates, invoices, amount, currency, progress }] as const;
      })
    );
  }, [projectDirectory, state.entries, state.invoices, state.tasks]);

  const clientOptions = [...new Set(
    activeProjects.flatMap((project) =>
      (projectMetrics.get(project.id)?.invoices ?? []).map((invoice) => invoice.recipient)
    )
  )].sort();
  const managerOptions = [...new Set(activeProjects.map((project) => project.lead))].sort();

  const filteredProjects = useMemo(() => {
    const filtered = projectDirectory.filter((project) => {
      const metrics = projectMetrics.get(project.id);
      if (!metrics) return false;
      if (project.deleted) return false;
      if (appliedFilters.department.length && !appliedFilters.department.includes(project.department)) return false;
      if (appliedFilters.health.length && !appliedFilters.health.includes(project.health)) return false;
      if (appliedFilters.billing.length && !appliedFilters.billing.some((filter) => filter === "Invoiced" ? metrics.invoices.length > 0 : metrics.invoices.length === 0)) return false;
      if (appliedFilters.client.length && !appliedFilters.client.some((client) => client === "No billed client" ? !metrics.invoices.some((invoice) => invoice.recipient.trim()) : metrics.invoices.some((invoice) => invoice.recipient === client))) return false;
      if (appliedFilters.manager.length && !appliedFilters.manager.includes(project.lead)) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      const first = projectMetrics.get(a.id)!;
      const second = projectMetrics.get(b.id)!;
      const value = sort.key === "name" ? a.name.localeCompare(b.name)
        : sort.key === "tracked" ? first.tracked - second.tracked
        : sort.key === "amount" ? first.amount - second.amount
        : (first.progress ?? -1) - (second.progress ?? -1);
      return sort.direction === "asc" ? value : -value;
    });
  }, [appliedFilters, projectDirectory, projectMetrics, sort]);

  const applyProjectFilters = () => {
    setAppliedFilters({
      department: departmentFilter,
      health: healthFilter,
      billing: billingFilter,
      client: clientFilter,
      manager: managerFilter,
    });
    setSelectedProjectRows(new Set());
  };

  const toggleSort = (key: "name" | "tracked" | "amount" | "progress") => {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  };

  const exportProjects = (projects: typeof filteredProjects) => {
    const lines = [
      ["Project", "Department", "Lead", "Tracked hours", ...(showMoney ? ["Invoice amount"] : []), "Health", "Members"],
      ...projects.map((project) => {
        const metrics = projectMetrics.get(project.id)!;
        return [project.name, project.department, project.lead, (metrics.tracked / 3600).toFixed(2), ...(showMoney ? [`${metrics.currency} ${metrics.amount.toFixed(2)}`] : []), project.health, project.members.length];
      }),
    ];
    const csv = lines.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "projects.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const appliedFilterLabels = Object.entries(appliedFilters).flatMap(([field, values]) =>
    values.map((value) => ({ key: `${field}:${value}`, value })),
  );

  if (!isHydrated) return <PageLoadingSkeleton label="Loading projects..." />;

  return (
    <>
      <div className="grid gap-ds-lg">
        <header className={PAGE_HEADER_CLASS}>
          <div>
            <h1 className="text-ds-h3 font-ds-strong text-ds-text">
              Projects
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-ds-sm">
            {canManageProjects ? (
              <Button onClick={() => openProjectModal()}>
                <Plus className="size-ds-base" aria-hidden="true" />
                New project
              </Button>
            ) : null}
            <HeaderUtilities />
          </div>
        </header>

        <Card className="overflow-visible">
          <div className="flex flex-wrap items-center justify-between gap-ds-sm border-b border-line px-ds-base py-ds-sm">
            <p className="text-ds-base text-muted">
              {filteredProjects.length} project{filteredProjects.length === 1 ? "" : "s"}
            </p>
            <div className="flex items-center gap-ds-xs">
              {selectedProjectRows.size > 0 ? <span className="text-ds-sm text-muted">{selectedProjectRows.size} selected</span> : null}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                aria-expanded={projectFiltersOpen}
                aria-controls="project-filters"
                onClick={() => setProjectFiltersOpen((open) => !open)}
              >
                <Filter className="size-3.5" aria-hidden="true" />
                Filters{appliedFilterLabels.length ? ` (${appliedFilterLabels.length})` : ""}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => exportProjects(selectedProjectRows.size ? filteredProjects.filter((project) => selectedProjectRows.has(project.id)) : filteredProjects)}><Download className="h-3.5 w-3.5" /> {selectedProjectRows.size ? "Export selected" : "Export"}</Button>
            </div>
          </div>
          <div id="project-filters" hidden={!projectFiltersOpen}>
            <div className="flex flex-wrap items-center gap-ds-xs border-b border-line bg-background p-ds-sm">
              <MultiSelectFilter label="departments" options={[...new Set(activeProjects.map((project) => project.department))].sort()} value={departmentFilter} onChange={setDepartmentFilter} className="w-44" />
              <MultiSelectFilter label="health" options={["On track", "At risk", "Needs review"]} value={healthFilter} onChange={setHealthFilter} className="w-36" />
              {showMoney ? <MultiSelectFilter label="billing" options={["Invoiced", "Not invoiced"]} value={billingFilter} onChange={setBillingFilter} className="w-36" /> : null}
              <MultiSelectFilter label="clients" options={[...clientOptions, ...(activeProjects.some((project) => !(projectMetrics.get(project.id)?.invoices.length)) ? ["No billed client"] : [])]} value={clientFilter} onChange={setClientFilter} className="w-40" />
              <MultiSelectFilter label="managers" options={managerOptions} value={managerFilter} onChange={setManagerFilter} className="w-40" />
              <Button size="sm" onClick={() => {
                applyProjectFilters();
                setProjectFiltersOpen(false);
              }}>Apply filters</Button>
            </div>
          </div>
          {appliedFilterLabels.length > 0 && (
            <div className="flex flex-wrap items-center gap-ds-xs border-b border-line px-ds-base py-ds-xs" aria-label="Applied filters">
              {appliedFilterLabels.map(({ key, value }) => <Badge key={key} variant="muted">{value}</Badge>)}
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-ds-control-lg">
                  <input type="checkbox" aria-label="Select all projects" checked={filteredProjects.length > 0 && filteredProjects.every((project) => selectedProjectRows.has(project.id))} onChange={(event) => setSelectedProjectRows(event.target.checked ? new Set(filteredProjects.map((project) => project.id)) : new Set())} className="h-ds-base w-ds-base accent-ds-primary" />
                </TableHead>
                <TableHead><button className="inline-flex items-center gap-ds-xxs" onClick={() => toggleSort("name")}>Project <span aria-hidden="true">↕</span></button></TableHead>
                <TableHead>Department / lead</TableHead>
                <TableHead className="text-right"><button className="inline-flex items-center gap-ds-xxs" onClick={() => toggleSort("tracked")}>Tracked <span aria-hidden="true">↕</span></button></TableHead>
                <TableHead hidden={!showMoney} className="text-right"><button className="inline-flex items-center gap-ds-xxs" onClick={() => toggleSort("amount")}>Invoiced <span aria-hidden="true">↕</span></button></TableHead>
                <TableHead><button className="inline-flex items-center gap-ds-xxs" onClick={() => toggleSort("progress")}>Hours vs. estimate <span aria-hidden="true">↕</span></button></TableHead>
                <TableHead>Team</TableHead>
                <TableActionsHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProjects.map((project) => {
                const metrics = projectMetrics.get(project.id)!;
                const isSelected = selectedProject?.id === project.id;
                const progressWidth = Math.min(metrics.progress ?? 0, 100);
                return (
                  <TableRow key={project.id} className={isSelected ? "bg-ds-primary-bg" : ""}>
                    <TableCell>
                      <input type="checkbox" aria-label={`Select ${project.name}`} checked={selectedProjectRows.has(project.id)} onChange={() => setSelectedProjectRows((previous) => { const next = new Set(previous); if (next.has(project.id)) next.delete(project.id); else next.add(project.id); return next; })} className="h-ds-base w-ds-base accent-ds-primary" />
                    </TableCell>
                    <TableCell>
                      <button className="text-left" onClick={() => openProjectDetail(project)}>
                        <span className="font-semibold text-foreground hover:text-accent-hover hover:underline">{project.name}</span>
                        <span className="mt-ds-xxs block max-w-64 truncate text-ds-sm text-ds-text-secondary">{project.description}</span>
                      </button>
                    </TableCell>
                    <TableCell><span className="block">{project.department}</span><span className="text-ds-sm text-ds-text-secondary">Lead: {project.lead}</span></TableCell>
                    <TableCell className="text-right tabular-nums whitespace-nowrap">{formatDecimalHours(metrics.tracked)}</TableCell>
                    <TableCell hidden={!showMoney} className="text-right tabular-nums whitespace-nowrap"><span className={metrics.invoices.some((invoice) => invoice.status === "Overdue") ? "font-semibold text-ds-error-text" : ""}>{metrics.amount ? new Intl.NumberFormat("en-US", { style: "currency", currency: metrics.currency, maximumFractionDigits: 0 }).format(metrics.amount) : "—"}</span>{metrics.invoices.length ? <span className="block text-ds-sm text-ds-text-secondary">{metrics.invoices.length} invoice{metrics.invoices.length === 1 ? "" : "s"}</span> : null}</TableCell>
                    <TableCell className="min-w-36">
                      {metrics.progress === null ? <span className="text-ds-text-tertiary">No estimates</span> : <><span>{metrics.progress}%</span><div className="mt-ds-xxs h-1.5 overflow-hidden rounded-ds-full bg-surface-muted"><div className={`h-full rounded-ds-full ${metrics.progress > 100 ? "bg-ds-error" : "bg-muted/45"}`} style={{ width: `${progressWidth}%` }} /></div><span className="text-ds-sm text-ds-text-tertiary">{formatDecimalHours(metrics.tracked)} / {metrics.estimates}h estimated</span></>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{project.members.length} members</TableCell>
                    <TableCell className="text-right">
                      <RowActionsMenu label={`More actions for ${project.name}`}>
                        <DropdownMenuItem icon={FolderOpen} onSelect={() => openProjectDetail(project)}>Open tasks</DropdownMenuItem>
                        {canManageProjects ? (
                          <>
                            <DropdownMenuItem icon={Pencil} onSelect={() => openProjectModal(project)}>Edit project</DropdownMenuItem>
                            <DropdownMenuItem icon={Trash2} destructive onSelect={() => setConfirmDeleteProject(project)}>Delete project</DropdownMenuItem>
                          </>
                        ) : null}
                      </RowActionsMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
              {filteredProjects.length === 0 ? <TableRow><TableCell colSpan={8} className="py-ds-xxl text-center text-ds-base text-ds-text-secondary">No projects match these filters.</TableCell></TableRow> : null}
            </TableBody>
          </Table>
        </Card>
      </div>

      {/* Big Floating Modal: Project Detail (6 Clockify-style Tabs) */}
      <Dialog
        open={Boolean(selectedProject) && !linkedTaskProject}
        onOpenChange={(open) => { if (!open) closeProjectDetail(); }}
      >
        <DialogContent
          aria-describedby={undefined}
          className="flex h-[min(720px,calc(100dvh-48px))] max-h-none w-[min(1080px,calc(100vw-32px))] flex-col overflow-hidden p-ds-lg"
        >
          {selectedProject ? (() => {
            const selectedMetrics = projectMetrics.get(selectedProject.id);
            const trackedSeconds = selectedMetrics?.tracked ?? 0;
            const totalEstimates = selectedMetrics?.estimates ?? 0;
            const progressPct = selectedMetrics?.progress ?? 0;
            const invoicedAmount = selectedMetrics?.amount ?? 0;
            const invoiceCurrency = selectedMetrics?.currency ?? "USD";
            const visibleTasks = projectTasks.filter(({ task }) => {
              if (taskStatusFilter !== "all" && task.status !== taskStatusFilter) return false;
              const q = taskSearch.trim().toLowerCase();
              if (q && !task.name.toLowerCase().includes(q) && !task.label.toLowerCase().includes(q)) return false;
              return true;
            });
            const taskTrackedMap = new Map<string, number>();
            for (const entry of state.entries) {
              if (entry.project === selectedProject.id) {
                taskTrackedMap.set(entry.task, (taskTrackedMap.get(entry.task) ?? 0) + entry.seconds);
              }
            }
            const remainingHours = Math.max(0, totalEstimates - trackedSeconds / 3600);
            const alertThreshold = selectedProject.alertThreshold ?? 80;
            const visibility = selectedProject.visibility ?? "public";

            return (
              <>
                <DialogHeader className="shrink-0 gap-ds-xs">
                  <DialogTitle>{selectedProject.name}</DialogTitle>
                  <div className="flex flex-wrap items-center gap-ds-xs">
                    <Badge variant="default">{selectedProject.department}</Badge>
                    <Badge
                      variant={
                        selectedProject.health === "On track"
                          ? "success"
                          : selectedProject.health === "At risk"
                          ? "danger"
                          : "warning"
                      }
                    >
                      {selectedProject.health}
                    </Badge>
                    <Badge variant="default">{selectedProject.phase}</Badge>
                  </div>
                </DialogHeader>

                {/* Clockify-style 6 Tabs */}
                <div className="flex shrink-0 flex-wrap gap-ds-xs" role="tablist" aria-label="Project detail sections">
                  {PROJECT_TABS.map((tab) => {
                    const active = projectDetailTab === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        id={`project-tab-${tab}`}
                        aria-selected={active}
                        aria-controls={active ? "project-tab-panel" : undefined}
                        onClick={() => {
                          setProjectDetailTab(tab);
                          setTaskPermissionError(null);
                        }}
                        className={`rounded-ds-lg border px-ds-base py-ds-xs text-ds-sm font-bold tracking-wide transition ${
                          active
                            ? "border-ds-primary bg-ds-primary-bg text-ds-primary"
                            : "border-ds-border bg-ds-fill-alter text-ds-text-secondary hover:bg-ds-primary-bg hover:text-ds-text"
                        }`}
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>

                <div
                  key={projectDetailTab}
                  id="project-tab-panel"
                  role="tabpanel"
                  aria-labelledby={`project-tab-${projectDetailTab}`}
                  className="min-h-0 flex-1 overflow-y-auto"
                  tabIndex={0}
                >
                {/* TAB 1: TASKS */}
                {projectDetailTab === "TASKS" ? (
                  <div className="grid gap-ds-sm">
                    {taskPermissionError ? (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-ds-xs rounded-ds-xl border border-ds-error-border bg-ds-error-bg px-ds-base py-ds-sm text-ds-base text-ds-error-text"
                      >
                        <span className="font-semibold">Error: {taskPermissionError}</span>
                      </div>
                    ) : null}
                  <div className="overflow-hidden rounded-ds-xl border border-ds-border">
                    <div className="flex flex-wrap items-center justify-between gap-ds-sm border-b border-ds-border-secondary px-ds-base py-ds-sm">
                      <div className="flex flex-wrap items-center gap-ds-xs">
                        <Select
                          aria-label="Filter tasks by status"
                          value={taskStatusFilter}
                          onChange={(e) => setTaskStatusFilter(e.target.value as "all" | "open" | "done")}
                          className="w-36"
                        >
                          <option value="all">Show all</option>
                          <option value="open">Show active</option>
                          <option value="done">Show done</option>
                        </Select>
                        <div className="relative w-56">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ds-text-tertiary" />
                          <Input
                            aria-label="Search tasks by name"
                            placeholder="Search by name"
                            value={taskSearch}
                            onChange={(e) => setTaskSearch(e.target.value)}
                            className="pl-ds-xl"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-ds-xs">
                        {selectedTaskIds.size > 0 ? (
                          <Button size="sm" variant="danger" onClick={handleBulkDeleteTasks}>
                            Delete selected ({selectedTaskIds.size})
                          </Button>
                        ) : null}
                        <Button size="sm" onClick={() => openTaskModal()}>
                          New task
                        </Button>
                      </div>
                    </div>

                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-ds-control-lg">
                            {(() => {
                              const ownVisibleTasks = visibleTasks.filter(
                                ({ task }) => task.owner === CURRENT_USER
                              );
                              return (
                                <input
                                  type="checkbox"
                                  aria-label="Select all own tasks"
                                  disabled={ownVisibleTasks.length === 0}
                                  title={
                                    ownVisibleTasks.length === 0
                                      ? "No tasks created by you to delete"
                                      : "Select all own tasks"
                                  }
                                  checked={
                                    ownVisibleTasks.length > 0 &&
                                    ownVisibleTasks.every(({ task }) => selectedTaskIds.has(task.id))
                                  }
                                  onChange={(event) =>
                                    setSelectedTaskIds(
                                      event.target.checked
                                        ? new Set(ownVisibleTasks.map(({ task }) => task.id))
                                        : new Set()
                                    )
                                  }
                                  className="h-ds-base w-ds-base accent-ds-primary disabled:cursor-not-allowed disabled:opacity-40"
                                />
                              );
                            })()}
                          </TableHead>
                          <TableHead>Access</TableHead>
                          <TableHead>Task</TableHead>
                          <TableHead>Owner</TableHead>
                          <TableHead>Priority</TableHead>
                          <TableHead>Estimate</TableHead>
                          <TableHead>Status</TableHead>
                          <TableActionsHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {visibleTasks.map(({ task, isSubtask }) => {
                          const canDeleteTask = task.owner === CURRENT_USER;
                          const canUpdateTask = canEditTask(task);
                          const isLinkedTask =
                            selectedProject.id === linkedProjectId && task.id === linkedTaskId;
                          return (
                          <TableRow
                            key={task.id}
                            className={isLinkedTask ? "bg-ds-primary-bg" : isSubtask ? "bg-ds-fill-alter" : ""}
                          >
                            <TableCell>
                              <input
                                type="checkbox"
                                aria-label={`Select ${task.name}`}
                                disabled={!canDeleteTask}
                                title={
                                  canDeleteTask
                                    ? `Select ${task.name}`
                                    : "Cannot delete tasks or sub-tasks created by others"
                                }
                                checked={selectedTaskIds.has(task.id)}
                                onChange={() => {
                                  if (!canDeleteTask) {
                                    setTaskPermissionError("Cannot delete tasks or sub-tasks created by others.");
                                    return;
                                  }
                                  setTaskPermissionError(null);
                                  setSelectedTaskIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(task.id)) next.delete(task.id);
                                    else next.add(task.id);
                                    return next;
                                  });
                                }}
                                className="h-ds-base w-ds-base accent-ds-primary disabled:cursor-not-allowed disabled:opacity-40"
                              />
                            </TableCell>
                            <TableCell>
                              {canDeleteTask ? (
                                <Badge variant="default" className="gap-ds-xxs">
                                  <Check className="h-ds-sm w-ds-sm" />
                                  Own
                                </Badge>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const msg = "Cannot delete tasks or sub-tasks created by others.";
                                    setTaskPermissionError(msg);
                                    notify(msg);
                                  }}
                                  className="cursor-pointer"
                                  title="Cannot delete tasks or sub-tasks created by others"
                                >
                                  <Badge variant="muted" className="gap-ds-xxs">
                                    <Lock className="h-ds-sm w-ds-sm" />
                                    Locked
                                  </Badge>
                                </button>
                              )}
                            </TableCell>
                            <TableCell>
                              <div
                                className={
                                  isSubtask
                                    ? "flex items-start gap-ds-xs border-l-2 border-ds-primary-border pl-ds-base"
                                    : ""
                                }
                              >
                                {isSubtask ? (
                                  <CornerDownRight className="mt-ds-xxs h-3.5 w-3.5 shrink-0 text-ds-text-tertiary" />
                                ) : null}
                                <div>
                                  <div className="flex flex-wrap items-center gap-ds-xs">
                                    <p
                                      ref={isLinkedTask ? focusLinkedTask : undefined}
                                      tabIndex={isLinkedTask ? -1 : undefined}
                                      className={isSubtask ? "text-ds-base font-medium text-ds-text" : "font-semibold text-ds-text"}
                                    >
                                      {task.name}
                                    </p>
                                    {isSubtask ? (
                                      <Badge variant="default">Sub-task</Badge>
                                    ) : null}
                                  </div>
                                  <p className="text-ds-sm text-ds-text-secondary">
                                    {task.type} · {task.label}
                                  </p>
                                  {isLinkedTask && (
                                    <p className="mt-ds-xxs whitespace-pre-wrap text-ds-sm text-ds-text-secondary">
                                      {task.description?.trim() || "No task description yet."}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>{PEOPLE[task.owner] ?? task.owner}</TableCell>
                            <TableCell>{task.priority}</TableCell>
                            <TableCell>{task.estimate}h</TableCell>
                            <TableCell>
                              <Badge variant={task.status === "done" ? "success" : "default"}>
                                {task.status === "done" ? "Completed" : "Open"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              {!isSubtask || canUpdateTask || canDeleteTask ? (
                                <RowActionsMenu label={`More actions for ${task.name}`}>
                                  {!isSubtask ? (
                                    <DropdownMenuItem icon={ListPlus} onSelect={() => openTaskModal(undefined, task.id)}>
                                      Add sub-task
                                    </DropdownMenuItem>
                                  ) : null}
                                  <DropdownMenuItem
                                    icon={task.status === "done" ? RotateCcw : CircleCheck}
                                    disabled={!canUpdateTask}
                                    title={!canUpdateTask ? "You can only update tasks you created" : undefined}
                                    onSelect={() => toggleTaskDone(task.id)}
                                  >
                                    {task.status === "done" ? "Reopen" : "Complete"}
                                  </DropdownMenuItem>
                                  {canUpdateTask ? <DropdownMenuItem icon={Pencil} onSelect={() => openTaskModal(task)}>Edit</DropdownMenuItem> : null}
                                  {canDeleteTask ? <DropdownMenuItem icon={Trash2} destructive onSelect={() => setConfirmDeleteTask(task)}>Delete</DropdownMenuItem> : null}
                                </RowActionsMenu>
                              ) : null}
                            </TableCell>
                          </TableRow>
                          );
                        })}
                        {visibleTasks.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={8} className="py-ds-xl text-center text-ds-base text-ds-text-secondary">
                              No tasks match this filter.
                            </TableCell>
                          </TableRow>
                        ) : null}
                      </TableBody>
                    </Table>
                  </div>
                  </div>
                ) : null}

                {/* TAB 2: ACCESS */}
                {projectDetailTab === "ACCESS" ? (
                  <div className="grid gap-ds-base">
                    <div className="rounded-ds-xl border border-ds-border p-ds-base">
                      <p className="text-ds-base font-semibold text-ds-text">Visibility</p>
                      <p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">
                        Control who can view this project and log hours against it.
                      </p>
                      <div className="mt-ds-sm flex flex-wrap gap-ds-sm">
                        {(["public", "private"] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={async () => {
                              await mutation.mutateAsync((draft) => {
                                const target = draft.projects.find((p) => p.id === selectedProject.id);
                                if (target) target.visibility = mode;
                              });
                              notify(`Project visibility set to ${mode}.`);
                            }}
                            className={`flex-1 min-w-52 rounded-ds-xl border p-ds-sm text-left transition ${
                              visibility === mode
                                ? "border-ds-primary bg-ds-primary-bg"
                                : "border-ds-border bg-white hover:bg-ds-fill-alter"
                            }`}
                          >
                            <p className="text-ds-base font-semibold capitalize text-ds-text">{mode}</p>
                            <p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">
                              {mode === "public"
                                ? "Everyone in the workspace can view and track time."
                                : "Only selected project members can view and track time."}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-ds-xl border border-ds-border">
                      <div className="flex items-center justify-between border-b border-ds-border-secondary px-ds-base py-ds-sm">
                        <div>
                          <p className="text-ds-base font-semibold text-ds-text">Project members</p>
                          <p className="text-ds-sm text-ds-text-secondary">
                            {selectedProject.members.length} member(s) assigned
                          </p>
                        </div>
                      </div>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Member</TableHead>
                            <TableHead>Role</TableHead>
                            <TableHead>Access</TableHead>
                            {canManageProjects ? <TableActionsHead /> : null}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {Object.entries(PEOPLE).map(([memberId, memberName]) => {
                            const hasAccess = selectedProject.members.includes(memberId);
                            return (
                              <TableRow key={memberId}>
                                <TableCell className="font-medium text-ds-text">
                                  <span className="flex items-center gap-ds-xs">
                                    <Avatar name={memberName} src={personAvatar(memberId)} size="sm" decorative />
                                    {memberName}
                                  </span>
                                </TableCell>
                                <TableCell className="text-ds-sm text-ds-text-secondary">
                                  {memberName === selectedProject.lead ? "Project Lead" : "Team Member"}
                                </TableCell>
                                <TableCell>
                                  <Badge variant={hasAccess ? "success" : "muted"}>
                                    {hasAccess ? "Assigned" : "Not assigned"}
                                  </Badge>
                                </TableCell>
                                {canManageProjects ? (
                                  <TableCell className="text-right">
                                    <RowActionsMenu label={`More actions for ${memberName}`}>
                                      <DropdownMenuItem
                                        icon={hasAccess ? UserMinus : UserPlus}
                                        destructive={hasAccess}
                                        onSelect={async () => {
                                          await mutation.mutateAsync((draft) => {
                                            const target = draft.projects.find((p) => p.id === selectedProject.id);
                                            if (!target) return;
                                            if (hasAccess) {
                                              target.members = target.members.filter((id) => id !== memberId);
                                            } else if (!target.members.includes(memberId)) {
                                              target.members.push(memberId);
                                            }
                                          });
                                          notify(hasAccess ? `Removed ${memberName} from project.` : `Added ${memberName} to project.`);
                                        }}
                                      >
                                        {hasAccess ? "Remove from project" : "Add to project"}
                                      </DropdownMenuItem>
                                    </RowActionsMenu>
                                  </TableCell>
                                ) : null}
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                ) : null}

                {/* TAB 3: STATUS */}
                {projectDetailTab === "STATUS" ? (
                  <div className="grid gap-ds-base">
                    <div className="grid gap-ds-sm sm:grid-cols-4">
                      <div className="rounded-ds-xl border border-ds-border bg-ds-fill-alter p-ds-base">
                        <p className="text-ds-sm font-medium text-ds-text-secondary">Tracked</p>
                        <p className="mt-ds-xxs text-ds-h3 font-bold text-ds-text">
                          {formatDecimalHours(trackedSeconds)}
                        </p>
                      </div>
                      <div className="rounded-ds-xl border border-ds-border bg-ds-fill-alter p-ds-base">
                        <p className="text-ds-sm font-medium text-ds-text-secondary">Estimated</p>
                        <p className="mt-ds-xxs text-ds-h3 font-bold text-ds-text">{totalEstimates}h</p>
                      </div>
                      <div className="rounded-ds-xl border border-ds-border bg-ds-fill-alter p-ds-base">
                        <p className="text-ds-sm font-medium text-ds-text-secondary">Progress</p>
                        <p className="mt-ds-xxs text-ds-h3 font-bold text-ds-text">
                          {totalEstimates > 0 ? `${progressPct}%` : "—"}
                        </p>
                      </div>
                      <div hidden={!showMoney} className="rounded-ds-xl border border-ds-border bg-ds-fill-alter p-ds-base">
                        <p className="text-ds-sm font-medium text-ds-text-secondary">Invoiced</p>
                        <p className="mt-ds-xxs text-ds-h3 font-bold text-ds-text">
                          {invoicedAmount
                            ? new Intl.NumberFormat("en-US", {
                                style: "currency",
                                currency: invoiceCurrency,
                                maximumFractionDigits: 0,
                              }).format(invoicedAmount)
                            : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-ds-xl border border-ds-border">
                      <div className="border-b border-ds-border-secondary px-ds-base py-ds-sm">
                        <p className="text-ds-base font-semibold text-ds-text">Task progress breakdown</p>
                      </div>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Task</TableHead>
                            <TableHead>Tracked</TableHead>
                            <TableHead>Estimate</TableHead>
                            <TableHead>Progress</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {projectTasks.map(({ task }) => {
                            const secs = taskTrackedMap.get(task.id) ?? 0;
                            const pct = task.estimate > 0 ? Math.round((secs / (task.estimate * 3600)) * 100) : 0;
                            return (
                              <TableRow key={task.id}>
                                <TableCell className="font-medium text-ds-text">{task.name}</TableCell>
                                <TableCell className="font-mono">{formatDecimalHours(secs)}</TableCell>
                                <TableCell>{task.estimate}h</TableCell>
                                <TableCell className="min-w-40">
                                  <div className="flex items-center gap-ds-xs">
                                    <div className="h-1.5 flex-1 overflow-hidden rounded-ds-full bg-surface-muted">
                                      <div
                                        className={`h-full rounded-ds-full ${pct > 100 ? "bg-ds-error" : "bg-ds-primary"}`}
                                        style={{ width: `${Math.min(pct, 100)}%` }}
                                      />
                                    </div>
                                    <span className="w-ds-control-lg text-right text-ds-sm text-ds-text-secondary">{pct}%</span>
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                          {projectTasks.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={4} className="py-ds-lg text-center text-ds-base text-ds-text-secondary">
                                No tasks to track yet.
                              </TableCell>
                            </TableRow>
                          ) : null}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                ) : null}

                {/* TAB 4: FORECAST */}
                {projectDetailTab === "FORECAST" ? (
                  <div className="grid gap-ds-base">
                    <div className="grid gap-ds-sm sm:grid-cols-3">
                      <div className="rounded-ds-xl border border-ds-border p-ds-base">
                        <p className="text-ds-sm font-medium text-ds-text-secondary">Total estimate</p>
                        <p className="mt-ds-xxs text-ds-xl font-bold text-ds-text">{totalEstimates}h 00m</p>
                      </div>
                      <div className="rounded-ds-xl border border-ds-border p-ds-base">
                        <p className="text-ds-sm font-medium text-ds-text-secondary">Remaining budget</p>
                        <p className="mt-ds-xxs text-ds-xl font-bold text-ds-text">
                          {remainingHours.toFixed(1)}h
                        </p>
                      </div>
                      <div className="rounded-ds-xl border border-ds-border p-ds-base">
                        <p className="text-ds-sm font-medium text-ds-text-secondary">Alert threshold ({alertThreshold}%)</p>
                        <p className={`mt-ds-xxs text-ds-xl font-bold ${progressPct >= alertThreshold ? "text-ds-error-text" : "text-ds-success-text-active"}`}>
                          {progressPct >= 100
                            ? "Over estimate"
                            : progressPct >= alertThreshold
                            ? "Approaching limit"
                            : "On track"}
                        </p>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-ds-xl border border-ds-border">
                      <div className="border-b border-ds-border-secondary px-ds-base py-ds-sm">
                        <p className="text-ds-base font-semibold text-ds-text">Open tasks forecast</p>
                      </div>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Task</TableHead>
                            <TableHead>Owner</TableHead>
                            <TableHead>Due</TableHead>
                            <TableHead>Estimate</TableHead>
                            <TableHead>Remaining</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {projectTasks
                            .filter(({ task }) => task.status === "open")
                            .map(({ task }) => {
                              const loggedHrs = (taskTrackedMap.get(task.id) ?? 0) / 3600;
                              const rem = Math.max(0, task.estimate - loggedHrs);
                              return (
                                <TableRow key={task.id}>
                                  <TableCell className="font-medium text-ds-text">{task.name}</TableCell>
                                  <TableCell>{PEOPLE[task.owner] ?? task.owner}</TableCell>
                                  <TableCell>{task.due}</TableCell>
                                  <TableCell>{task.estimate}h</TableCell>
                                  <TableCell>{rem.toFixed(1)}h</TableCell>
                                </TableRow>
                              );
                            })}
                          {projectTasks.filter(({ task }) => task.status === "open").length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={5} className="py-ds-lg text-center text-ds-base text-ds-text-secondary">
                                All tasks are completed.
                              </TableCell>
                            </TableRow>
                          ) : null}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                ) : null}

                {/* TAB 5: NOTE */}
                {projectDetailTab === "NOTE" ? (
                  <div className="grid gap-ds-sm rounded-ds-xl border border-ds-border p-ds-base">
                    <div>
                      <p className="text-ds-base font-semibold text-ds-text">Project note</p>
                      <p className="text-ds-sm text-ds-text-secondary">
                        Keep project brief, important links, or instructions in one place for the team.
                      </p>
                    </div>
                    <Textarea
                      rows={8}
                      placeholder="Write project notes, scope, links, or conventions..."
                      value={noteDraft}
                      onChange={(e) => setNoteChange(e.target.value)}
                    />
                    <div className="flex justify-end">
                      <Button
                        onClick={async () => {
                          await mutation.mutateAsync((draft) => {
                            const target = draft.projects.find((p) => p.id === selectedProject.id);
                            if (target) target.note = noteDraft;
                          });
                          notify("Project note saved.");
                        }}
                      >
                        Save note
                      </Button>
                    </div>
                  </div>
                ) : null}

                {/* TAB 6: SETTINGS */}
                {projectDetailTab === "SETTINGS" ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await mutation.mutateAsync((draft) => {
                        const target = draft.projects.find((p) => p.id === selectedProject.id);
                        if (target) {
                          target.name = settingsDraft.name;
                          target.department = settingsDraft.department;
                          target.lead = settingsDraft.lead;
                          target.description = settingsDraft.description;
                          target.health = settingsDraft.health;
                          target.phase = settingsDraft.phase;
                          target.billable = settingsDraft.billable;
                          target.alertThreshold = settingsDraft.alertThreshold;
                        }
                      });
                      notify("Project settings saved.");
                    }}
                    className="grid gap-ds-base rounded-ds-xl border border-ds-border p-ds-base"
                  >
                    <div className="grid gap-ds-sm sm:grid-cols-2">
                      <Field label="Project name">
                        <Input
                          value={settingsDraft.name}
                          onChange={(e) => setSettingsChanges((s) => ({ ...s, name: e.target.value }))}
                          required
                        />
                      </Field>
                      <Field label="Department">
                        <Input
                          value={settingsDraft.department}
                          onChange={(e) => setSettingsChanges((s) => ({ ...s, department: e.target.value }))}
                          required
                        />
                      </Field>
                    </div>
                    <div className="grid gap-ds-sm sm:grid-cols-3">
                      <Field label="Lead">
                        <Input
                          value={settingsDraft.lead}
                          onChange={(e) => setSettingsChanges((s) => ({ ...s, lead: e.target.value }))}
                          required
                        />
                      </Field>
                      <Field label="Health">
                        <Select
                          value={settingsDraft.health}
                          onChange={(e) =>
                            setSettingsChanges((s) => ({
                              ...s,
                              health: e.target.value as "On track" | "At risk" | "Needs review",
                            }))
                          }
                        >
                          <option value="On track">On track</option>
                          <option value="At risk">At risk</option>
                          <option value="Needs review">Needs review</option>
                        </Select>
                      </Field>
                      <Field label="Phase">
                        <Input
                          value={settingsDraft.phase}
                          onChange={(e) => setSettingsChanges((s) => ({ ...s, phase: e.target.value }))}
                          required
                        />
                      </Field>
                    </div>
                    <Field label="Description">
                      <Textarea
                        rows={3}
                        maxLength={500}
                        value={settingsDraft.description}
                        onChange={(e) => setSettingsChanges((s) => ({ ...s, description: e.target.value }))}
                      />
                    </Field>
                    <div className="grid gap-ds-sm sm:grid-cols-2">
                      <label className="flex items-center gap-ds-xs rounded-ds-lg border border-ds-border px-ds-sm py-ds-xs text-ds-base text-ds-text">
                        <input
                          type="checkbox"
                          checked={settingsDraft.billable}
                          onChange={(e) => setSettingsChanges((s) => ({ ...s, billable: e.target.checked }))}
                          className="h-ds-base w-ds-base accent-ds-primary"
                        />
                        Billable by default
                      </label>
                      <Field label="Estimate alert threshold (%)">
                        <Input
                          type="number"
                          min={10}
                          max={200}
                          value={settingsDraft.alertThreshold}
                          onChange={(e) =>
                            setSettingsChanges((s) => ({ ...s, alertThreshold: Number(e.target.value) || 80 }))
                          }
                        />
                      </Field>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-ds-xs pt-ds-xs">
                      {canManageProjects ? (
                        <Button
                          type="button"
                          variant="danger"
                          onClick={() => {
                            setConfirmDeleteProject(selectedProject);
                            closeProjectDetail();
                          }}
                        >
                          Delete project
                        </Button>
                      ) : <span />}
                      <Button type="submit" disabled={!canManageProjects}>
                        Save settings
                      </Button>
                    </div>
                  </form>
                ) : null}
                </div>
              </>
            );
          })() : null}
        </DialogContent>
      </Dialog>

      {/* Create/Edit Project Dialog */}
      <Dialog open={projectModalOpen} onOpenChange={setProjectModalOpen}>
        <DialogContent>
          <form
            onSubmit={projectForm.handleSubmit(handleSaveProject)}
            className="grid gap-ds-base"
            noValidate
          >
            <DialogHeader>
              <DialogTitle>
                {editingProject ? "Edit project details" : "New project"}
              </DialogTitle>
            </DialogHeader>
            <Field label="Project name" error={projectForm.formState.errors.name?.message}>
              <Input invalid={Boolean(projectForm.formState.errors.name)} {...projectForm.register("name")} />
            </Field>
            <div className="grid gap-ds-sm sm:grid-cols-2">
              <Field label="Department" error={projectForm.formState.errors.department?.message}>
                <Input invalid={Boolean(projectForm.formState.errors.department)} {...projectForm.register("department")} />
              </Field>
              <Field label="Lead" error={projectForm.formState.errors.lead?.message}>
                <Input invalid={Boolean(projectForm.formState.errors.lead)} {...projectForm.register("lead")} />
              </Field>
            </div>
            <div className="grid gap-ds-sm sm:grid-cols-2">
              <Field label="Health">
                <Select {...projectForm.register("health")}>
                  <option value="On track">On track</option>
                  <option value="At risk">At risk</option>
                  <option value="Needs review">Needs review</option>
                </Select>
              </Field>
              <Field label="Phase" error={projectForm.formState.errors.phase?.message}>
                <Input invalid={Boolean(projectForm.formState.errors.phase)} {...projectForm.register("phase")} />
              </Field>
            </div>
            <Field label="Description" error={projectForm.formState.errors.description?.message}>
              <Textarea rows={3} maxLength={500} invalid={Boolean(projectForm.formState.errors.description)} {...projectForm.register("description")} />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setProjectModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Save and return to list</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Project Deletion Warning */}
      <Dialog
        open={Boolean(confirmDeleteProject)}
        onOpenChange={(o) => !o && setConfirmDeleteProject(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm project deletion?</DialogTitle>
            <DialogDescription>
              {deleteProjectTaskCount > 0
                ? `Warning: This project currently has ${deleteProjectTaskCount} task(s)/sub-task(s). Deleting “${confirmDeleteProject?.name}” will also delete all ${deleteProjectTaskCount} task(s)/sub-task(s) under it.`
                : `Are you sure you want to delete ${confirmDeleteProject?.name}?`}
            </DialogDescription>
          </DialogHeader>
          {deleteProjectTaskCount > 0 ? (
            <div className="rounded-ds-xl border border-ds-error-border bg-ds-error-bg px-ds-base py-ds-sm text-ds-sm font-semibold text-ds-error-text">
              Cascade impact: {deleteProjectTaskCount} active task(s)/sub-task(s) under “
              {confirmDeleteProject?.name}” will be soft-deleted together.
            </div>
          ) : (
            <div className="rounded-ds-xl border border-ds-border bg-ds-fill-alter px-ds-base py-ds-sm text-ds-sm font-medium text-ds-text-secondary">
              0 task(s)/sub-task(s) under this project · Single-project delete only (no bulk project delete).
            </div>
          )}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmDeleteProject(null)}>
              Cancel and return to Project List
            </Button>
            <Button variant="danger" onClick={handleDeleteProject}>
              Delete selected project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(confirmDeleteTask)} onOpenChange={(open) => !open && setConfirmDeleteTask(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this task?</DialogTitle>
            <DialogDescription>
              {confirmDeleteTask?.owner === CURRENT_USER
                ? `Are you sure you want to delete “${confirmDeleteTask?.name}”${state.tasks.some((task) => !task.deleted && task.parent === confirmDeleteTask?.id) ? " and its sub-task(s)" : ""}?`
                : "You can only delete tasks and sub-tasks you created."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmDeleteTask(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleDeleteTask}>Delete task</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Task Modal */}
      <Dialog open={taskModalOpen || Boolean(linkedTaskProject)} onOpenChange={(open) => !open && closeTaskModal()}>
        <DialogContent>
          <form onSubmit={taskForm.handleSubmit(handleSaveTask)} className="grid gap-ds-base" noValidate>
            <DialogHeader>
              <DialogTitle>{editingTask ? "Edit task" : "New task / sub-task"}</DialogTitle>
              {selectedProject && <DialogDescription>Project: {selectedProject.name}</DialogDescription>}
            </DialogHeader>
            <Field label="Task name" error={taskForm.formState.errors.name?.message as string}>
              <Input invalid={Boolean(taskForm.formState.errors.name)} {...taskForm.register("name")} />
            </Field>
            <Field label="Description" error={taskForm.formState.errors.description?.message as string}>
              <Textarea rows={3} maxLength={500} {...taskForm.register("description")} />
            </Field>
            <div className="grid gap-ds-sm sm:grid-cols-2">
              <Field label="Type">
                <Select {...taskForm.register("type")}>
                  <option value="task">Task</option>
                  <option value="story">Story</option>
                  <option value="bug">Bug</option>
                </Select>
              </Field>
              <Field label="Parent task (optional)">
                <Select {...taskForm.register("parent")}>
                  <option value="">None (top-level)</option>
                  {projectTasks
                    .filter(({ task: t }) => t.id !== editingTask?.id && !t.parent)
                    .map(({ task: t }) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </Select>
              </Field>
            </div>
            <div className="grid gap-ds-sm sm:grid-cols-2">
              <Field label="Owner">
                <Select {...taskForm.register("owner")}>
                  {Object.entries(PEOPLE).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Priority">
                <Select {...taskForm.register("priority")}>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </Select>
              </Field>
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={closeTaskModal}>
                Cancel
              </Button>
              <Button type="submit">Save task</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function ProjectsPage() {
  return (
    <AppShell>
      <Suspense fallback={<PageLoadingSkeleton label="Loading projects..." />}>
        <ProjectsContent />
      </Suspense>
    </AppShell>
  );
}
