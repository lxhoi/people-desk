"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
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
import { manualTimeEntrySchema } from "@/lib/schemas";
import type { RecurrenceOption, Task, TimeEntry, TimesheetRow } from "@/lib/types";
import {
  formatDateDMY,
  formatDecimalHours,
  uid,
} from "@/lib/utils";

const TARGET_SECONDS = 8 * 3600;
const DEFAULT_RECURRENCE_DAYS = 28;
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
  const clampedMins = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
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

function mergeEntryDuration(
  target: TimeEntry,
  addedSeconds: number,
  options?: {
    notes?: string;
    recurrence?: RecurrenceOption;
    recurrenceDays?: number[];
    recurrenceUntil?: string;
    recurrenceInterval?: number;
    skipNonWorkingDays?: boolean;
  }
) {
  target.seconds += addedSeconds;
  const totalMinutes = Math.max(1, Math.round(target.seconds / 60));
  const { startTime, endTime } = addMinutesToClock(target.startTime, totalMinutes);
  target.startTime = startTime;
  target.endTime = endTime;
  if (options?.notes) {
    target.notes =
      target.notes && target.notes !== options.notes
        ? `${target.notes}\n${options.notes}`
        : options.notes;
  }
  if (options?.recurrence && options.recurrence !== "none") {
    target.recurrence = options.recurrence;
    target.recurrenceDays = options.recurrenceDays;
    target.recurrenceUntil = options.recurrenceUntil;
    target.recurrenceInterval = options.recurrenceInterval;
    target.skipNonWorkingDays = options.skipNonWorkingDays;
  }
}

function formatElapsedHM(seconds: number): string {
  const totalMinutes = Math.max(0, Math.floor(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  return `${hours}:${minutes}`;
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
  const [pastTimerPrompt, setPastTimerPrompt] = useState<{
    taskId: string;
    sourceKey: string;
    day: string;
  } | null>(null);
  const [startTimerDialogDay, setStartTimerDialogDay] = useState<string | null>(null);
  const [startTimerTaskId, setStartTimerTaskId] = useState("");
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const [manualOpen, setManualOpen] = useState(false);
  const [over8Warning, setOver8Warning] = useState<{
    source: "Manual";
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
    recurrenceInterval?: number;
    skipNonWorkingDays?: boolean;
  } | null>(null);

  useEffect(() => {
    if (
      assignedProjects.length &&
      (!selectedProject || !assignedProjects.some((p) => p.id === selectedProject))
    ) {
      setSelectedProject(assignedProjects[0].id);
    } else if (!assignedProjects.length && selectedProject) {
      setSelectedProject("");
    }
  }, [assignedProjects, selectedProject]);

  useEffect(() => {
    if (
      assignedProjects.length &&
      (!recurringProject || !assignedProjects.some((p) => p.id === recurringProject))
    ) {
      setRecurringProject(assignedProjects[0].id);
      setRecurringTask("");
    } else if (!assignedProjects.length && recurringProject) {
      setRecurringProject("");
      setRecurringTask("");
    }
  }, [assignedProjects, recurringProject]);

  useEffect(() => {
    const timer = state.activeTimer;
    if (timer?.pausedAt) {
      void mutation.mutateAsync((draft) => {
        if (draft.activeTimer?.pausedAt) {
          draft.activeTimer.pausedMs += Date.now() - draft.activeTimer.pausedAt;
          draft.activeTimer.pausedAt = null;
        }
      });
    }
    if (!timer) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state.activeTimer, mutation.mutateAsync]);

  useEffect(() => {
    if (!state.pendingEntry) return;
    void mutation.mutateAsync((draft) => {
      const pending = draft.pendingEntry;
      if (!pending) return;
      const sameTaskEntry = draft.entries.find(
        (entry) =>
          entry.person === CURRENT_USER &&
          entry.day === pending.day &&
          entry.project === pending.project &&
          entry.task === pending.task
      );
      if (sameTaskEntry) {
        mergeEntryDuration(sameTaskEntry, pending.seconds);
      } else {
        draft.entries.unshift({
          id: `entry-${uid().slice(0, 8)}`,
          day: pending.day,
          person: CURRENT_USER,
          project: pending.project,
          task: pending.task,
          startTime: pending.startTime,
          endTime: pending.endTime,
          seconds: pending.seconds,
          source: "Timer",
        });
      }
      draft.pendingEntry = null;
    });
  }, [state.pendingEntry, mutation.mutateAsync]);

  const activeTimer = state.activeTimer;
  const activeTimerDay = activeTimer ? localDayKey(new Date(activeTimer.start)) : "";
  const activeSourceEntryId = activeTimer?.sourceKey?.startsWith("entry:")
    ? activeTimer.sourceKey.slice("entry:".length)
    : null;
  const activeSourceEntry = activeSourceEntryId
    ? state.entries.find(
        (entry) =>
          entry.id === activeSourceEntryId &&
          entry.person === CURRENT_USER &&
          entry.day === activeTimerDay
      )
    : undefined;
  const previouslyLoggedSeconds = activeTimer
    ? activeSourceEntry
      ? activeSourceEntry.seconds
      : state.entries
          .filter(
            (entry) =>
              entry.person === CURRENT_USER &&
              entry.day === activeTimerDay &&
              entry.project === activeTimer.project &&
              entry.task === activeTimer.task
          )
          .reduce((sum, entry) => sum + entry.seconds, 0)
    : 0;

  const activeElapsedSeconds = activeTimer
    ? previouslyLoggedSeconds +
      Math.max(0, (nowTick - activeTimer.start - activeTimer.pausedMs) / 1000)
    : 0;

  const projectTasks = useMemo(
    () => state.tasks.filter((t) => !t.deleted && t.project === selectedProject),
    [state.tasks, selectedProject]
  );

  const openProjectTasks = useMemo(
    () => projectTasks.filter((t) => t.status === "open"),
    [projectTasks]
  );

  const manualForm = useForm<z.input<typeof manualTimeEntrySchema>, any, z.output<typeof manualTimeEntrySchema>>({
    resolver: zodResolver(manualTimeEntrySchema),
    defaultValues: {
      project: selectedProject,
      task: openProjectTasks[0]?.id ?? projectTasks[0]?.id ?? "",
      day: selectedDay,
      startTime: "09:00",
      endTime: "12:00",
      notes: "",
      recurrence: "none",
      recurrenceUntil: "",
      recurrenceInterval: 1,
      skipNonWorkingDays: false,
    },
  });

  const openManualFor = (
    project: string,
    task: string,
    day: string,
    startTime = "09:00",
    endTime = "12:00"
  ) => {
    const preferredProject = project || selectedProject;
    const targetProject = assignedProjects.some((p) => p.id === preferredProject)
      ? preferredProject
      : assignedProjects[0]?.id ?? "";
    const choices = state.tasks.filter((item) => !item.deleted && item.project === targetProject);
    const targetTask =
      (task && choices.some((item) => item.id === task) ? task : "") ||
      choices.find((item) => item.status === "open")?.id ||
      choices[0]?.id ||
      "";
    if (!targetProject) {
      notify("Select an assigned project before logging time.");
      return;
    }
    setEditingEntryId(null);
    setSelectedProject(targetProject);
    setSelectedDay(day);
    setManualRecurrenceDays([new Date(`${day}T12:00:00`).getDay()]);
    manualForm.reset({
      project: targetProject,
      task: targetTask,
      day,
      startTime,
      endTime,
      notes: "",
      recurrence: "none",
      recurrenceUntil: "",
      recurrenceInterval: 1,
      skipNonWorkingDays: false,
    });
    setManualOpen(true);
  };

  const openEditEntry = (entry: TimeEntry) => {
    setSelectedProject(entry.project);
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
      recurrenceUntil: entry.recurrenceUntil ?? "",
      recurrenceInterval: entry.recurrenceInterval ?? 1,
      skipNonWorkingDays: entry.skipNonWorkingDays ?? false,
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

  const handleCopyPreviousWeek = async (week: string) => {
    const previousWeek = addLocalDays(week, -7);
    const sources = [
      ...state.entries
        .filter(
          (entry) =>
            entry.person === CURRENT_USER &&
            entry.day >= previousWeek &&
            entry.day <= addLocalDays(previousWeek, 6)
        )
        .map((entry) => ({ day: entry.day, project: entry.project, task: entry.task })),
      ...state.timesheetRows
        .filter((row) => row.week === previousWeek)
        .map((row) => ({ day: row.day, project: row.project, task: row.task })),
    ];
    const uniqueSources = new Map(
      sources.map((source) => [`${source.day}:${source.project}:${source.task}`, source])
    );
    const additions = [...uniqueSources.values()]
      .map((source) => {
        const offset = Math.round(
          (new Date(`${source.day}T12:00:00`).getTime() -
            new Date(`${previousWeek}T12:00:00`).getTime()) /
            86400000
        );
        const day = addLocalDays(week, offset);
        return { week, day, project: source.project, task: source.task };
      })
      .filter(
        (row) =>
          !state.timesheetRows.some(
            (existing) =>
              existing.week === row.week &&
              existing.day === row.day &&
              existing.project === row.project &&
              existing.task === row.task
          ) &&
          !state.entries.some(
            (entry) =>
              entry.person === CURRENT_USER &&
              entry.day === row.day &&
              entry.project === row.project &&
              entry.task === row.task
          )
      );
    if (!additions.length) {
      notify("No new project/task rows to copy from last week.");
      return;
    }
    await mutation.mutateAsync((draft) => {
      draft.timesheetRows.push(...additions);
    });
    notify(`Copied ${additions.length} project/task rows from last week.`);
  };

  const handleToggleTimer = async (task: Task, sourceKey: string): Promise<boolean> => {
    if (
      activeTimer &&
      (activeTimer.task !== task.id || activeTimer.sourceKey !== sourceKey)
    ) {
      if (!(await handleStopTimer(false))) return false;
      notify("Timer stopped. Time saved. New timer started.");
    }
    if (activeTimer?.task === task.id && activeTimer.sourceKey === sourceKey) {
      return handleStopTimer();
    }
    const now = Date.now();
    try {
      await mutation.mutateAsync((draft) => {
      draft.activeTimer = {
        project: task.project,
        task: task.id,
        sourceKey,
        start: now,
        pausedAt: null,
        pausedMs: 0,
      };
      });
    } catch {
      notify("Could not start timer. Check browser storage and try again.");
      return false;
    }
    setNowTick(now);
    return true;
  };

  const requestTimerAction = (taskId: string, sourceKey: string, day: string) => {
    if (activeTimer?.task === taskId && activeTimer.sourceKey === sourceKey) {
      void handleStopTimer();
      return;
    }
    const task = state.tasks.find((item) => item.id === taskId && !item.deleted);
    if (!task || task.status !== "open") {
      notify("This task is no longer available for tracking.");
      return;
    }
    if (day !== today) {
      setPastTimerPrompt({ taskId, sourceKey, day });
      return;
    }
    void handleToggleTimer(task, sourceKey);
  };

  const startTimerForDay = (day: string) => {
    const choices = state.tasks.filter(
      (task) => !task.deleted && task.status === "open" && assignedProjects.some((p) => p.id === task.project)
    );
    if (!choices.length) {
      notify("Create an open task in an assigned project before starting a timer.");
      return;
    }
    setStartTimerTaskId(choices[0].id);
    setStartTimerDialogDay(day);
  };

  const confirmStartTimerForDay = async () => {
    if (!startTimerDialogDay) return;
    const task = state.tasks.find((item) => item.id === startTimerTaskId && !item.deleted && item.status === "open");
    if (!task) {
      notify("Choose an open task before starting the timer.");
      return;
    }
    const day = startTimerDialogDay;
    const week = weekStartKey(day);
    const entry = state.entries.find((item) => item.person === CURRENT_USER && item.day === day && item.project === task.project && item.task === task.id);
    const row = state.timesheetRows.find((item) => item.week === week && item.day === day && item.project === task.project && item.task === task.id);
    const sourceKey = entry ? `entry:${entry.id}` : `row:${week}:${day}:${task.project}:${task.id}`;
    if (!entry && !row) {
      try {
        await mutation.mutateAsync((draft) => {
          draft.timesheetRows.push({ week, day, project: task.project, task: task.id });
        });
      } catch {
        notify("Could not prepare this day for tracking. Check browser storage and try again.");
        return;
      }
    }
    setStartTimerDialogDay(null);
    requestTimerAction(task.id, sourceKey, day);
  };

  const startPastDateTimer = async (
    prompt: { taskId: string; sourceKey: string; day: string } | null,
    switchToToday: boolean
  ) => {
    if (!prompt) return;
    const task = state.tasks.find((item) => item.id === prompt.taskId && !item.deleted);
    if (!task || task.status !== "open") {
      setPastTimerPrompt(null);
      notify("This task is no longer available for tracking.");
      return;
    }

    let sourceKey = prompt.sourceKey;
    if (switchToToday) {
      const todayEntry = state.entries.find(
        (entry) =>
          entry.person === CURRENT_USER &&
          entry.day === today &&
          entry.project === task.project &&
          entry.task === task.id
      );
      const week = weekStartKey(today);
      const todayRow = state.timesheetRows.find(
        (row) =>
          row.week === week &&
          row.day === today &&
          row.project === task.project &&
          row.task === task.id
      );

      if (todayEntry) {
        sourceKey = `entry:${todayEntry.id}`;
      } else if (todayRow) {
        sourceKey = `row:${week}:${today}:${task.project}:${task.id}`;
      } else {
        sourceKey = `row:${week}:${today}:${task.project}:${task.id}`;
        try {
          await mutation.mutateAsync((draft) => {
            if (
              !draft.timesheetRows.some(
                (row) =>
                  row.week === week &&
                  row.day === today &&
                  row.project === task.project &&
                  row.task === task.id
              )
            ) {
              draft.timesheetRows.push({ week, day: today, project: task.project, task: task.id });
            }
          });
        } catch {
          notify("Could not prepare today's timesheet. Check browser storage and try again.");
          return;
        }
      }
    }

    setPastTimerPrompt(null);
    if (await handleToggleTimer(task, sourceKey)) setSelectedDay(switchToToday ? today : prompt.day);
  };

  const handleStopTimer = async (showSavedToast = true) => {
    if (!activeTimer) return true;
    const end = Date.now();
    const secs = Math.max(
      60,
      Math.round((end - activeTimer.start - activeTimer.pausedMs) / 1000)
    );
    const day = localDayKey(new Date(activeTimer.start));
    const startTime = clockString(activeTimer.start);
    const rawEndTime = localDayKey(new Date(end)) === day ? clockString(end) : "23:59";
    const resolvedEndTime =
      rawEndTime > startTime
        ? rawEndTime
        : rawEndTime === startTime
          ? addMinutesToClock(startTime, Math.max(1, Math.round(secs / 60))).endTime
          : "23:59";
    const entry = {
      project: activeTimer.project,
      task: activeTimer.task,
      day,
      startTime,
      endTime: resolvedEndTime,
      seconds: secs,
      source: "Timer" as const,
    };
    const sourceEntryId = activeTimer.sourceKey?.startsWith("entry:")
      ? activeTimer.sourceKey.slice("entry:".length)
      : null;
    try {
      await mutation.mutateAsync((draft) => {
      draft.activeTimer = null;
      draft.pendingEntry = null;
      const previousEntry =
        (sourceEntryId
          ? draft.entries.find(
              (item) =>
                item.id === sourceEntryId &&
                item.person === CURRENT_USER &&
                item.day === day
            )
          : undefined) ??
        draft.entries.find(
          (item) =>
            item.person === CURRENT_USER &&
            item.day === day &&
            item.project === entry.project &&
            item.task === entry.task
        );
      if (previousEntry) {
        previousEntry.startTime =
          previousEntry.startTime <= entry.startTime
            ? previousEntry.startTime
            : entry.startTime;
        previousEntry.endTime =
          previousEntry.endTime >= entry.endTime
            ? previousEntry.endTime
            : entry.endTime;
        previousEntry.seconds += entry.seconds;
      } else {
        draft.entries.unshift({
          id: `entry-${uid().slice(0, 8)}`,
          day,
          person: CURRENT_USER,
          project: entry.project,
          task: entry.task,
          startTime: entry.startTime,
          endTime: entry.endTime,
          seconds: entry.seconds,
          source: "Timer",
        });
      }
      });
    } catch {
      notify("Could not save the timer. Your timer is still running; check browser storage and try again.");
      return false;
    }
    setSelectedDay(day);
    if (showSavedToast) notify("Timer stopped. Time saved.");
    return true;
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
    recurrenceInterval?: number;
    skipNonWorkingDays?: boolean;
  }) => {
    const recurrence = payload.recurrence ?? "none";
    const recurrenceUntil =
      recurrence !== "none"
        ? payload.recurrenceUntil || addLocalDays(payload.day, DEFAULT_RECURRENCE_DAYS)
        : undefined;
    const recurrenceDays = recurrence === "custom" ? payload.recurrenceDays : undefined;
    const recurrenceInterval = recurrence !== "none" ? payload.recurrenceInterval ?? 1 : undefined;
    const skipNonWorkingDays = recurrence !== "none" ? payload.skipNonWorkingDays ?? false : undefined;

    let mergedExisting = false;
    try {
      await mutation.mutateAsync((draft) => {
      const existing = editingEntryId
        ? draft.entries.find((entry) => entry.id === editingEntryId)
        : null;
      const sameTaskEntry = draft.entries.find(
        (entry) =>
          entry.id !== editingEntryId &&
          entry.person === CURRENT_USER &&
          entry.day === payload.day &&
          entry.project === payload.project &&
          entry.task === payload.task
      );
      if (existing && sameTaskEntry) {
        mergeEntryDuration(sameTaskEntry, payload.seconds, {
          notes: payload.notes,
          recurrence,
          recurrenceDays,
          recurrenceUntil,
          recurrenceInterval,
          skipNonWorkingDays,
        });
        draft.entries = draft.entries.filter((entry) => entry.id !== editingEntryId);
        if (draft.activeTimer?.sourceKey === `entry:${editingEntryId}`) {
          draft.activeTimer.sourceKey = `entry:${sameTaskEntry.id}`;
        }
        mergedExisting = true;
      } else if (existing) {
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
          recurrenceInterval,
          skipNonWorkingDays,
        });
      } else if (sameTaskEntry) {
        mergeEntryDuration(sameTaskEntry, payload.seconds, {
          notes: payload.notes,
          recurrence,
          recurrenceDays,
          recurrenceUntil,
          recurrenceInterval,
          skipNonWorkingDays,
        });
        mergedExisting = true;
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
          recurrenceInterval,
          skipNonWorkingDays,
        });
      }

      if (recurrence !== "none" && recurrenceUntil) {
        const baseWeekday = new Date(`${payload.day}T12:00:00`).getDay();
        const baseDate = new Date(`${payload.day}T12:00:00`);
        const allowedWeekdays =
          recurrence === "daily"
            ? [0, 1, 2, 3, 4, 5, 6]
            : recurrence === "weekly"
            ? [baseWeekday]
            : recurrenceDays?.length
            ? recurrenceDays
            : [baseWeekday];
        for (let occ = addLocalDays(payload.day, 1); occ <= recurrenceUntil; occ = addLocalDays(occ, 1)) {
          const occurrenceDate = new Date(`${occ}T12:00:00`);
          const dayOffset = Math.round((occurrenceDate.getTime() - baseDate.getTime()) / 86400000);
          const interval = recurrenceInterval ?? 1;
          const isScheduled =
            recurrence === "daily"
              ? dayOffset % interval === 0
              : Math.floor(dayOffset / 7) % interval === 0 &&
                allowedWeekdays.includes(occurrenceDate.getDay());
          if (!isScheduled) continue;
          if (skipNonWorkingDays && [0, 6].includes(occurrenceDate.getDay())) continue;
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
    } catch {
      notify("Could not save this time entry. Check browser storage and try again.");
      return;
    }
    setSelectedDay(payload.day);
    setOver8Warning(null);
    setManualOpen(false);
    const wasEditing = Boolean(editingEntryId);
    setEditingEntryId(null);
    const msg = mergedExisting
      ? "Time added to existing entry."
      : wasEditing
        ? "Time entry updated."
        : "Time saved.";
    notify(msg);
  };

  const validateAndSubmitEntry = async (values: z.infer<typeof manualTimeEntrySchema>) => {
    const source = "Manual" as const;
    const secs = secondsBetweenTimes(values.startTime, values.endTime);
    const existingDaySeconds = state.entries
      .filter((e) => e.person === CURRENT_USER && e.day === values.day && e.id !== editingEntryId)
      .reduce((sum, e) => sum + e.seconds, 0);
    const projectedTotal = existingDaySeconds + secs;
    const recurrence = (values.recurrence ?? "none") as RecurrenceOption;
    const recurrenceDays = recurrence === "custom" ? manualRecurrenceDays : undefined;
    const recurrenceUntil = recurrence !== "none" ? values.recurrenceUntil || undefined : undefined;
    const recurrenceInterval = recurrence !== "none" ? values.recurrenceInterval ?? 1 : undefined;
    const skipNonWorkingDays = recurrence !== "none" ? values.skipNonWorkingDays ?? false : undefined;

    if (projectedTotal > TARGET_SECONDS) {
      setManualOpen(false);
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
        recurrenceInterval,
        skipNonWorkingDays,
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
      recurrenceInterval,
      skipNonWorkingDays,
    });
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
  const watchedRecurrenceInterval = Number(manualForm.watch("recurrenceInterval") ?? 1);
  const watchedSkipNonWorkingDays = manualForm.watch("skipNonWorkingDays") ?? false;
  const watchedRecurrenceUntil = manualForm.watch("recurrenceUntil") || "";
  const manualStart = manualForm.watch("startTime");
  const manualEnd = manualForm.watch("endTime");
  const manualPreviewSecs = secondsBetweenTimes(manualStart || "", manualEnd || "");
  const manualSpendHours = Math.floor(manualPreviewSecs / 3600);
  const manualSpendMinutes = Math.floor((manualPreviewSecs % 3600) / 60);

  const activeElapsedLabel = formatElapsedHM(activeElapsedSeconds);

  const restoreOver8Entry = () => {
    if (!over8Warning) return;
    const copy = over8Warning;
    setOver8Warning(null);
    manualForm.reset({
      project: copy.project,
      task: copy.task,
      day: copy.day,
      startTime: copy.startTime,
      endTime: copy.endTime,
      notes: copy.notes ?? "",
      recurrence: copy.recurrence ?? "none",
      recurrenceUntil: copy.recurrenceUntil ?? "",
      recurrenceInterval: copy.recurrenceInterval ?? 1,
      skipNonWorkingDays: copy.skipNonWorkingDays ?? false,
    });
    setManualOpen(true);
  };

  const isCurrentPeriod =
    period === "day"
      ? selectedDay === today
      : weekStartKey(selectedDay) === weekStartKey(today);
  const lastSavedLabel = state.lastSavedAt
    ? new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(
        new Date(state.lastSavedAt)
      )
    : "Not saved yet";
  const movePeriod = (amount: number) => {
    if (period === "month") {
      setSelectedDay((day) => addLocalDays(day, amount * 7));
    } else {
      const step = period === "day" ? 1 : 7;
      setSelectedDay((day) => addLocalDays(day, amount * step));
    }
  };

  return (
    <>
      <div className="grid gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#29213d]">Time tracking</h1>
          </div>
        </header>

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
                <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#e7e1f7] bg-white p-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label="Previous period"
                    onClick={() => movePeriod(-1)}
                  >
                    ‹
                  </Button>
                  {period === "month" ? (
                    <span className="px-2 text-xs font-semibold text-[#29213d]" aria-live="polite">
                      This week: {formatDateDMY(weekStartKey(selectedDay))} – {formatDateDMY(
                        addLocalDays(weekStartKey(selectedDay), 6)
                      )}
                    </span>
                  ) : (
                    <span className="px-2 text-xs font-semibold text-[#29213d]" aria-live="polite">
                      {period === "day"
                        ? formatToolbarDayLabel(selectedDay, today)
                        : `This week: ${formatDateDMY(weekStartKey(selectedDay))} – ${formatDateDMY(
                            addLocalDays(weekStartKey(selectedDay), 6)
                          )}`}
                    </span>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label="Next period"
                    onClick={() => movePeriod(1)}
                  >
                    ›
                  </Button>
                  {!isCurrentPeriod ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setSelectedDay(today);
                        if (period === "month") {
                          setCalendarRange({
                            from: `${today.slice(0, 7)}-01`,
                            to: monthEndKey(today),
                          });
                        }
                      }}
                    >
                      Return to today
                    </Button>
                  ) : null}
                </div>
                <span className="px-2 text-xs font-medium text-[#625878]">
                  Last saved at {lastSavedLabel}
                </span>
                {period === "month" ? (
                  <Button size="sm" variant="secondary" onClick={() => setCalendarOpen(true)}>
                    <GoogleCalendarIcon /> Connect to Calendar
                  </Button>
                ) : null}
              </div>
            </div>

            <TimesheetView
              period={period}
              selectedDay={selectedDay}
              entries={state.entries.filter((entry) => entry.person === CURRENT_USER)}
              rows={state.timesheetRows}
              projects={assignedProjects}
              tasks={state.tasks.filter((task) => !task.deleted)}
              activeTimer={activeTimer}
              activeElapsedLabel={activeElapsedLabel}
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
              onStartTimer={requestTimerAction}
              onStartTimerForDay={startTimerForDay}
              onCopyPreviousDay={handleCopyPreviousDay}
              onCopyPreviousWeek={handleCopyPreviousWeek}
              onMoveEntry={(entry, day, startTime, endTime) => {
                void mutation.mutateAsync((draft) => {
                  const target = draft.entries.find((item) => item.id === entry.id);
                  if (target) {
                    const existingOnTargetDay = draft.entries.find(
                      (item) =>
                        item.id !== entry.id &&
                        item.person === CURRENT_USER &&
                        item.day === day &&
                        item.project === target.project &&
                        item.task === target.task
                    );
                    if (existingOnTargetDay) {
                      mergeEntryDuration(existingOnTargetDay, target.seconds, {
                        notes: target.notes,
                        recurrence: target.recurrence,
                        recurrenceDays: target.recurrenceDays,
                        recurrenceUntil: target.recurrenceUntil,
                        recurrenceInterval: target.recurrenceInterval,
                        skipNonWorkingDays: target.skipNonWorkingDays,
                      });
                      draft.entries = draft.entries.filter((item) => item.id !== entry.id);
                      if (draft.activeTimer?.sourceKey === `entry:${entry.id}`) {
                        draft.activeTimer.sourceKey = `entry:${existingOnTargetDay.id}`;
                      }
                    } else {
                      target.day = day;
                      target.startTime = startTime;
                      target.endTime = endTime;
                    }
                  }
                  for (const row of draft.timesheetRows) {
                    if (
                      row.day === entry.day &&
                      row.project === entry.project &&
                      row.task === entry.task
                    ) {
                      row.day = day;
                      row.week = weekStartKey(day);
                    }
                  }
                });
              }}
              onAddCalendarTime={(day, startTime, endTime) =>
                openManualFor("", "", day, startTime, endTime)
              }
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
            <Field label="End date">
              <Input
                aria-label="End date"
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
            onSubmit={manualForm.handleSubmit((vals) => validateAndSubmitEntry(vals))}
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
            {!state.tasks.some(
              (task) => !task.deleted && assignedProjects.some((project) => project.id === task.project)
            ) ? (
              <p className="-mt-2 rounded-lg bg-[#f5f2fc] px-3 py-2 text-xs text-[#625878]">
                There are no tasks in your assigned projects yet. <Link className="font-semibold text-[#613ae5] underline" href="/projects">Create a task in Projects &amp; tasks</Link>, then return here to log time.
              </p>
            ) : null}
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
                  invalid={Boolean(manualForm.formState.errors.endTime)}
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
                  invalid={Boolean(manualForm.formState.errors.endTime)}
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
              {manualForm.formState.errors.endTime?.message ? (
                <p className="text-xs font-semibold text-[#b4233b] sm:col-span-2">
                  {manualForm.formState.errors.endTime.message}
                </p>
              ) : null}
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#29213d]">
              <input
                type="checkbox"
                checked={watchedManualRecurrence !== "none"}
                onChange={(event) => {
                  const next = event.target.checked ? "daily" : "none";
                  manualForm.setValue("recurrence", next, { shouldValidate: true });
                  if (event.target.checked) {
                    manualForm.setValue("recurrenceInterval", 1);
                  } else {
                    manualForm.setValue("recurrenceUntil", "", { shouldValidate: true });
                    manualForm.clearErrors("recurrenceUntil");
                  }
                }}
                className="h-4 w-4 accent-[#613ae5]"
              />
              Repeat this entry
            </label>
            {watchedManualRecurrence !== "none" ? (
              <section className="grid gap-3 rounded-xl border border-[#eee8dc] bg-[#fcf9f5] p-3.5">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#29213d]">
                  <span>Every</span>
                  <Input
                    type="number"
                    min={1}
                    max={52}
                    aria-label="Repeat interval"
                    className="w-20"
                    value={watchedRecurrenceInterval}
                    onChange={(event) =>
                      manualForm.setValue(
                        "recurrenceInterval",
                        Math.max(1, Math.min(52, Number(event.target.value) || 1))
                      )
                    }
                  />
                  <Select
                    aria-label="Repeat unit"
                    value={
                      watchedManualRecurrence === "weekly" || watchedManualRecurrence === "custom"
                        ? "week"
                        : "day"
                    }
                    className="w-36"
                    onChange={(event) => {
                      const nextUnit = event.target.value;
                      manualForm.setValue("recurrence", nextUnit === "week" ? "weekly" : "daily");
                      if (nextUnit === "week" && !manualRecurrenceDays.length) {
                        const baseDay = watchedManualDay || selectedDay;
                        setManualRecurrenceDays([new Date(`${baseDay}T12:00:00`).getDay()]);
                      }
                    }}
                  >
                    <option value="day">day(s)</option>
                    <option value="week">week(s)</option>
                  </Select>
                </div>
                {(watchedManualRecurrence === "weekly" || watchedManualRecurrence === "custom") ? (
                  <div className="grid gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="w-fit"
                      onClick={() => {
                        if (watchedManualRecurrence === "custom") {
                          manualForm.setValue("recurrence", "weekly");
                        } else {
                          manualForm.setValue("recurrence", "custom");
                          if (!manualRecurrenceDays.length) {
                            const baseDay = watchedManualDay || selectedDay;
                            setManualRecurrenceDays([new Date(`${baseDay}T12:00:00`).getDay()]);
                          }
                        }
                      }}
                    >
                      {watchedManualRecurrence === "custom" ? "Use start weekday" : "Choose weekdays"}
                    </Button>
                    {watchedManualRecurrence === "custom" ? (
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
                              {label}
                            </label>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <div className="grid gap-3 sm:grid-cols-[minmax(180px,1fr)_auto] sm:items-end">
                  <Field
                    label="End date (optional; blank defaults to 4 weeks)"
                    error={manualForm.formState.errors.recurrenceUntil?.message}
                  >
                    <Input
                      aria-label="End date (optional; blank defaults to 4 weeks)"
                      type="date"
                      min={watchedManualDay || selectedDay}
                      invalid={Boolean(manualForm.formState.errors.recurrenceUntil)}
                      value={watchedRecurrenceUntil}
                      onChange={(event) =>
                        manualForm.setValue("recurrenceUntil", event.target.value, {
                          shouldValidate: true,
                        })
                      }
                    />
                  </Field>
                  <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm font-medium text-[#29213d]">
                    <input
                      type="checkbox"
                      checked={watchedSkipNonWorkingDays}
                      onChange={(event) =>
                        manualForm.setValue("skipNonWorkingDays", event.target.checked)
                      }
                      className="h-4 w-4 accent-[#f97316]"
                    />
                    Skip non-working days
                  </label>
                </div>
                <div className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff] px-3 py-2.5 text-xs text-[#1e3a8a]">
                  <p className="font-semibold">
                    Repeats every {watchedRecurrenceInterval} {watchedManualRecurrence === "daily" ? "day(s)" : "week(s)"}, starting {formatDateDMY(watchedManualDay || selectedDay)} — through {watchedRecurrenceUntil ? formatDateDMY(watchedRecurrenceUntil) : `${formatDateDMY(addLocalDays(watchedManualDay || selectedDay, DEFAULT_RECURRENCE_DAYS))} (4-week default)`}
                    {watchedSkipNonWorkingDays ? ", skipping non-working days" : ""}.
                  </p>
                  <p className="mt-2 border-t border-[#bfdbfe] pt-2">
                    Planned rows are created for matching days through the end date, or for 4 weeks if left blank.
                  </p>
                </div>
              </section>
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

      {/* Over 8h Warning Modal */}
      <Dialog open={Boolean(over8Warning)} onOpenChange={(o) => !o && restoreOver8Entry()}>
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
              onClick={restoreOver8Entry}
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
              let mergedExisting = false;
              await mutation.mutateAsync((draft) => {
                if (changeDateTarget.kind === "entry") {
                  const movedId = changeDateTarget.entry.id;
                  const target = draft.entries.find((e) => e.id === movedId);
                  if (target) {
                    const existingOnTargetDay = draft.entries.find(
                      (e) =>
                        e.id !== movedId &&
                        e.person === CURRENT_USER &&
                        e.day === changeDateValue &&
                        e.project === target.project &&
                        e.task === target.task
                    );
                    if (existingOnTargetDay) {
                      mergeEntryDuration(existingOnTargetDay, target.seconds, {
                        notes: target.notes,
                        recurrence: target.recurrence,
                        recurrenceDays: target.recurrenceDays,
                        recurrenceUntil: target.recurrenceUntil,
                        recurrenceInterval: target.recurrenceInterval,
                        skipNonWorkingDays: target.skipNonWorkingDays,
                      });
                      draft.entries = draft.entries.filter((e) => e.id !== movedId);
                      if (draft.activeTimer?.sourceKey === `entry:${movedId}`) {
                        draft.activeTimer.sourceKey = `entry:${existingOnTargetDay.id}`;
                      }
                      mergedExisting = true;
                    } else {
                      target.day = changeDateValue;
                    }
                  }
                } else {
                  const movedRow = changeDateTarget.row;
                  const targetWeek = weekStartKey(changeDateValue);
                  const duplicateRowExists =
                    draft.timesheetRows.some(
                      (r) =>
                        r !== movedRow &&
                        r.week === targetWeek &&
                        r.day === changeDateValue &&
                        r.project === movedRow.project &&
                        r.task === movedRow.task
                    ) ||
                    draft.entries.some(
                      (e) =>
                        e.person === CURRENT_USER &&
                        e.day === changeDateValue &&
                        e.project === movedRow.project &&
                        e.task === movedRow.task
                    );
                  if (duplicateRowExists) {
                    draft.timesheetRows = draft.timesheetRows.filter(
                      (r) =>
                        !(
                          r.week === movedRow.week &&
                          r.day === movedRow.day &&
                          r.project === movedRow.project &&
                          r.task === movedRow.task
                        )
                    );
                  } else {
                    const target = draft.timesheetRows.find(
                      (r) =>
                        r.week === movedRow.week &&
                        r.day === movedRow.day &&
                        r.project === movedRow.project &&
                        r.task === movedRow.task
                    );
                    if (target) {
                      target.day = changeDateValue;
                      target.week = targetWeek;
                    }
                  }
                }
              });
              const movedDay = changeDateValue;
              setChangeDateTarget(null);
              notify(
                mergedExisting
                  ? `Merged into existing entry on ${formatDateDMY(movedDay)}.`
                  : `Moved to ${formatDateDMY(movedDay)}.`
              );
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

      <Dialog open={Boolean(startTimerDialogDay)} onOpenChange={(open) => !open && setStartTimerDialogDay(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start a timer</DialogTitle>
            <DialogDescription>
              Choose an open task. A planned row will be added for {startTimerDialogDay ? formatDateDMY(startTimerDialogDay) : "this day"}; time is recorded when you stop the timer.
            </DialogDescription>
          </DialogHeader>
          <Field label="Task">
            <Select value={startTimerTaskId} onChange={(event) => setStartTimerTaskId(event.target.value)}>
              {assignedProjects.map((project) => {
                const options = state.tasks.filter((task) => !task.deleted && task.status === "open" && task.project === project.id);
                if (!options.length) return null;
                return <optgroup key={project.id} label={project.name}>{options.map((task) => <option key={task.id} value={task.id}>{task.name}</option>)}</optgroup>;
              })}
            </Select>
          </Field>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setStartTimerDialogDay(null)}>Cancel</Button>
            <Button onClick={() => void confirmStartTimerForDay()}>Start timer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(pastTimerPrompt)} onOpenChange={(open) => !open && setPastTimerPrompt(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>This is not today’s timesheet</DialogTitle>
            <DialogDescription>
              The timer starts now and is recorded today. Choose whether to keep viewing this date or switch to today.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-col sm:items-stretch">
            <Button type="button" variant="secondary" onClick={() => setPastTimerPrompt(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void startPastDateTimer(pastTimerPrompt, false)}
            >
              Yes, start this timer
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void startPastDateTimer(pastTimerPrompt, true)}
            >
              Start timer on today’s date
            </Button>
          </DialogFooter>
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
                  const sourceKey = `entry:${id}`;
                  await mutation.mutateAsync((draft) => {
                    draft.entries = draft.entries.filter((e) => e.id !== id);
                    if (draft.activeTimer?.sourceKey === sourceKey) {
                      draft.activeTimer = null;
                      draft.pendingEntry = null;
                    }
                  });
                  setDeleteConfirmEntry(null);
                  notify("Time entry deleted.");
                } else if (deleteConfirmRow) {
                  const row = deleteConfirmRow;
                  const sourceKey = `row:${row.week}:${row.day}:${row.project}:${row.task}`;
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
                    if (draft.activeTimer?.sourceKey === sourceKey) {
                      draft.activeTimer = null;
                      draft.pendingEntry = null;
                    }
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
