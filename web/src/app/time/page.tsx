"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Pause, Play, Square } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { TimesheetView } from "@/components/time/timesheet-view";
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
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { PageLoadingSkeleton } from "@/components/ui/page-skeleton";
import { useAppMutation, useAppState } from "@/lib/queries";
import { manualTimeEntrySchema, taskSchema } from "@/lib/schemas";
import type { RecurrenceOption, Task, TimeEntry, TimesheetRow } from "@/lib/types";
import {
  formatDateDMY,
  formatDecimalHours,
  uid,
} from "@/lib/utils";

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
  if (Number.isNaN(sh) || Number.isNaN(sm) || Number.isNaN(eh) || Number.isNaN(em)) return 0;
  return Math.max(0, (eh * 60 + em - (sh * 60 + sm)) * 60);
}

function addMinutesToClock(
  startTime: string,
  totalMinutes: number
): { startTime: string; endTime: string } {
  const [sh, sm] = startTime.split(":").map(Number);
  const safeStart = Number.isNaN(sh) || Number.isNaN(sm) ? 9 * 60 : sh * 60 + sm;
  const clampedMins = Math.max(1, Math.min(23 * 60 + 59, totalMinutes));
  let startMins = safeStart;
  let endMins = startMins + clampedMins;
  if (endMins > 23 * 60 + 59) {
    endMins = 23 * 60 + 59;
    startMins = Math.max(0, endMins - clampedMins);
  }
  const fmt = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return { startTime: fmt(startMins), endTime: fmt(endMins) };
}

function formatElapsedHMS(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = String(Math.floor(s / 3600)).padStart(2, "0");
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const sec = String(s % 60).padStart(2, "0");
  return `${h}:${m}:${sec}`;
}

function formatToolbarDayLabel(day: string, today: string): string {
  const date = new Date(`${day}T12:00:00`);
  if (Number.isNaN(date.getTime())) return day;
  const weekday = new Intl.DateTimeFormat("en", { weekday: "long" }).format(date);
  const dd = String(date.getDate()).padStart(2, "0");
  const month = new Intl.DateTimeFormat("en", { month: "short" }).format(date);
  const formatted = `${weekday}, ${dd} ${month}`;
  return day === today ? `Today ${formatted}` : formatted;
}

function GoogleCalendarIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      fill="none"
    >
      <path d="M18 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h9l5-5V6a2 2 0 0 0-2-2Z" fill="#fff" />
      <path d="M6 3a3 3 0 0 0-3 3v3h4V7h10V3H6Z" fill="#4285F4" />
      <path d="M17 3v4h4V6a3 3 0 0 0-3-3h-1Z" fill="#1967D2" />
      <path d="M3 9v9a3 3 0 0 0 3 3h3v-4H7V9H3Z" fill="#FBBC04" />
      <path d="M9 21h6l2-4H9v4Z" fill="#34A853" />
      <path d="M17 9v6h4V9h-4Z" fill="#34A853" />
      <path d="M15 21l6-6h-4v4l-2 2Z" fill="#EA4335" />
      <text
        x="12"
        y="15.2"
        textAnchor="middle"
        fontSize="7.5"
        fontWeight="700"
        fontFamily="system-ui, -apple-system, sans-serif"
        fill="#1A73E8"
      >
        31
      </text>
    </svg>
  );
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
  const [selectedTaskId, setSelectedTaskId] = useState<string>("");
  const [selectedDay, setSelectedDay] = useState<string>(today);
  const [period, setPeriod] = useState<"day" | "week" | "month">("day");
  const [calendarRange, setCalendarRange] = useState(() => ({
    from: `${today.slice(0, 7)}-01`,
    to: monthEndKey(today),
  }));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [recurringProject, setRecurringProject] = useState(assignedProjects[0]?.id ?? "");
  const [recurringTask, setRecurringTask] = useState("");
  const [recurringUntil, setRecurringUntil] = useState(() => addLocalDays(today, 28));
  const [recurringWeekdays, setRecurringWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [manualRecurrenceDays, setManualRecurrenceDays] = useState<number[]>([]);
  const [changeDateTarget, setChangeDateTarget] = useState<
    { kind: "entry"; entry: TimeEntry } | { kind: "row"; row: TimesheetRow } | null
  >(null);
  const [changeDateValue, setChangeDateValue] = useState<string>(today);
  const [deleteConfirmEntry, setDeleteConfirmEntry] = useState<TimeEntry | null>(null);
  const [deleteConfirmRow, setDeleteConfirmRow] = useState<TimesheetRow | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const [timerConflictAlert, setTimerConflictAlert] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{
    kind: "saved" | "discarded";
    message: string;
    badge: string;
  } | null>(null);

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
    existingDaySeconds: number;
    projectedTotalSeconds: number;
    notes?: string;
    recurrence?: RecurrenceOption;
    recurrenceDays?: number[];
    recurrenceUntil?: string;
  } | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  useEffect(() => {
    if (!selectedProject && assignedProjects.length) {
      setSelectedProject(assignedProjects[0].id);
    }
  }, [assignedProjects, selectedProject]);

  useEffect(() => {
    if (!recurringProject && assignedProjects.length) {
      setRecurringProject(assignedProjects[0].id);
    }
  }, [assignedProjects, recurringProject]);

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

  const openProjectTasks = useMemo(
    () => projectTasks.filter((t) => t.status === "open"),
    [projectTasks]
  );

  const activeSelectedTask = useMemo(() => {
    if (selectedTaskId && projectTasks.some((t) => t.id === selectedTaskId)) {
      return projectTasks.find((t) => t.id === selectedTaskId) ?? null;
    }
    return openProjectTasks[0] ?? projectTasks[0] ?? null;
  }, [openProjectTasks, projectTasks, selectedTaskId]);

  const manualForm = useForm<z.infer<typeof manualTimeEntrySchema>>({
    resolver: zodResolver(manualTimeEntrySchema),
    defaultValues: {
      project: selectedProject,
      task: openProjectTasks[0]?.id ?? projectTasks[0]?.id ?? "",
      day: selectedDay,
      startTime: "09:00",
      endTime: "12:00",
      notes: "",
      recurrence: "none",
      recurrenceUntil: addLocalDays(today, 28),
    },
  });

  const reviewForm = useForm<z.infer<typeof manualTimeEntrySchema>>({
    resolver: zodResolver(manualTimeEntrySchema),
  });

  const taskForm = useForm({
    resolver: zodResolver(taskSchema),
  });

  const openManualFor = (project: string, task: string, day: string) => {
    const targetProject = project || selectedProject || assignedProjects[0]?.id || "";
    const choices = state.tasks.filter((item) => !item.deleted && item.project === targetProject);
    const targetTask =
      task || choices.find((item) => item.status === "open")?.id || choices[0]?.id || "";
    if (!targetProject) {
      notify("Select an assigned project before logging time.");
      return;
    }
    setEditingEntryId(null);
    setSelectedProject(targetProject);
    if (targetTask) setSelectedTaskId(targetTask);
    setSelectedDay(day);
    setManualRecurrenceDays([new Date(`${day}T12:00:00`).getDay()]);
    manualForm.reset({
      project: targetProject,
      task: targetTask,
      day,
      startTime: "09:00",
      endTime: "12:00",
      notes: "",
      recurrence: "none",
      recurrenceUntil: addLocalDays(day, 28),
    });
    setManualOpen(true);
  };

  const openEditEntry = (entry: TimeEntry) => {
    setSelectedProject(entry.project);
    setSelectedTaskId(entry.task);
    setSelectedDay(entry.day);
    setEditingEntryId(entry.id);
    const defaultWeekday = new Date(`${entry.day}T12:00:00`).getDay();
    setManualRecurrenceDays(
      entry.recurrenceDays?.length ? entry.recurrenceDays : [defaultWeekday]
    );
    manualForm.reset({
      project: entry.project,
      task: entry.task,
      day: entry.day,
      startTime: entry.startTime,
      endTime: entry.endTime,
      notes: entry.notes ?? "",
      recurrence: entry.recurrence ?? "none",
      recurrenceUntil: entry.recurrenceUntil ?? addLocalDays(entry.day, 28),
    });
    setManualOpen(true);
  };

  const handleCopyPreviousDay = async (day: string, week: string) => {
    const previousDay = addLocalDays(day, -1);
    const source = [
      ...state.entries.filter((entry) => entry.person === CURRENT_USER && entry.day === previousDay),
      ...state.timesheetRows.filter((row) => row.day === previousDay),
    ];
    const existing = new Set([
      ...state.entries
        .filter(
          (entry) =>
            entry.person === CURRENT_USER && entry.day >= week && entry.day <= addLocalDays(week, 6)
        )
        .map((entry) => `${entry.project}:${entry.task}`),
      ...state.timesheetRows
        .filter((row) => row.week === week)
        .map((row) => `${row.project}:${row.task}`),
    ]);
    const additions = [...new Map(source.map((row) => [`${row.project}:${row.task}`, row])).entries()]
      .filter(([key]) => !existing.has(key))
      .map(([, row]) => ({ week, day, project: row.project, task: row.task }));
    if (!additions.length) {
      notify("No new project/task rows to copy from the previous day.");
      return;
    }
    await mutation.mutateAsync((draft) => {
      draft.timesheetRows.push(...additions);
    });
    notify(
      `Copied ${additions.length} project/task ${
        additions.length === 1 ? "row" : "rows"
      }. Add time separately.`
    );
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
    if (pendingEntry) {
      setTimerConflictAlert("Review or save your pending time entry before starting a new timer.");
      notify("Review or save your pending time entry first.");
      return;
    }
    if (activeTimer && activeTimer.task !== task.id) {
      setTimerConflictAlert("A timer is already running. Stop or pause it first.");
      notify("A timer is already running. Stop or pause it first.");
      return;
    }
    setTimerConflictAlert(null);
    setStatusFeedback(null);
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
    setTimerConflictAlert(null);
    const end = activeTimer.pausedAt ?? Date.now();
    const secs = Math.max(
      60,
      Math.round((end - activeTimer.start - activeTimer.pausedMs) / 1000)
    );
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
    notes?: string;
    recurrence?: RecurrenceOption;
    recurrenceDays?: number[];
    recurrenceUntil?: string;
  }) => {
    const recurrence = payload.recurrence ?? "none";
    const recurrenceUntil =
      recurrence !== "none" ? payload.recurrenceUntil || addLocalDays(payload.day, 28) : undefined;
    const recurrenceDays = recurrence === "custom" ? payload.recurrenceDays : undefined;

    await mutation.mutateAsync((draft) => {
      const existing = editingEntryId
        ? draft.entries.find((entry) => entry.id === editingEntryId)
        : null;
      if (existing) {
        Object.assign(existing, {
          day: payload.day,
          project: payload.project,
          task: payload.task,
          startTime: payload.startTime,
          endTime: payload.endTime,
          seconds: payload.seconds,
          notes: payload.notes || undefined,
          recurrence,
          recurrenceDays,
          recurrenceUntil,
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
          notes: payload.notes || undefined,
          recurrence,
          recurrenceDays,
          recurrenceUntil,
        });
      }

      if (recurrence !== "none" && recurrenceUntil) {
        const baseWeekday = new Date(`${payload.day}T12:00:00`).getDay();
        const allowedWeekdays =
          recurrence === "daily"
            ? [0, 1, 2, 3, 4, 5, 6]
            : recurrence === "weekly"
            ? [baseWeekday]
            : recurrenceDays?.length
            ? recurrenceDays
            : [baseWeekday];
        for (let occ = addLocalDays(payload.day, 1); occ <= recurrenceUntil; occ = addLocalDays(occ, 1)) {
          if (!allowedWeekdays.includes(new Date(`${occ}T12:00:00`).getDay())) continue;
          const week = weekStartKey(occ);
          if (
            !draft.timesheetRows.some(
              (row) =>
                row.week === week &&
                row.day === occ &&
                row.project === payload.project &&
                row.task === payload.task
            )
          ) {
            draft.timesheetRows.push({
              week,
              day: occ,
              project: payload.project,
              task: payload.task,
            });
          }
        }
      }
      draft.pendingEntry = null;
    });
    setSelectedDay(payload.day);
    setOver8Warning(null);
    setManualOpen(false);
    setReviewOpen(false);
    const wasEditing = Boolean(editingEntryId);
    setEditingEntryId(null);
    const msg = wasEditing ? "Time entry updated." : "Hours saved against task.";
    setStatusFeedback({
      kind: "saved",
      message: msg,
      badge: "SAVED TO LOCAL STORE",
    });
    notify(msg);
  };

  const validateAndSubmitEntry = async (
    values: z.infer<typeof manualTimeEntrySchema>,
    source: "Timer" | "Manual"
  ) => {
    const secs = secondsBetweenTimes(values.startTime, values.endTime);
    const existingDaySeconds = state.entries
      .filter((e) => e.person === CURRENT_USER && e.day === values.day && e.id !== editingEntryId)
      .reduce((sum, e) => sum + e.seconds, 0);
    const projectedTotal = existingDaySeconds + secs;
    const recurrence = (values.recurrence ?? "none") as RecurrenceOption;
    const recurrenceDays = recurrence === "custom" ? manualRecurrenceDays : undefined;
    const recurrenceUntil =
      recurrence !== "none" ? values.recurrenceUntil || addLocalDays(values.day, 28) : undefined;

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
        existingDaySeconds,
        projectedTotalSeconds: projectedTotal,
        notes: values.notes,
        recurrence,
        recurrenceDays,
        recurrenceUntil,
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
      notes: values.notes,
      recurrence,
      recurrenceDays,
      recurrenceUntil,
    });
  };

  const handleSaveTask = async (values: z.infer<typeof taskSchema>) => {
    let createdId = "";
    await mutation.mutateAsync((draft) => {
      if (editingTask) {
        const idx = draft.tasks.findIndex((t) => t.id === editingTask.id);
        if (idx >= 0) {
          draft.tasks[idx] = { ...draft.tasks[idx], ...values };
        }
      } else {
        createdId = `task-${uid().slice(0, 8)}`;
        draft.tasks.unshift({
          id: createdId,
          status: "open",
          ...values,
        });
      }
    });
    if (createdId) setSelectedTaskId(createdId);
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
        if (
          !draft.timesheetRows.some(
            (row) =>
              row.week === week &&
              row.day === day &&
              row.project === recurringProject &&
              row.task === recurringTask
          )
        ) {
          draft.timesheetRows.push({
            week,
            day,
            project: recurringProject,
            task: recurringTask,
          });
        }
      }
    });
    setRecurringOpen(false);
    setPeriod("day");
    notify(
      `Recurring task added to ${occurrences.length} day${occurrences.length === 1 ? "" : "s"}.`
    );
  };

  const monthEntriesForIcs = useMemo(
    () =>
      state.entries.filter(
        (entry) =>
          entry.person === CURRENT_USER && entry.day.startsWith(selectedDay.slice(0, 7))
      ),
    [state.entries, selectedDay]
  );

  const downloadCalendarFile = () => {
    const escapeIcs = (value: string) =>
      value
        .replaceAll("\\", "\\\\")
        .replaceAll(";", "\\;")
        .replaceAll(",", "\\,")
        .replaceAll("\n", "\\n");
    const events = monthEntriesForIcs.map((entry) => {
      const start = `${entry.day.replaceAll("-", "")}T${entry.startTime.replace(":", "")}00`;
      const end = `${entry.day.replaceAll("-", "")}T${entry.endTime.replace(":", "")}00`;
      const project = state.projects.find((item) => item.id === entry.project)?.name ?? entry.project;
      const task = state.tasks.find((item) => item.id === entry.task)?.name ?? entry.task;
      return [
        "BEGIN:VEVENT",
        `UID:${entry.id}@opendesk.local`,
        `DTSTAMP:${new Date()
          .toISOString()
          .replaceAll("-", "")
          .replaceAll(":", "")
          .replace(/\.\d{3}/, "")}`,
        `DTSTART:${start}`,
        `DTEND:${end}`,
        `SUMMARY:${escapeIcs(`${project} — ${task}`)}`,
        "END:VEVENT",
      ].join("\r\n");
    });
    const content = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//OpenDesk//Time Tracking//EN",
      ...events,
      "END:VCALENDAR",
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `opendesk-time-${selectedDay.slice(0, 7)}.ics`;
    anchor.click();
    URL.revokeObjectURL(url);
    setCalendarOpen(false);
    notify(
      `Calendar file created with ${monthEntriesForIcs.length} time entr${
        monthEntriesForIcs.length === 1 ? "y" : "ies"
      }.`
    );
  };

  const watchedManualProject = manualForm.watch("project");
  const watchedManualTask = manualForm.watch("task");
  const watchedManualDay = manualForm.watch("day");
  const watchedManualRecurrence = (manualForm.watch("recurrence") || "none") as RecurrenceOption;
  const manualStart = manualForm.watch("startTime");
  const manualEnd = manualForm.watch("endTime");
  const manualPreviewSecs = secondsBetweenTimes(manualStart || "", manualEnd || "");
  const manualSpendHours = Math.floor(manualPreviewSecs / 3600);
  const manualSpendMinutes = Math.floor((manualPreviewSecs % 3600) / 60);

  const reviewStart = reviewForm.watch("startTime");
  const reviewEnd = reviewForm.watch("endTime");
  const reviewPreviewSecs = secondsBetweenTimes(reviewStart || "", reviewEnd || "");
  const reviewProjectVal = reviewForm.watch("project") || pendingEntry?.project || "";
  const reviewTaskVal = reviewForm.watch("task") || pendingEntry?.task || "";

  const activeTimerProjectName =
    state.projects.find((p) => p.id === activeTimer?.project)?.name ?? activeTimer?.project ?? "";
  const activeTimerTaskName =
    state.tasks.find((t) => t.id === activeTimer?.task)?.name ?? activeTimer?.task ?? "";

  const selectedTaskIsRunning = Boolean(
    activeTimer && activeSelectedTask && activeTimer.task === activeSelectedTask.id
  );

  return (
    <>
      <div className="grid gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#29213d]">Time tracking</h1>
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

        {timerConflictAlert ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f1c4cc] bg-[#fff5f6] px-4 py-3 text-sm text-[#9f2338]"
          >
            <span className="font-bold">Alert: {timerConflictAlert}</span>
            <div className="flex items-center gap-2">
              <Badge variant="danger">SINGLE ACTIVE TIMER RULE</Badge>
              <Button size="sm" variant="ghost" onClick={() => setTimerConflictAlert(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        ) : null}

        {statusFeedback ? (
          <div
            role="status"
            className={
              statusFeedback.kind === "saved"
                ? "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b5e4c9] bg-[#e7f8ef] px-4 py-3 text-sm text-[#176b41]"
                : "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d4c8f8] bg-[#faf8ff] px-4 py-3 text-sm text-[#4c2cc7]"
            }
          >
            <span className="font-semibold">{statusFeedback.message}</span>
            <div className="flex items-center gap-2">
              <Badge variant={statusFeedback.kind === "saved" ? "success" : "default"}>
                {statusFeedback.badge}
              </Badge>
              <Button size="sm" variant="ghost" onClick={() => setStatusFeedback(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        ) : null}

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
              <p className="font-mono text-xs">
                Task: {activeTimerTaskName} · {formatElapsedHMS(activeElapsedSeconds)} elapsed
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
                Confirm or correct the recorded duration (
                {formatDecimalHours(pendingEntry.seconds)}) before starting another task.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => openReviewModal(pendingEntry)}>
              Review entry
            </Button>
          </div>
        ) : null}

        {!assignedProjects.length ? (
          <Card>
            <CardContent className="grid justify-items-center gap-3 p-10 text-center">
              <Badge variant="warning">0 ASSIGNED PROJECTS</Badge>
              <h2 className="text-xl font-bold text-[#29213d]">No assigned projects available</h2>
              <p className="text-sm text-[#625878]">
                Create or open an authorized project first before logging time.
              </p>
              <Button asChild className="mt-2">
                <Link href="/projects">Go to Projects & tasks</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* 02C-02 · Select assigned project & task */}
            <Card>
              <CardContent className="grid gap-3.5 p-5">
                <h2 className="text-base font-bold text-[#29213d]">
                  Select assigned project & task
                </h2>
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-56 flex-1">
                    <Field label={`Assigned Project (${assignedProjects.length})`}>
                      <Select
                        aria-label="Assigned Project"
                        value={selectedProject}
                        onChange={(e) => {
                          setSelectedProject(e.target.value);
                          setSelectedTaskId("");
                        }}
                      >
                        {assignedProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} · {p.department}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                  <div className="min-w-56 flex-1">
                    <Field label="Open Task">
                      <Select
                        aria-label="Open Task"
                        value={activeSelectedTask?.id ?? ""}
                        onChange={(e) => setSelectedTaskId(e.target.value)}
                      >
                        {openProjectTasks.length ? (
                          openProjectTasks.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.estimate}h est.)
                            </option>
                          ))
                        ) : (
                          <option value="">No open tasks in project</option>
                        )}
                      </Select>
                    </Field>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      disabled={!activeSelectedTask || activeSelectedTask.status !== "open"}
                      onClick={() => activeSelectedTask && void handleToggleTimer(activeSelectedTask)}
                    >
                      {selectedTaskIsRunning ? (
                        activeTimer?.pausedAt ? (
                          <>
                            <Play className="h-3.5 w-3.5" />
                            Resume timer
                          </>
                        ) : (
                          <>
                            <Pause className="h-3.5 w-3.5" />
                            Pause timer
                          </>
                        )
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          Start timer
                        </>
                      )}
                    </Button>
                    <Button variant="secondary" onClick={() => openTaskModal()}>
                      New task
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* View mode & date toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="inline-flex rounded-lg bg-[#f0edf8] p-1"
                role="group"
                aria-label="Time entry view"
              >
                {(["day", "week", "month"] as const).map((mode) => (
                  <Button
                    key={mode}
                    size="sm"
                    variant={period === mode ? "default" : "ghost"}
                    aria-pressed={period === mode}
                    onClick={() => setPeriod(mode)}
                  >
                    {mode === "day" ? "Day" : mode === "week" ? "Week" : "Calendar"}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {period !== "day" ? (
                  <span className="mr-1 text-xs font-medium text-[#625878]" aria-live="polite">
                    {period === "week"
                      ? `This week: ${formatDateDMY(weekStartKey(selectedDay))} – ${formatDateDMY(
                          addLocalDays(weekStartKey(selectedDay), 6)
                        )}`
                      : `${formatDateDMY(calendarRange.from)} – ${formatDateDMY(calendarRange.to)}`}
                  </span>
                ) : null}
                {period === "month" ? (
                  <div className="flex items-center gap-1">
                    <label className="sr-only" htmlFor="calendar-range-from">
                      From
                    </label>
                    <Input
                      id="calendar-range-from"
                      aria-label="From date"
                      type="date"
                      value={calendarRange.from}
                      max={calendarRange.to}
                      onChange={(event) => {
                        const from = event.target.value;
                        setCalendarRange((range) => ({
                          from,
                          to: range.to < from ? from : range.to,
                        }));
                        setSelectedDay(from);
                      }}
                      className="w-36"
                    />
                    <span className="text-xs text-[#625878]">to</span>
                    <label className="sr-only" htmlFor="calendar-range-to">
                      To
                    </label>
                    <Input
                      id="calendar-range-to"
                      aria-label="To date"
                      type="date"
                      value={calendarRange.to}
                      min={calendarRange.from}
                      onChange={(event) => {
                        const to = event.target.value;
                        setCalendarRange((range) => ({
                          from: range.from > to ? to : range.from,
                          to,
                        }));
                      }}
                      className="w-36"
                    />
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg border border-[#e7e1f7] bg-[#faf8ff] px-3 py-1.5 text-xs font-semibold text-[#29213d]">
                      {formatToolbarDayLabel(selectedDay, today)}
                    </span>
                    <Input
                      aria-label="Selected date"
                      type="date"
                      value={selectedDay}
                      onChange={(event) => {
                        if (event.target.value) setSelectedDay(event.target.value);
                      }}
                      className="w-40"
                    />
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label="Previous period"
                    onClick={() => {
                      if (period === "month") {
                        setCalendarRange((range) => ({
                          from: addLocalMonths(range.from, -1),
                          to: addLocalMonths(range.to, -1),
                        }));
                        setSelectedDay((day) => addLocalMonths(day, -1));
                      } else {
                        setSelectedDay(
                          period === "day"
                            ? addLocalDays(selectedDay, -1)
                            : addLocalDays(selectedDay, -7)
                        );
                      }
                    }}
                  >
                    ‹
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSelectedDay(today);
                      if (period === "month") {
                        setCalendarRange({ from: `${today.slice(0, 7)}-01`, to: monthEndKey(today) });
                      }
                    }}
                  >
                    Today
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label="Next period"
                    onClick={() => {
                      if (period === "month") {
                        setCalendarRange((range) => ({
                          from: addLocalMonths(range.from, 1),
                          to: addLocalMonths(range.to, 1),
                        }));
                        setSelectedDay((day) => addLocalMonths(day, 1));
                      } else {
                        setSelectedDay(
                          period === "day"
                            ? addLocalDays(selectedDay, 1)
                            : addLocalDays(selectedDay, 7)
                        );
                      }
                    }}
                  >
                    ›
                  </Button>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={
                    selectedDay === today &&
                    (period !== "month" || calendarRange.from === `${today.slice(0, 7)}-01`)
                  }
                  onClick={() => {
                    setSelectedDay(today);
                    if (period === "month") {
                      setCalendarRange({ from: `${today.slice(0, 7)}-01`, to: monthEndKey(today) });
                    }
                  }}
                >
                  Return to today
                </Button>
                {period === "month" ? (
                  <Button size="sm" variant="secondary" onClick={() => setCalendarOpen(true)}>
                    <GoogleCalendarIcon /> Connect to Calendar
                  </Button>
                ) : null}
              </div>
            </div>

            {/* 02A-04 · Active timer row card */}
            {activeTimer ? (
              <Card>
                <CardContent className="grid gap-3 p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#29213d]">Active timer row</h2>
                    <Badge variant={activeTimer.pausedAt ? "warning" : "default"}>
                      {activeTimer.pausedAt ? "Paused" : "Running"}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dfd8f7] bg-[#faf8ff] px-4 py-3.5">
                    <div>
                      <p className="font-semibold text-[#29213d]">{activeTimerProjectName}</p>
                      <p className="text-xs text-[#625878]">{activeTimerTaskName}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-lg font-bold text-[#613ae5]">
                        {formatElapsedHMS(activeElapsedSeconds)}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const task = state.tasks.find((t) => t.id === activeTimer.task);
                          if (task) void handleToggleTimer(task);
                        }}
                      >
                        {activeTimer.pausedAt ? (
                          <>
                            <Play className="h-3.5 w-3.5" />
                            Resume
                          </>
                        ) : (
                          <>
                            <Pause className="h-3.5 w-3.5" />
                            Pause
                          </>
                        )}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={handleStopTimer}>
                        Edit
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            <TimesheetView
              period={period}
              selectedDay={selectedDay}
              dateRange={calendarRange}
              entries={state.entries.filter((entry) => entry.person === CURRENT_USER)}
              rows={state.timesheetRows}
              projects={assignedProjects}
              tasks={state.tasks.filter((task) => !task.deleted)}
              activeTimer={activeTimer}
              onSelectDay={(day) => {
                setSelectedDay(day);
                if (period === "month") setPeriod("day");
              }}
              onAddTime={openManualFor}
              onAddRow={() => openManualFor("", "", selectedDay)}
              onOpenRecurring={() => setRecurringOpen(true)}
              onEditEntry={openEditEntry}
              onChangeEntryDate={(entry) => {
                setChangeDateTarget({ kind: "entry", entry });
                setChangeDateValue(entry.day);
              }}
              onDeleteEntry={(entry) => setDeleteConfirmEntry(entry)}
              onChangeRowDate={(row) => {
                setChangeDateTarget({ kind: "row", row });
                setChangeDateValue(row.day);
              }}
              onDeleteRow={(row) => setDeleteConfirmRow(row)}
              onStartTimer={(taskId) => {
                const task = state.tasks.find((item) => item.id === taskId && !item.deleted);
                if (task) void handleToggleTimer(task);
              }}
              onCopyPreviousDay={handleCopyPreviousDay}
            />
          </>
        )}
      </div>

      {/* Recurring Time Rows Modal */}
      <Dialog open={recurringOpen} onOpenChange={setRecurringOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Recurring time rows</DialogTitle>
            <DialogDescription>
              Add a repeating project and task to selected weekdays. These are planned rows; hours
              are only recorded when you track them.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3.5">
            <Field label="Project">
              <Select
                value={recurringProject}
                onChange={(event) => {
                  setRecurringProject(event.target.value);
                  setRecurringTask("");
                }}
              >
                {assignedProjects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Task">
              <Select
                value={recurringTask}
                onChange={(event) => setRecurringTask(event.target.value)}
              >
                <option value="">Select a task</option>
                {state.tasks
                  .filter((task) => !task.deleted && task.project === recurringProject)
                  .map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Repeat on weekdays">
              <div className="flex flex-wrap gap-2">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, day) => {
                  const checked = recurringWeekdays.includes(day);
                  return (
                    <label
                      key={label}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        checked
                          ? "border-[#613ae5] bg-[#efeaff] text-[#613ae5]"
                          : "border-[#dfd8f7] bg-white text-[#29213d] hover:bg-[#faf8ff]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={(event) =>
                          setRecurringWeekdays((current) =>
                            event.target.checked
                              ? [...current, day].sort()
                              : current.filter((item) => item !== day)
                          )
                        }
                      />
                      <span
                        className={`grid h-3.5 w-3.5 place-items-center rounded-[4px] border ${
                          checked
                            ? "border-[#613ae5] bg-[#613ae5] text-white"
                            : "border-[#dfd8f7] bg-white"
                        }`}
                      >
                        {checked ? <Check className="h-2.5 w-2.5" /> : null}
                      </span>
                      {label}
                    </label>
                  );
                })}
              </div>
            </Field>
            <Field label="Repeat through">
              <Input
                aria-label="Repeat through"
                type="date"
                min={selectedDay}
                value={recurringUntil}
                onChange={(event) => setRecurringUntil(event.target.value)}
              />
            </Field>
            <p className="text-xs font-medium text-[#625878]">
              Calendar (.ics) Export: {monthEntriesForIcs.length} time entries for{" "}
              {selectedDay.slice(5, 7)}/{selectedDay.slice(0, 4)} available via Connect to Calendar.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setRecurringOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleCreateRecurringRows()}>
              Add recurring rows
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Connect to Calendar (.ics) Modal */}
      <Dialog open={calendarOpen} onOpenChange={setCalendarOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connect to Calendar</DialogTitle>
            <DialogDescription>
              Export this month’s tracked time as an .ics calendar file, then import it into Google
              Calendar, Apple Calendar, or Outlook.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-[#e7e1f7] bg-[#f7f6fb] p-4 text-sm text-[#625878]">
            {monthEntriesForIcs.length} time entries for {selectedDay.slice(5, 7)}/
            {selectedDay.slice(0, 4)} will be exported as{" "}
            <span className="font-mono font-semibold text-[#29213d]">
              opendesk-time-{selectedDay.slice(0, 7)}.ics
            </span>
            . This local demo exports a file and does not sign in to or sync with an external
            calendar.
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setCalendarOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={downloadCalendarFile}>
              Download .ics
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Log Time Manually / Edit Entry Modal */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <form
            onSubmit={manualForm.handleSubmit((vals) => validateAndSubmitEntry(vals, "Manual"))}
            className="grid gap-3.5"
            noValidate
          >
            <DialogHeader>
              <DialogTitle>{editingEntryId ? "Edit time entry" : "Log time manually"}</DialogTitle>
              <DialogDescription>
                {editingEntryId
                  ? "Update task, corresponding project, notes, time spent, and recurring schedule."
                  : "Confirm task, project, notes, time spent, and recurring schedule."}
              </DialogDescription>
            </DialogHeader>
            <Field label="Task" error={manualForm.formState.errors.task?.message}>
              <Select
                invalid={Boolean(manualForm.formState.errors.task)}
                value={watchedManualTask || ""}
                onChange={(event) => {
                  const nextTaskId = event.target.value;
                  manualForm.setValue("task", nextTaskId, { shouldValidate: true });
                  const matchedTask = state.tasks.find((t) => !t.deleted && t.id === nextTaskId);
                  if (matchedTask) {
                    manualForm.setValue("project", matchedTask.project, { shouldValidate: true });
                  }
                }}
              >
                <option value="">Select a task...</option>
                {assignedProjects.map((project) => {
                  const tasksForProject = state.tasks.filter(
                    (t) => !t.deleted && t.project === project.id
                  );
                  if (!tasksForProject.length) return null;
                  return (
                    <optgroup key={project.id} label={project.name}>
                      {tasksForProject.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </Select>
            </Field>
            <Field label="Project" error={manualForm.formState.errors.project?.message}>
              <Select
                invalid={Boolean(manualForm.formState.errors.project)}
                value={watchedManualProject || ""}
                onChange={(event) => {
                  const nextProjectId = event.target.value;
                  manualForm.setValue("project", nextProjectId, { shouldValidate: true });
                  const currentTask = state.tasks.find(
                    (t) => !t.deleted && t.id === watchedManualTask && t.project === nextProjectId
                  );
                  if (!currentTask) {
                    const choices = state.tasks.filter(
                      (t) => !t.deleted && t.project === nextProjectId
                    );
                    const nextTask =
                      choices.find((t) => t.status === "open")?.id ?? choices[0]?.id ?? "";
                    manualForm.setValue("task", nextTask, { shouldValidate: true });
                  }
                }}
              >
                {assignedProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Description / Notes" error={manualForm.formState.errors.notes?.message}>
              <Textarea
                rows={2}
                placeholder="Add description or notes for this task..."
                invalid={Boolean(manualForm.formState.errors.notes)}
                {...manualForm.register("notes")}
              />
            </Field>
            <Field label="Date" error={manualForm.formState.errors.day?.message}>
              <Input
                type="date"
                invalid={Boolean(manualForm.formState.errors.day)}
                {...manualForm.register("day")}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Time spent (hours)">
                <Input
                  type="number"
                  min={0}
                  max={23}
                  aria-label="Time spent hours"
                  value={manualSpendHours}
                  onChange={(event) => {
                    const nextHours = Math.max(0, Math.min(23, Number(event.target.value) || 0));
                    const { startTime, endTime } = addMinutesToClock(
                      manualStart || "09:00",
                      nextHours * 60 + manualSpendMinutes
                    );
                    manualForm.setValue("startTime", startTime, { shouldValidate: true });
                    manualForm.setValue("endTime", endTime, { shouldValidate: true });
                  }}
                />
              </Field>
              <Field label="Time spent (minutes)">
                <Input
                  type="number"
                  min={0}
                  max={59}
                  step={5}
                  aria-label="Time spent minutes"
                  value={manualSpendMinutes}
                  onChange={(event) => {
                    const nextMins = Math.max(0, Math.min(59, Number(event.target.value) || 0));
                    const { startTime, endTime } = addMinutesToClock(
                      manualStart || "09:00",
                      manualSpendHours * 60 + nextMins
                    );
                    manualForm.setValue("startTime", startTime, { shouldValidate: true });
                    manualForm.setValue("endTime", endTime, { shouldValidate: true });
                  }}
                />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Start time" error={manualForm.formState.errors.startTime?.message}>
                <Input
                  type="time"
                  invalid={Boolean(manualForm.formState.errors.startTime)}
                  {...manualForm.register("startTime")}
                />
              </Field>
              <Field
                label={`End time${
                  manualPreviewSecs > 0 ? ` (${formatDecimalHours(manualPreviewSecs)})` : ""
                }`}
                error={manualForm.formState.errors.endTime?.message}
              >
                <Input
                  type="time"
                  invalid={Boolean(manualForm.formState.errors.endTime)}
                  {...manualForm.register("endTime")}
                />
              </Field>
            </div>
            <Field label="Recurring">
              <Select
                aria-label="Recurring"
                value={watchedManualRecurrence}
                onChange={(event) => {
                  const nextRec = event.target.value as RecurrenceOption;
                  manualForm.setValue("recurrence", nextRec);
                  if (nextRec === "custom" && !manualRecurrenceDays.length) {
                    const baseDay = watchedManualDay || selectedDay;
                    setManualRecurrenceDays([new Date(`${baseDay}T12:00:00`).getDay()]);
                  }
                }}
              >
                <option value="none">Doesn&apos;t repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Custom...</option>
              </Select>
            </Field>
            {watchedManualRecurrence === "custom" ? (
              <Field label="Repeat on weekdays">
                <div className="flex flex-wrap gap-2">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, day) => {
                    const checked = manualRecurrenceDays.includes(day);
                    return (
                      <label
                        key={label}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          checked
                            ? "border-[#613ae5] bg-[#efeaff] text-[#613ae5]"
                            : "border-[#dfd8f7] bg-white text-[#29213d] hover:bg-[#faf8ff]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={checked}
                          onChange={(event) =>
                            setManualRecurrenceDays((current) =>
                              event.target.checked
                                ? [...current, day].sort()
                                : current.filter((item) => item !== day)
                            )
                          }
                        />
                        <span
                          className={`grid h-3.5 w-3.5 place-items-center rounded-[4px] border ${
                            checked
                              ? "border-[#613ae5] bg-[#613ae5] text-white"
                              : "border-[#dfd8f7] bg-white"
                          }`}
                        >
                          {checked ? <Check className="h-2.5 w-2.5" /> : null}
                        </span>
                        {label}
                      </label>
                    );
                  })}
                </div>
              </Field>
            ) : null}
            {watchedManualRecurrence !== "none" ? (
              <Field label="Repeat through">
                <Input
                  type="date"
                  min={watchedManualDay || selectedDay}
                  {...manualForm.register("recurrenceUntil")}
                />
              </Field>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setManualOpen(false);
                  setEditingEntryId(null);
                }}
              >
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
            <Field label="Task">
              <div className="flex h-9 w-full items-center rounded-lg border border-[#dfd8f7] bg-[#faf8ff] px-3 text-sm font-medium text-[#29213d]">
                {state.projects.find((p) => p.id === reviewProjectVal)?.name ?? reviewProjectVal} —{" "}
                {state.tasks.find((t) => t.id === reviewTaskVal)?.name ?? reviewTaskVal} (Source:
                Timer)
              </div>
            </Field>
            <Field label="Date" error={reviewForm.formState.errors.day?.message}>
              <Input
                type="date"
                invalid={Boolean(reviewForm.formState.errors.day)}
                {...reviewForm.register("day")}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Start time" error={reviewForm.formState.errors.startTime?.message}>
                <Input
                  type="time"
                  invalid={Boolean(reviewForm.formState.errors.startTime)}
                  {...reviewForm.register("startTime")}
                />
              </Field>
              <Field
                label={`End time${
                  reviewPreviewSecs > 0 ? ` (${formatDecimalHours(reviewPreviewSecs)})` : ""
                }`}
                error={reviewForm.formState.errors.endTime?.message}
              >
                <Input
                  type="time"
                  invalid={Boolean(reviewForm.formState.errors.endTime)}
                  {...reviewForm.register("endTime")}
                />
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
                  setStatusFeedback({
                    kind: "discarded",
                    message: "Pending entry discarded. (No hours saved)",
                    badge: "TOAST FEEDBACK",
                  });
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
              Saving this entry ({formatDecimalHours(over8Warning?.seconds ?? 0)}) brings your total
              on {over8Warning ? formatDateDMY(over8Warning.day) : ""} to{" "}
              <strong>{formatDecimalHours(over8Warning?.projectedTotalSeconds ?? 0)}</strong> (over
              8h). Is the duration accurate?
            </DialogDescription>
          </DialogHeader>
          {over8Warning ? (
            <div className="rounded-xl border border-[#efdca9] bg-[#fff8e9] px-4 py-3 text-xs font-semibold text-[#65491b]">
              Existing today: {formatDecimalHours(over8Warning.existingDaySeconds)} + New entry:{" "}
              {formatDecimalHours(over8Warning.seconds)} = Projected:{" "}
              {formatDecimalHours(over8Warning.projectedTotalSeconds)} (Target 8.00h)
            </div>
          ) : null}
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => {
                if (!over8Warning) return;
                const copy = over8Warning;
                setOver8Warning(null);
                if (copy.source === "Timer") {
                  reviewForm.reset({
                    project: copy.project,
                    task: copy.task,
                    day: copy.day,
                    startTime: copy.startTime,
                    endTime: copy.endTime,
                  });
                  setReviewOpen(true);
                } else {
                  manualForm.reset({
                    project: copy.project,
                    task: copy.task,
                    day: copy.day,
                    startTime: copy.startTime,
                    endTime: copy.endTime,
                    notes: copy.notes ?? "",
                    recurrence: copy.recurrence ?? "none",
                    recurrenceUntil: copy.recurrenceUntil ?? addLocalDays(copy.day, 28),
                  });
                  setManualOpen(true);
                }
              }}
            >
              No — Correct entry
            </Button>
            <Button
              onClick={() => {
                if (over8Warning) void commitEntry(over8Warning);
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
              <Input
                invalid={Boolean(taskForm.formState.errors.name)}
                {...taskForm.register("name")}
              />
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
              <Field
                label="Estimate (h)"
                error={taskForm.formState.errors.estimate?.message as string}
              >
                <Input
                  type="number"
                  invalid={Boolean(taskForm.formState.errors.estimate)}
                  {...taskForm.register("estimate")}
                />
              </Field>
              <Field label="Label" error={taskForm.formState.errors.label?.message as string}>
                <Input
                  invalid={Boolean(taskForm.formState.errors.label)}
                  {...taskForm.register("label")}
                />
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
      {/* Change Date Modal */}
      <Dialog
        open={Boolean(changeDateTarget)}
        onOpenChange={(open) => {
          if (!open) setChangeDateTarget(null);
        }}
      >
        <DialogContent>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (!changeDateTarget || !changeDateValue) return;
              await mutation.mutateAsync((draft) => {
                if (changeDateTarget.kind === "entry") {
                  const target = draft.entries.find((e) => e.id === changeDateTarget.entry.id);
                  if (target) target.day = changeDateValue;
                } else {
                  const target = draft.timesheetRows.find(
                    (r) =>
                      r.week === changeDateTarget.row.week &&
                      r.day === changeDateTarget.row.day &&
                      r.project === changeDateTarget.row.project &&
                      r.task === changeDateTarget.row.task
                  );
                  if (target) {
                    target.day = changeDateValue;
                    target.week = weekStartKey(changeDateValue);
                  }
                }
              });
              const movedDay = changeDateValue;
              setChangeDateTarget(null);
              notify(`Moved to ${formatDateDMY(movedDay)}.`);
            }}
            className="grid gap-3.5"
          >
            <DialogHeader>
              <DialogTitle>Change date</DialogTitle>
              <DialogDescription>
                Choose a new date for this{" "}
                {changeDateTarget?.kind === "row" ? "planned row" : "time entry"}.
              </DialogDescription>
            </DialogHeader>
            <Field label="New date">
              <Input
                aria-label="New date"
                type="date"
                required
                value={changeDateValue}
                onChange={(event) => setChangeDateValue(event.target.value)}
              />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setChangeDateTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit">Move to date</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Entry Confirmation Modal */}
      <Dialog
        open={Boolean(deleteConfirmEntry || deleteConfirmRow)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteConfirmEntry(null);
            setDeleteConfirmRow(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {deleteConfirmEntry ? "Delete time entry?" : "Delete planned row?"}
            </DialogTitle>
            <DialogDescription>
              {deleteConfirmEntry
                ? `Remove ${
                    state.tasks.find((t) => t.id === deleteConfirmEntry.task)?.name ??
                    deleteConfirmEntry.task
                  } (${deleteConfirmEntry.startTime}–${deleteConfirmEntry.endTime}) from ${formatDateDMY(
                    deleteConfirmEntry.day
                  )}?`
                : deleteConfirmRow
                ? `Remove ${
                    state.tasks.find((t) => t.id === deleteConfirmRow.task)?.name ??
                    deleteConfirmRow.task
                  } from ${formatDateDMY(deleteConfirmRow.day)}?`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setDeleteConfirmEntry(null);
                setDeleteConfirmRow(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={async () => {
                if (deleteConfirmEntry) {
                  const id = deleteConfirmEntry.id;
                  await mutation.mutateAsync((draft) => {
                    draft.entries = draft.entries.filter((e) => e.id !== id);
                  });
                  setDeleteConfirmEntry(null);
                  notify("Time entry deleted.");
                } else if (deleteConfirmRow) {
                  const row = deleteConfirmRow;
                  await mutation.mutateAsync((draft) => {
                    draft.timesheetRows = draft.timesheetRows.filter(
                      (r) =>
                        !(
                          r.week === row.week &&
                          r.day === row.day &&
                          r.project === row.project &&
                          r.task === row.task
                        )
                    );
                  });
                  setDeleteConfirmRow(null);
                  notify("Planned row removed.");
                }
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function TimePage() {
  return (
    <AppShell>
      <Suspense fallback={<PageLoadingSkeleton label="Loading time tracking..." />}>
        <TimeTrackingContent />
      </Suspense>
    </AppShell>
  );
}
