"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Download, MoreHorizontal, Search, Star } from "lucide-react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { projectSchema, taskSchema } from "@/lib/schemas";
import { PEOPLE } from "@/lib/seed";
import type { Project, Task } from "@/lib/types";
import { formatDurationHours, uid } from "@/lib/utils";

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export default function ProjectsPage() {
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();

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

  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    activeProjects[0]?.id ?? ""
  );
  const selectedProject =
    activeProjects.find((p) => p.id === selectedProjectId) ?? activeProjects[0] ?? null;

  const today = useMemo(() => todayKey(), []);
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<Project | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [projectSearch, setProjectSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [healthFilter, setHealthFilter] = useState("all");
  const [billingFilter, setBillingFilter] = useState("all");
  const [appliedFilters, setAppliedFilters] = useState({
    search: "",
    department: "all",
    health: "all",
    billing: "all",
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

  const canManageProjects = state.role === "admin" || state.role === "manager";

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

  const openTaskModal = (task?: Task) => {
    if (!selectedProject) return;
    setEditingTask(task ?? null);
    taskForm.reset({
      project: task?.project ?? selectedProject.id,
      name: task?.name ?? "",
      type: task?.type ?? "task",
      parent: task?.parent ?? "",
      priority: task?.priority ?? "Medium",
      owner: task?.owner ?? "linh",
      due: task?.due ?? today,
      estimate: task?.estimate ?? 4,
      label: task?.label ?? "Delivery",
    });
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
    });
    notify(`Project “${confirmDeleteProject.name}” deleted.`);
    setConfirmDeleteProject(null);
  };

  const handleSaveTask = async (values: z.infer<typeof taskSchema>) => {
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
    setTaskModalOpen(false);
  };

  const toggleTaskDone = async (taskId: string) => {
    await mutation.mutateAsync((draft) => {
      const t = draft.tasks.find((x) => x.id === taskId);
      if (t) t.status = t.status === "done" ? "open" : "done";
    });
    notify("Task status updated.");
  };

  const handleBulkDeleteTasks = async () => {
    if (!selectedTaskIds.size) return;
    await mutation.mutateAsync((draft) => {
      for (const t of draft.tasks) {
        if (selectedTaskIds.has(t.id)) t.deleted = true;
      }
    });
    notify(`${selectedTaskIds.size} task(s) deleted.`);
    setSelectedTaskIds(new Set());
  };

  const projectTasks = selectedProject
    ? state.tasks.filter((t) => !t.deleted && t.project === selectedProject.id)
    : [];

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

  const filteredProjects = useMemo(() => {
    const filtered = projectDirectory.filter((project) => {
      const metrics = projectMetrics.get(project.id);
      const query = appliedFilters.search.trim().toLowerCase();
      if (!metrics) return false;
      if (project.deleted) return false;
      if (query && !`${project.name} ${project.description} ${project.lead}`.toLowerCase().includes(query)) return false;
      if (appliedFilters.department !== "all" && project.department !== appliedFilters.department) return false;
      if (appliedFilters.health !== "all" && project.health !== appliedFilters.health) return false;
      if (appliedFilters.billing === "invoiced" && !metrics.invoices.length) return false;
      if (appliedFilters.billing === "not-invoiced" && metrics.invoices.length) return false;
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
      search: projectSearch,
      department: departmentFilter,
      health: healthFilter,
      billing: billingFilter,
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
      ["Project", "Department", "Lead", "Tracked hours", "Invoice amount", "Health", "Members"],
      ...projects.map((project) => {
        const metrics = projectMetrics.get(project.id)!;
        return [project.name, project.department, project.lead, (metrics.tracked / 3600).toFixed(2), `${metrics.currency} ${metrics.amount.toFixed(2)}`, project.health, project.members.length];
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

  const projectRangeSeconds = selectedProject
    ? state.entries
        .filter(
          (e) =>
            e.project === selectedProject.id && e.day >= fromDate && e.day <= toDate
        )
        .reduce((sum, e) => sum + e.seconds, 0)
    : 0;

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#6c5baa]">Workspace</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#29213d]">
              Projects & tasks
            </h1>
            <p className="mt-1 text-sm text-[#625878]">
              Select a project to manage tasks, sub-tasks, and review project hours.
            </p>
          </div>
          {canManageProjects ? (
            <Button onClick={() => openProjectModal()}>New project</Button>
          ) : null}
        </header>

        <Card className="overflow-visible">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#efeafd] p-3.5">
            <span className="px-1 text-xs font-semibold uppercase tracking-wide text-[#8a8299]">Filter</span>
            <Select aria-label="Filter by department" value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} className="w-44">
              <option value="all">All departments</option>
              {[...new Set(activeProjects.map((project) => project.department))].sort().map((department) => <option key={department}>{department}</option>)}
            </Select>
            <Select aria-label="Filter by health" value={healthFilter} onChange={(event) => setHealthFilter(event.target.value)} className="w-36">
              <option value="all">All health</option>
              <option value="On track">On track</option>
              <option value="At risk">At risk</option>
              <option value="Needs review">Needs review</option>
            </Select>
            <Select aria-label="Filter by billing" value={billingFilter} onChange={(event) => setBillingFilter(event.target.value)} className="w-36">
              <option value="all">All billing</option>
              <option value="invoiced">Invoiced</option>
              <option value="not-invoiced">Not invoiced</option>
            </Select>
            <div className="relative min-w-52 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a8299]" />
              <Input aria-label="Find project by name" placeholder="Find by name or lead" value={projectSearch} onChange={(event) => setProjectSearch(event.target.value)} onKeyDown={(event) => event.key === "Enter" && applyProjectFilters()} className="pl-9" />
            </div>
            <Button variant="secondary" onClick={applyProjectFilters}>Apply filters</Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efeafd] px-4 py-3">
            <p className="text-sm text-[#625878]">{filteredProjects.length} active project{filteredProjects.length === 1 ? "" : "s"}</p>
            <div className="flex items-center gap-2">
              {selectedProjectRows.size > 0 ? <span className="text-xs text-[#625878]">{selectedProjectRows.size} selected</span> : null}
              <Button size="sm" variant="secondary" onClick={() => exportProjects(selectedProjectRows.size ? filteredProjects.filter((project) => selectedProjectRows.has(project.id)) : filteredProjects)}><Download className="h-3.5 w-3.5" /> {selectedProjectRows.size ? "Export selected" : "Export"}</Button>
            </div>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <input type="checkbox" aria-label="Select all projects" checked={filteredProjects.length > 0 && filteredProjects.every((project) => selectedProjectRows.has(project.id))} onChange={(event) => setSelectedProjectRows(event.target.checked ? new Set(filteredProjects.map((project) => project.id)) : new Set())} className="h-4 w-4 accent-[#613ae5]" />
                </TableHead>
                <TableHead><button className="inline-flex items-center gap-1" onClick={() => toggleSort("name")}>Project <span aria-hidden="true">↕</span></button></TableHead>
                <TableHead>Department / lead</TableHead>
                <TableHead><button className="inline-flex items-center gap-1" onClick={() => toggleSort("tracked")}>Tracked <span aria-hidden="true">↕</span></button></TableHead>
                <TableHead><button className="inline-flex items-center gap-1" onClick={() => toggleSort("amount")}>Invoiced <span aria-hidden="true">↕</span></button></TableHead>
                <TableHead><button className="inline-flex items-center gap-1" onClick={() => toggleSort("progress")}>Task progress <span aria-hidden="true">↕</span></button></TableHead>
                <TableHead>Team</TableHead>
                <TableHead className="w-20 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProjects.map((project) => {
                const metrics = projectMetrics.get(project.id)!;
                const isSelected = selectedProject?.id === project.id;
                const progressWidth = Math.min(metrics.progress ?? 0, 100);
                return (
                  <TableRow key={project.id} className={isSelected ? "bg-[#f5f1ff]" : ""}>
                    <TableCell>
                      <input type="checkbox" aria-label={`Select ${project.name}`} checked={selectedProjectRows.has(project.id)} onChange={() => setSelectedProjectRows((previous) => { const next = new Set(previous); if (next.has(project.id)) next.delete(project.id); else next.add(project.id); return next; })} className="h-4 w-4 accent-[#613ae5]" />
                    </TableCell>
                    <TableCell>
                      <button className="text-left" onClick={() => { setSelectedProjectId(project.id); setSelectedTaskIds(new Set()); }}>
                        <span className="flex items-center gap-2 font-semibold text-[#29213d]"><span className="h-2 w-2 rounded-full bg-[#613ae5]" />{project.name}</span>
                        <span className="mt-1 block max-w-64 truncate text-xs text-[#625878]">{project.description}</span>
                      </button>
                    </TableCell>
                    <TableCell><span className="block">{project.department}</span><span className="text-xs text-[#625878]">Lead: {project.lead}</span></TableCell>
                    <TableCell className="whitespace-nowrap">{formatDurationHours(metrics.tracked)}</TableCell>
                    <TableCell className="whitespace-nowrap"><span className={metrics.invoices.some((invoice) => invoice.status === "Overdue") ? "font-semibold text-[#b42318]" : ""}>{metrics.amount ? new Intl.NumberFormat("en-US", { style: "currency", currency: metrics.currency, maximumFractionDigits: 0 }).format(metrics.amount) : "—"}</span>{metrics.invoices.length ? <span className="block text-xs text-[#625878]">{metrics.invoices.length} invoice{metrics.invoices.length === 1 ? "" : "s"}</span> : null}</TableCell>
                    <TableCell className="min-w-36">
                      {metrics.progress === null ? <span className="text-[#8a8299]">No estimates</span> : <><span>{metrics.progress}%</span><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#e8e4ee]"><div className={`h-full rounded-full ${metrics.progress > 100 ? "bg-[#e5484d]" : "bg-[#60a561]"}`} style={{ width: `${progressWidth}%` }} /></div><span className="text-xs text-[#8a8299]">{formatDurationHours(metrics.tracked)} / {metrics.estimates}h estimated</span></>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{project.members.length} members</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button size="icon" variant="ghost" aria-label={`${project.favorite ? "Remove" : "Add"} ${project.name} ${project.favorite ? "from" : "to"} favorites`} onClick={() => mutation.mutateAsync((draft) => { const target = draft.projects.find((item) => item.id === project.id); if (target) target.favorite = !target.favorite; })} className={project.favorite ? "text-[#e5a000]" : ""}><Star className={`h-4 w-4 ${project.favorite ? "fill-current" : ""}`} /></Button>
                        <details className="group relative">
                          <summary className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-lg text-[#625878] hover:bg-[#efeafd]" aria-label={`Actions for ${project.name}`}><MoreHorizontal className="h-4 w-4" /></summary>
                          <div className="absolute right-0 z-20 mt-1 grid min-w-36 gap-1 rounded-lg border border-[#dfd8f7] bg-white p-1.5 shadow-lg">
                            <button className="rounded px-2.5 py-1.5 text-left text-xs hover:bg-[#f4f0ff]" onClick={() => { setSelectedProjectId(project.id); setSelectedTaskIds(new Set()); }}>Open tasks</button>
                            {canManageProjects ? <><button className="rounded px-2.5 py-1.5 text-left text-xs hover:bg-[#f4f0ff]" onClick={() => openProjectModal(project)}>Edit project</button><button className="rounded px-2.5 py-1.5 text-left text-xs text-[#9f2338] hover:bg-[#fff5f6]" onClick={() => setConfirmDeleteProject(project)}>Delete project</button></> : null}
                          </div>
                        </details>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
              {filteredProjects.length === 0 ? <TableRow><TableCell colSpan={8} className="py-10 text-center text-sm text-[#625878]">No projects match these filters.</TableCell></TableRow> : null}
            </TableBody>
          </Table>
        </Card>

        {selectedProject ? (
          <>
            <Card>
              <CardHeader className="flex-wrap">
                <div>
                  <CardTitle>Project hours · {selectedProject.name}</CardTitle>
                  <p className="mt-0.5 text-xs text-[#625878]">
                    Total in range: <strong>{formatDurationHours(projectRangeSeconds)}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="date"
                    aria-label="From date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="w-40"
                  />
                  <Input
                    type="date"
                    aria-label="To date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-40"
                  />
                  <Button asChild variant="secondary">
                    <Link
                      href={`/reports?scope=${
                        state.role === "employee" ? "personal" : "team"
                      }&project=${encodeURIComponent(
                        selectedProject.id
                      )}&from=${fromDate}&to=${toDate}`}
                    >
                      View Report
                    </Link>
                  </Button>
                </div>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader className="flex-wrap">
                <div>
                  <CardTitle>Task List · {selectedProject.name}</CardTitle>
                  <p className="mt-0.5 text-xs text-[#625878]">
                    {projectTasks.length} task(s) in this project
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selectedTaskIds.size > 0 ? (
                    <Button size="sm" variant="danger" onClick={handleBulkDeleteTasks}>
                      Delete selected ({selectedTaskIds.size})
                    </Button>
                  ) : null}
                  <Button size="sm" onClick={() => openTaskModal()}>
                    New task
                  </Button>
                </div>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">Select</TableHead>
                    <TableHead>Task / Sub-task</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projectTasks.map((task) => {
                    const parentName = task.parent
                      ? state.tasks.find((p) => p.id === task.parent)?.name
                      : null;
                    return (
                      <TableRow key={task.id}>
                        <TableCell>
                          <input
                            type="checkbox"
                            aria-label={`Select ${task.name}`}
                            checked={selectedTaskIds.has(task.id)}
                            onChange={() => {
                              setSelectedTaskIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(task.id)) next.delete(task.id);
                                else next.add(task.id);
                                return next;
                              });
                            }}
                            className="h-4 w-4 accent-[#613ae5]"
                          />
                        </TableCell>
                        <TableCell>
                          <p className="font-semibold">
                            {parentName ? `↳ ${task.name}` : task.name}
                          </p>
                          <p className="text-xs text-[#625878]">
                            {task.type} · {task.label}
                          </p>
                        </TableCell>
                        <TableCell>{PEOPLE[task.owner] ?? task.owner}</TableCell>
                        <TableCell>{task.priority}</TableCell>
                        <TableCell>
                          <Badge variant={task.status === "done" ? "success" : "default"}>
                            {task.status === "done" ? "Completed" : "Open"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => toggleTaskDone(task.id)}
                            >
                              {task.status === "done" ? "Reopen" : "Complete"}
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openTaskModal(task)}
                            >
                              Edit
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          </>
        ) : null}
      </div>

      {/* Create/Edit Project Dialog */}
      <Dialog open={projectModalOpen} onOpenChange={setProjectModalOpen}>
        <DialogContent>
          <form
            onSubmit={projectForm.handleSubmit(handleSaveProject)}
            className="grid gap-3.5"
            noValidate
          >
            <DialogHeader>
              <DialogTitle>
                {editingProject ? "Edit project details" : "New project"}
              </DialogTitle>
            </DialogHeader>
            <Field label="Project name" error={projectForm.formState.errors.name?.message}>
              <Input {...projectForm.register("name")} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Department" error={projectForm.formState.errors.department?.message}>
                <Input {...projectForm.register("department")} />
              </Field>
              <Field label="Lead" error={projectForm.formState.errors.lead?.message}>
                <Input {...projectForm.register("lead")} />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Health">
                <Select {...projectForm.register("health")}>
                  <option value="On track">On track</option>
                  <option value="At risk">At risk</option>
                  <option value="Needs review">Needs review</option>
                </Select>
              </Field>
              <Field label="Phase" error={projectForm.formState.errors.phase?.message}>
                <Input {...projectForm.register("phase")} />
              </Field>
            </div>
            <Field label="Description" error={projectForm.formState.errors.description?.message}>
              <Textarea rows={3} {...projectForm.register("description")} />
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
              Warning: Deleting “{confirmDeleteProject?.name}” removes it from active project lists
              and time tracking.
            </DialogDescription>
          </DialogHeader>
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

      {/* Task Modal */}
      <Dialog open={taskModalOpen} onOpenChange={setTaskModalOpen}>
        <DialogContent>
          <form onSubmit={taskForm.handleSubmit(handleSaveTask)} className="grid gap-3.5" noValidate>
            <DialogHeader>
              <DialogTitle>{editingTask ? "Edit task" : "New task / sub-task"}</DialogTitle>
            </DialogHeader>
            <Field label="Task name" error={taskForm.formState.errors.name?.message as string}>
              <Input {...taskForm.register("name")} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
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
                    .filter((t) => t.id !== editingTask?.id && !t.parent)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </Select>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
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
              <Button type="button" variant="secondary" onClick={() => setTaskModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save task</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
