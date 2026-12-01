"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarDays, Ellipsis, Pause, Play, Plus, Repeat2, Square } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Field, Input, Select } from "@/components/ui/input";
import { useAppMutation, useAppState } from "@/lib/queries";
import { manualTimeEntrySchema, taskSchema } from "@/lib/schemas";
import type { Task, TimeEntry } from "@/lib/types";
import { formatDurationHours, uid } from "@/lib/utils";
import { TimesheetView } from "@/components/time/timesheet-view";

const TARGET_SECONDS = 8 * 3600;
const CURRENT_USER = "linh";

function localDayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addLocalDays(day: string, amount: number): string {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return localDayKey(date);
}

function weekStartKey(day: string): string {
  const date = new Date(`${day}T12:00:00`);
  return addLocalDays(day, -((date.getDay() + 6) % 7));
}

function addLocalMonths(day: string, amount: number): string {
  const date = new Date(`${day}T12:00:00`);
  const preferredDay = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + amount);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(preferredDay, lastDay));
  return localDayKey(date);
}

function monthEndKey(day: string): string {
  const [year, month] = day.split("-").map(Number);
  return localDayKey(new Date(year, month, 0));
}

function clockString(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function secondsBetweenTimes(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  return Math.max(0, (eh * 60 + em - (sh * 60 + sm)) * 60);
}

function formatElapsedHMS(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = String(Math.floor(s / 3600)).padStart(2, "0");
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const sec = String(s % 60).padStart(2, "0");
  return `${h}:${m}:${sec}`;
}

function TimeTrackingContent() {
  const searchParams = useSearchParams();
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();

  const today = useMemo(() => localDayKey(), []);
  const assignedProjects = useMemo(
    () =>
      state.projects.filter(
        (p) => !p.deleted && (state.role === "admin" || p.members.includes(CURRENT_USER))
      ),
    [state.projects, state.role]
  );

  const requestedProject = searchParams.get("project");
  const [selectedProject, setSelectedProject] = useState<string>(
    requestedProject && assignedProjects.some((p) => p.id === requestedProject)
      ? requestedProject
      : assignedProjects[0]?.id ?? ""
  );
  const [selectedDay, setSelectedDay] = useState<string>(today);
  const [period, setPeriod] = useState<"day" | "week" | "month">("week");
  const [calendarRange, setCalendarRange] = useState(() => ({ from: `${today.slice(0, 7)}-01`, to: monthEndKey(today) }));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [recurringProject, setRecurringProject] = useState(assignedProjects[0]?.id ?? "");
  const [recurringTask, setRecurringTask] = useState("");
  const [recurringUntil, setRecurringUntil] = useState(() => addLocalDays(today, 28));
  const [recurringWeekdays, setRecurringWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const [manualOpen, setManualOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [over8Warning, setOver8Warning] = useState<{
    source: "Timer" | "Manual";
    project: string;
    task: string;
    day: string;
    startTime: string;
    endTime: string;
    seconds: number;
    projectedTotalSeconds: number;
  } | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  useEffect(() => {
    if (!selectedProject && assignedProjects.length) {
      setSelectedProject(assignedProjects[0].id);
    }
  }, [assignedProjects, selectedProject]);

  useEffect(() => {
    if (!state.activeTimer || state.activeTimer.pausedAt) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state.activeTimer]);

  const activeTimer = state.activeTimer;
  const pendingEntry = state.pendingEntry;

  const activeElapsedSeconds = activeTimer
    ? Math.max(
        0,
        ((activeTimer.pausedAt ?? nowTick) - activeTimer.start - activeTimer.pausedMs) / 1000
      )
    : 0;

  const projectTasks = useMemo(
    () => state.tasks.filter((t) => !t.deleted && t.project === selectedProject),
    [state.tasks, selectedProject]
  );

  const dayTotalSeconds = useMemo(
    () => state.entries.filter((entry) => entry.person === CURRENT_USER && entry.day === selectedDay).reduce((sum, entry) => sum + entry.seconds, 0),
    [state.entries, selectedDay]
  );
  const missingSeconds = Math.max(0, TARGET_SECONDS - dayTotalSeconds);
  const over8Hours = dayTotalSeconds > TARGET_SECONDS;

  const manualForm = useForm<z.infer<typeof manualTimeEntrySchema>>({
    resolver: zodResolver(manualTimeEntrySchema),
    defaultValues: {
      project: selectedProject,
      task: projectTasks.find((t) => t.status === "open")?.id ?? projectTasks[0]?.id ?? "",
      day: selectedDay,
      startTime: "09:00",
      endTime: "12:00",
    },
  });

  const reviewForm = useForm<z.infer<typeof manualTimeEntrySchema>>({
    resolver: zodResolver(manualTimeEntrySchema),
  });

  const taskForm = useForm({
    resolver: zodResolver(taskSchema),
  });

  const openManualModal = () => {
    setEditingEntryId(null);
    const firstTask =
      projectTasks.find((t) => t.status === "open")?.id ?? projectTasks[0]?.id ?? "";
    manualForm.reset({
      project: selectedProject,
      task: firstTask,
      day: selectedDay,
      startTime: "09:00",
      endTime: "12:00",
    });
    setManualOpen(true);
  };

  const openManualFor = (project: string, task: string, day: string) => {
    const targetProject = project || selectedProject || assignedProjects[0]?.id || "";
    const choices = state.tasks.filter((item) => !item.deleted && item.project === targetProject);
    const targetTask = task || choices.find((item) => item.status === "open")?.id || choices[0]?.id || "";
    if (!targetProject || !targetTask) {
      notify("Add an open task to a project before logging time.");
      return;
    }
    setEditingEntryId(null);
    setSelectedProject(targetProject);
    setSelectedDay(day);
    manualForm.reset({ project: targetProject, task: targetTask, day, startTime: "09:00", endTime: "12:00" });
    setManualOpen(true);
  };

  const openEditEntry = (entry: TimeEntry) => {
    if (state.submittedWeeks.includes(weekStartKey(entry.day))) {
      notify("This week has already been submitted for approval.");
      return;
    }
    setSelectedProject(entry.project);
    setSelectedDay(entry.day);
    setEditingEntryId(entry.id);
    manualForm.reset({
      project: entry.project,
      task: entry.task,
      day: entry.day,
      startTime: entry.startTime,
      endTime: entry.endTime,
    });
    setManualOpen(true);
  };

  const handleCopyPreviousDay = async (day: string, week: string) => {
    if (state.submittedWeeks.includes(week)) return;
    const previousDay = addLocalDays(day, -1);
    const source = [
      ...state.entries.filter((entry) => entry.person === CURRENT_USER && entry.day === previousDay),
      ...state.timesheetRows.filter((row) => row.day === previousDay),
    ];
    const existing = new Set([
      ...state.entries.filter((entry) => entry.person === CURRENT_USER && entry.day >= week && entry.day <= addLocalDays(week, 6)).map((entry) => `${entry.project}:${entry.task}`),
      ...state.timesheetRows.filter((row) => row.week === week).map((row) => `${row.project}:${row.task}`),
    ]);
    const additions = [...new Map(source.map((row) => [`${row.project}:${row.task}`, row])).entries()]
      .filter(([key]) => !existing.has(key))
      .map(([, row]) => ({ week, day, project: row.project, task: row.task }));
    if (!additions.length) {
      notify("No new project/task rows to copy from the previous day.");
      return;
    }
    await mutation.mutateAsync((draft) => { draft.timesheetRows.push(...additions); });
    notify(`Copied ${additions.length} project/task ${additions.length === 1 ? "row" : "rows"}. Add time separately.`);
  };

  const handleSubmitWeek = async (week: string) => {
    if (activeTimer || pendingEntry) {
      notify("Stop and review your active time entry before submitting the week.");
      return;
    }
    if (!state.entries.some((entry) => entry.person === CURRENT_USER && entry.day >= week && entry.day <= addLocalDays(week, 6))) return;
    await mutation.mutateAsync((draft) => {
      if (!draft.submittedWeeks.includes(week)) draft.submittedWeeks.push(week);
    });
    notify("Timesheet submitted for approval.");
  };

  const openReviewModal = (entry: NonNullable<typeof pendingEntry>) => {
    reviewForm.reset({
      project: entry.project,
      task: entry.task,
      day: entry.day,
      startTime: entry.startTime,
      endTime: entry.endTime,
    });
    setReviewOpen(true);
  };

  const openTaskModal = (task?: Task) => {
    setEditingTask(task ?? null);
    taskForm.reset({
      project: task?.project ?? selectedProject,
      name: task?.name ?? "",
      type: task?.type ?? "task",
      parent: task?.parent ?? "",
      priority: task?.priority ?? "Medium",
      owner: task?.owner ?? CURRENT_USER,
      due: task?.due ?? today,
      estimate: task?.estimate ?? 4,
      label: task?.label ?? "Delivery",
    });
    setTaskModalOpen(true);
  };

  const handleToggleTimer = async (task: Task) => {
    if (!activeTimer && state.submittedWeeks.includes(weekStartKey(localDayKey()))) {
      notify("This week has already been submitted for approval.");
      return;
    }
    if (pendingEntry) {
      notify("Review or save your pending time entry first.");
      return;
    }
    if (activeTimer && activeTimer.task !== task.id) {
      notify("A timer is already running. Stop or pause it first.");
      return;
    }
    const now = Date.now();
    await mutation.mutateAsync((draft) => {
      if (!draft.activeTimer) {
        draft.activeTimer = {
          project: task.project,
          task: task.id,
          start: now,
          pausedAt: null,
          pausedMs: 0,
        };
      } else if (draft.activeTimer.pausedAt) {
        draft.activeTimer.pausedMs += now - draft.activeTimer.pausedAt;
        draft.activeTimer.pausedAt = null;
      } else {
        draft.activeTimer.pausedAt = now;
      }
    });
    setNowTick(now);
  };

  const handleStopTimer = async () => {
    if (!activeTimer) return;
    const end = activeTimer.pausedAt ?? Date.now();
    const secs = Math.max(60, Math.round((end - activeTimer.start - activeTimer.pausedMs) / 1000));
    const day = localDayKey(new Date(activeTimer.start));
    const startTime = clockString(activeTimer.start);
    const endTime = clockString(activeTimer.start + secs * 1000);
    const pending = {
      project: activeTimer.project,
      task: activeTimer.task,
      day,
      startTime,
      endTime: endTime > startTime ? endTime : "23:59",
      seconds: secs,
      source: "Timer" as const,
    };
    await mutation.mutateAsync((draft) => {
      draft.activeTimer = null;
      draft.pendingEntry = pending;
    });
    openReviewModal(pending);
  };

  const commitEntry = async (payload: {
    source: "Timer" | "Manual";
    project: string;
    task: string;
    day: string;
    startTime: string;
    endTime: string;
    seconds: number;
  }) => {
    await mutation.mutateAsync((draft) => {
      const existing = editingEntryId ? draft.entries.find((entry) => entry.id === editingEntryId) : null;
      if (existing) {
        Object.assign(existing, {
          day: payload.day,
          project: payload.project,
          task: payload.task,
          startTime: payload.startTime,
          endTime: payload.endTime,
          seconds: payload.seconds,
        });
      } else {
        draft.entries.unshift({
          id: `entry-${uid().slice(0, 8)}`,
          day: payload.day,
          person: CURRENT_USER,
          project: payload.project,
          task: payload.task,
          startTime: payload.startTime,
          endTime: payload.endTime,
          seconds: payload.seconds,
          source: payload.source,
        });
      }
      draft.pendingEntry = null;
    });
    setSelectedDay(payload.day);
    setOver8Warning(null);
    setManualOpen(false);
    setReviewOpen(false);
    const wasEditing = Boolean(editingEntryId);
    setEditingEntryId(null);
    notify(wasEditing ? "Time entry updated." : "Hours saved against task.");
  };

  const validateAndSubmitEntry = async (
    values: z.infer<typeof manualTimeEntrySchema>,
    source: "Timer" | "Manual"
  ) => {
    if (state.submittedWeeks.includes(weekStartKey(values.day))) {
      notify("This week has already been submitted for approval.");
      return;
    }
    const secs = secondsBetweenTimes(values.startTime, values.endTime);
    const existingDaySeconds = state.entries
      .filter((e) => e.person === CURRENT_USER && e.day === values.day && e.id !== editingEntryId)
      .reduce((sum, e) => sum + e.seconds, 0);
    const projectedTotal = existingDaySeconds + secs;

    if (projectedTotal > TARGET_SECONDS) {
      setManualOpen(false);
      setReviewOpen(false);
      setOver8Warning({
        source,
        project: values.project,
        task: values.task,
        day: values.day,
        startTime: values.startTime,
        endTime: values.endTime,
        seconds: secs,
        projectedTotalSeconds: projectedTotal,
      });
      return;
    }

    await commitEntry({
      source,
      project: values.project,
      task: values.task,
      day: values.day,
      startTime: values.startTime,
      endTime: values.endTime,
      seconds: secs,
    });
  };

  const handleSaveTask = async (values: z.infer<typeof taskSchema>) => {
    await mutation.mutateAsync((draft) => {
      if (editingTask) {
        const idx = draft.tasks.findIndex((t) => t.id === editingTask.id);
        if (idx >= 0) {
          draft.tasks[idx] = { ...draft.tasks[idx], ...values };
        }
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

  const handleCreateRecurringRows = async () => {
    if (!recurringProject || !recurringTask || !recurringWeekdays.length) {
      notify("Choose a project, task, and at least one weekday.");
      return;
    }
    const occurrences: string[] = [];
    for (let day = selectedDay; day <= recurringUntil; day = addLocalDays(day, 1)) {
      if (recurringWeekdays.includes(new Date(`${day}T12:00:00`).getDay())) occurrences.push(day);
    }
    await mutation.mutateAsync((draft) => {
      for (const day of occurrences) {
        const week = weekStartKey(day);
        if (!draft.timesheetRows.some((row) => row.week === week && row.day === day && row.project === recurringProject && row.task === recurringTask)) {
          draft.timesheetRows.push({ week, day, project: recurringProject, task: recurringTask });
        }
      }
    });
    setRecurringOpen(false);
    setPeriod("day");
    notify(`Recurring task added to ${occurrences.length} day${occurrences.length === 1 ? "" : "s"}.`);
  };

  const downloadCalendarFile = () => {
    const monthEntries = state.entries.filter((entry) => entry.person === CURRENT_USER && entry.day.startsWith(selectedDay.slice(0, 7)));
    const escapeIcs = (value: string) => value.replaceAll("\\", "\\\\").replaceAll(";", "\\;").replaceAll(",", "\\,").replaceAll("\n", "\\n");
    const events = monthEntries.map((entry) => {
      const start = `${entry.day.replaceAll("-", "")}T${entry.startTime.replace(":", "")}00`;
      const end = `${entry.day.replaceAll("-", "")}T${entry.endTime.replace(":", "")}00`;
      const project = state.projects.find((item) => item.id === entry.project)?.name ?? entry.project;
      const task = state.tasks.find((item) => item.id === entry.task)?.name ?? entry.task;
      return ["BEGIN:VEVENT", `UID:${entry.id}@opendesk.local`, `DTSTAMP:${new Date().toISOString().replaceAll("-", "").replaceAll(":", "").replace(/\.\d{3}/, "")}`, `DTSTART:${start}`, `DTEND:${end}`, `SUMMARY:${escapeIcs(`${project} — ${task}`)}`, "END:VEVENT"].join("\r\n");
    });
    const content = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OpenDesk//Time Tracking//EN", ...events, "END:VCALENDAR"].join("\r\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `opendesk-time-${selectedDay.slice(0, 7)}.ics`;
    anchor.click();
    URL.revokeObjectURL(url);
    setCalendarOpen(false);
    notify(`Calendar file created with ${monthEntries.length} time entr${monthEntries.length === 1 ? "y" : "ies"}.`);
  };

  const handleToggleTaskDone = async (task: Task) => {
    await mutation.mutateAsync((draft) => {
      const target = draft.tasks.find((t) => t.id === task.id);
      if (target) target.status = target.status === "done" ? "open" : "done";
    });
    notify(task.status === "done" ? "Task reopened." : "Task completed.");
  };

  const handleDeleteTask = async (task: Task) => {
    await mutation.mutateAsync((draft) => {
      const target = draft.tasks.find((t) => t.id === task.id);
      if (target) target.deleted = true;
    });
    notify("Task deleted.");
  };

  const watchedManualProject = manualForm.watch("project");
  const manualProjectTasks = state.tasks.filter(
    (t) => !t.deleted && t.project === (watchedManualProject || selectedProject)
  );

  return (
    <AppShell>
      <div className="grid gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#29213d]">
              Time tracking
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeTimer ? (
              <Button variant="danger" onClick={handleStopTimer}>
                <Square className="h-3.5 w-3.5" />
                Stop timer ({formatElapsedHMS(activeElapsedSeconds)})
              </Button>
            ) : null}
          </div>
        </header>

        {activeTimer ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#efdca9] bg-[#fff8e9] px-4 py-3 text-sm text-[#65491b]"
          >
            <div>
              <strong>
                {activeTimer.pausedAt
                  ? "Timer paused"
                  : localDayKey(new Date(activeTimer.start)) === today
                  ? "Timer still running"
                  : "Timer running from an earlier day"}
              </strong>
              <p className="text-xs">
                Task: {state.tasks.find((t) => t.id === activeTimer.task)?.name} ·{" "}
                {formatElapsedHMS(activeElapsedSeconds)} elapsed
              </p>
            </div>
            <Button size="sm" onClick={handleStopTimer}>
              Stop & review
            </Button>
          </div>
        ) : null}

        {pendingEntry ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#efdca9] bg-[#fff8e9] px-4 py-3 text-sm text-[#65491b]"
          >
            <div>
              <strong>Time entry needs review</strong>
              <p className="text-xs">
                Confirm or correct the recorded duration ({formatDurationHours(pendingEntry.seconds)}
                ) before saving.
              </p>
            </div>
            <Button size="sm" onClick={() => openReviewModal(pendingEntry)}>
              Review entry
            </Button>
          </div>
        ) : null}

        {!assignedProjects.length ? (
          <Card>
            <CardContent className="p-8 text-center">
              <h2 className="text-lg font-bold text-[#29213d]">No assigned projects available</h2>
              <p className="mt-1 text-sm text-[#625878]">
                Create or open an authorized project first before logging time.
              </p>
              <Button asChild className="mt-4">
                <Link href="/projects">Go to Projects & tasks</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg bg-[#f0edf8] p-1" role="group" aria-label="Time entry view">
                {(["day", "week", "month"] as const).map((mode) => <Button key={mode} size="sm" variant={period === mode ? "default" : "ghost"} aria-pressed={period === mode} onClick={() => setPeriod(mode)}>{mode === "day" ? "Day" : mode === "week" ? "Week" : "Calendar"}</Button>)}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <span className="mr-1 text-xs font-medium text-[#625878]" aria-live="polite">
                  {period === "week" ? `This week: ${new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(`${weekStartKey(selectedDay)}T12:00:00`))} – ${new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${addLocalDays(weekStartKey(selectedDay), 6)}T12:00:00`))}` : period === "month" ? `${new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(`${calendarRange.from}T12:00:00`))} – ${new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${calendarRange.to}T12:00:00`))}` : null}
                </span>
                {period === "month" ? <div className="flex items-center gap-1">
                  <label className="sr-only" htmlFor="calendar-range-from">From</label><Input id="calendar-range-from" aria-label="From date" type="date" value={calendarRange.from} max={calendarRange.to} onChange={(event) => { const from = event.target.value; setCalendarRange((range) => ({ from, to: range.to < from ? from : range.to })); setSelectedDay(from); }} className="w-36" />
                  <span className="text-xs text-[#625878]">to</span>
                  <label className="sr-only" htmlFor="calendar-range-to">To</label><Input id="calendar-range-to" aria-label="To date" type="date" value={calendarRange.to} min={calendarRange.from} onChange={(event) => { const to = event.target.value; setCalendarRange((range) => ({ from: range.from > to ? to : range.from, to })); }} className="w-36" />
                </div> : <Input aria-label="Selected date" type="date" value={selectedDay} onChange={(event) => setSelectedDay(event.target.value)} className="w-40" />}
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="secondary" aria-label="Previous period" onClick={() => { if (period === "month") { setCalendarRange((range) => ({ from: addLocalMonths(range.from, -1), to: addLocalMonths(range.to, -1) })); setSelectedDay((day) => addLocalMonths(day, -1)); } else setSelectedDay(period === "day" ? addLocalDays(selectedDay, -1) : addLocalDays(selectedDay, -7)); }}>‹</Button>
                  <Button size="sm" variant="secondary" onClick={() => { setSelectedDay(today); if (period === "month") setCalendarRange({ from: `${today.slice(0, 7)}-01`, to: monthEndKey(today) }); }}>Today</Button>
                  <Button size="sm" variant="secondary" aria-label="Next period" onClick={() => { if (period === "month") { setCalendarRange((range) => ({ from: addLocalMonths(range.from, 1), to: addLocalMonths(range.to, 1) })); setSelectedDay((day) => addLocalMonths(day, 1)); } else setSelectedDay(period === "day" ? addLocalDays(selectedDay, 1) : addLocalDays(selectedDay, 7)); }}>›</Button>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setRecurringOpen(true)} title="Add a task to repeat on selected weekdays"><Repeat2 className="h-4 w-4" /> Recurring tasks</Button>
                <Button size="sm" variant="secondary" onClick={() => setCalendarOpen(true)}><CalendarDays className="h-4 w-4" /> Connect to Calendar</Button>
              </div>
            </div>
            {period === "day" ? <Card className="bg-gradient-to-br from-[#faf8ff] to-[#f1ebff]">
              <CardContent className="grid gap-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="font-semibold text-[#29213d]">{selectedDay === today ? "Work logged today" : `Work logged on ${selectedDay}`}</h2><p className="mt-0.5 text-xs text-[#625878]">8-hour daily target · {missingSeconds > 0 ? `${formatDurationHours(missingSeconds)} missing` : over8Hours ? "Over 8h target" : "Daily target met"}</p></div>
                  <Badge variant={missingSeconds > 0 ? "warning" : over8Hours ? "default" : "success"}>{missingSeconds > 0 ? "Hours missing" : over8Hours ? "Over 8h" : "Daily target met"}</Badge>
                  <strong className="text-2xl font-bold text-[#29213d]">{formatDurationHours(dayTotalSeconds)}</strong>
                </div>
                <div role="progressbar" aria-label="Daily time target" aria-valuemin={0} aria-valuemax={480} aria-valuenow={Math.min(480, Math.floor(dayTotalSeconds / 60))} className="h-2.5 w-full overflow-hidden rounded-full bg-[#e3d9fb]"><div className="h-full rounded-full bg-[#613ae5] transition-all" style={{ width: `${Math.min(100, dayTotalSeconds / TARGET_SECONDS * 100)}%` }} /></div>
                {missingSeconds > 0 ? <div className="flex flex-wrap items-center gap-2 text-xs"><span className="font-medium text-[#7c5610]">Missing {formatDurationHours(missingSeconds)} for {selectedDay}.</span><Button size="sm" variant="secondary" onClick={openManualModal}>Log more time</Button><Button asChild size="sm" variant="secondary"><Link href={`/leave?day=${selectedDay}`}>Request leave if applicable</Link></Button></div> : null}
              </CardContent>
            </Card> : null}
            <TimesheetView
                period={period}
                selectedDay={selectedDay}
                dateRange={calendarRange}
                entries={state.entries.filter((entry) => entry.person === CURRENT_USER)}
                rows={state.timesheetRows}
                projects={assignedProjects}
                tasks={state.tasks.filter((task) => !task.deleted)}
                submittedWeeks={state.submittedWeeks}
                activeTimer={activeTimer}
                onSelectDay={(day) => { setSelectedDay(day); if (period === "month") setPeriod("day"); }}
                onAddTime={openManualFor}
                onAddRow={() => openManualFor("", "", selectedDay)}
                onEditEntry={openEditEntry}
                onStartTimer={(taskId) => {
                  const task = state.tasks.find((item) => item.id === taskId && !item.deleted);
                  if (task) void handleToggleTimer(task);
                }}
                onCopyPreviousDay={handleCopyPreviousDay}
                onSubmitWeek={handleSubmitWeek}
              />
          </>
        )}
      </div>

      <Dialog open={recurringOpen} onOpenChange={setRecurringOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Recurring time rows</DialogTitle>
            <DialogDescription>Add a repeating project and task to selected weekdays. These are planned rows; hours are only recorded when you track them.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Field label="Project">
              <Select value={recurringProject} onChange={(event) => { setRecurringProject(event.target.value); setRecurringTask(""); }}>
                {assignedProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </Select>
            </Field>
            <Field label="Task">
              <Select value={recurringTask} onChange={(event) => setRecurringTask(event.target.value)}>
                <option value="">Select a task</option>
                {state.tasks.filter((task) => !task.deleted && task.project === recurringProject).map((task) => <option key={task.id} value={task.id}>{task.name}</option>)}
              </Select>
            </Field>
            <Field label="Repeat on">
              <div className="flex flex-wrap gap-2">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, day) => <label key={label} className="flex items-center gap-1.5 rounded-lg border border-[#e7e1f7] px-2.5 py-2 text-sm"><input type="checkbox" checked={recurringWeekdays.includes(day)} onChange={(event) => setRecurringWeekdays((current) => event.target.checked ? [...current, day].sort() : current.filter((item) => item !== day))} />{label}</label>)}</div>
            </Field>
            <Field label="Repeat through">
              <Input aria-label="Repeat through" type="date" min={selectedDay} value={recurringUntil} onChange={(event) => setRecurringUntil(event.target.value)} />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setRecurringOpen(false)}>Cancel</Button>
            <Button type="button" onClick={() => void handleCreateRecurringRows()}>Add recurring rows</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={calendarOpen} onOpenChange={setCalendarOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connect to Calendar</DialogTitle>
            <DialogDescription>Export this month’s tracked time as an .ics calendar file, then import it into Google Calendar, Apple Calendar, or Outlook.</DialogDescription>
          </DialogHeader>
          <div className="rounded-lg bg-[#f7f6fb] p-4 text-sm text-[#625878]">{state.entries.filter((entry) => entry.person === CURRENT_USER && entry.day.startsWith(selectedDay.slice(0, 7))).length} time entries for {selectedDay.slice(0, 7)} will be included. This local demo exports a file and does not sign in to or sync with an external calendar.</div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setCalendarOpen(false)}>Cancel</Button>
            <Button type="button" onClick={downloadCalendarFile}>Download .ics</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent>
          <form
            onSubmit={manualForm.handleSubmit((vals) => validateAndSubmitEntry(vals, "Manual"))}
            className="grid gap-3.5"
            noValidate
          >
            <DialogHeader>
              <DialogTitle>{editingEntryId ? "Edit time entry" : "Log time manually"}</DialogTitle>
              <DialogDescription>
                {editingEntryId ? "Update this entry's task, date, and start / end time." : "Confirm task, date, and start / end time."}
              </DialogDescription>
            </DialogHeader>
            <Field label="Project" error={manualForm.formState.errors.project?.message}>
              <Select {...manualForm.register("project")}>
                {assignedProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Task" error={manualForm.formState.errors.task?.message}>
              <Select {...manualForm.register("task")}>
                {manualProjectTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Date" error={manualForm.formState.errors.day?.message}>
              <Input type="date" {...manualForm.register("day")} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Start time" error={manualForm.formState.errors.startTime?.message}>
                <Input type="time" {...manualForm.register("startTime")} />
              </Field>
              <Field label="End time" error={manualForm.formState.errors.endTime?.message}>
                <Input type="time" {...manualForm.register("endTime")} />
              </Field>
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => { setManualOpen(false); setEditingEntryId(null); }}>
                Cancel
              </Button>
              <Button type="submit">{editingEntryId ? "Save changes" : "Submit entry"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Review Recorded Timer Entry Modal */}
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent>
          <form
            onSubmit={reviewForm.handleSubmit((vals) => validateAndSubmitEntry(vals, "Timer"))}
            className="grid gap-3.5"
            noValidate
          >
            <DialogHeader>
              <DialogTitle>Review recorded time</DialogTitle>
              <DialogDescription>
                Verify the task, date, and start/end time before saving.
              </DialogDescription>
            </DialogHeader>
            <Field label="Date" error={reviewForm.formState.errors.day?.message}>
              <Input type="date" {...reviewForm.register("day")} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Start time" error={reviewForm.formState.errors.startTime?.message}>
                <Input type="time" {...reviewForm.register("startTime")} />
              </Field>
              <Field label="End time" error={reviewForm.formState.errors.endTime?.message}>
                <Input type="time" {...reviewForm.register("endTime")} />
              </Field>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="danger"
                onClick={async () => {
                  await mutation.mutateAsync((draft) => {
                    draft.pendingEntry = null;
                  });
                  setReviewOpen(false);
                  notify("Pending entry discarded.");
                }}
              >
                Discard
              </Button>
              <Button type="submit">Save hours</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Over 8h Warning Modal */}
      <Dialog open={Boolean(over8Warning)} onOpenChange={(o) => !o && setOver8Warning(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Over-8h daily total warning</DialogTitle>
            <DialogDescription>
              Saving this entry ({formatDurationHours(over8Warning?.seconds ?? 0)}) brings your total
              on {over8Warning?.day} to{" "}
              <strong>{formatDurationHours(over8Warning?.projectedTotalSeconds ?? 0)}</strong> (over
              8h). Is the duration accurate?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => {
                if (!over8Warning) return;
                const copy = over8Warning;
                setOver8Warning(null);
                manualForm.reset({
                  project: copy.project,
                  task: copy.task,
                  day: copy.day,
                  startTime: copy.startTime,
                  endTime: copy.endTime,
                });
                setManualOpen(true);
              }}
            >
              No — Correct entry
            </Button>
            <Button
              onClick={() => {
                if (over8Warning) commitEntry(over8Warning);
              }}
            >
              Yes — Save hours
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Task / Sub-task Modal */}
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
              <Field label="Parent task (optional for sub-task)">
                <Select {...taskForm.register("parent")}>
                  <option value="">None (top-level task)</option>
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
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Priority">
                <Select {...taskForm.register("priority")}>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </Select>
              </Field>
              <Field label="Estimate (h)" error={taskForm.formState.errors.estimate?.message as string}>
                <Input type="number" {...taskForm.register("estimate")} />
              </Field>
              <Field label="Label" error={taskForm.formState.errors.label?.message as string}>
                <Input {...taskForm.register("label")} />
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

export default function TimePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#625878]">Loading time tracking...</div>}>
      <TimeTrackingContent />
    </Suspense>
  );
}
