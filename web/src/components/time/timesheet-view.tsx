"use client";

import { CalendarPlus, Copy, Info, Play, Plus, Repeat2, Square, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { DragEvent, PointerEvent as ReactPointerEvent } from "react";
import { TimesheetRowActions } from "@/components/time/timesheet-row-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import {
  addLocalDays,
  COMPLETED_TASK_LOCK,
  hasRunningTaskTimer,
  isHistoricalTaskLocked,
  localDayKey,
  plannedRowKey,
  RUNNING_TIMER_DELETE_LOCK,
  weekStartKey,
} from "@/lib/timesheet";
import type { ActiveTimer, Project, Task, TimeEntry, TimesheetRow } from "@/lib/types";
import { cn, DAILY_TIME_TARGET_SECONDS, formatShortDateDM } from "@/lib/utils";

const duration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
};

const timerStartedLabel = (timer: ActiveTimer) =>
  new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(
    new Date(timer.start)
  );

const weekdayShort = (day: string) =>
  new Intl.DateTimeFormat("en", { weekday: "short" }).format(new Date(`${day}T12:00:00`));

const CALENDAR_HOUR_HEIGHT = 48;
const SCROLL_AREA = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent lg:min-h-0 lg:flex-1 lg:overflow-auto";
const ROW_LAYOUT = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-ds-sm gap-y-ds-xxs px-ds-sm py-ds-sm sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:px-ds-base";
const ROW_TIME = "col-start-1 row-start-2 flex min-w-0 flex-wrap items-baseline gap-x-ds-xs gap-y-ds-xxs tabular-nums sm:col-start-2 sm:row-start-1 sm:justify-end sm:gap-x-ds-base";
const ROW_ACTIONS = "col-start-2 row-span-2 row-start-1 flex items-center gap-ds-xs sm:col-start-3 sm:row-span-1";
const SECONDARY_ACTION = "border-line bg-surface text-foreground hover:bg-surface-muted";
/** Start timer: tinted primary so it stands out from the row's other actions. */
const START_TIMER_STYLE = "border-ds-primary-border bg-ds-primary-bg font-ds-strong text-ds-primary-text-active hover:bg-ds-primary-bg-hover";
const STOP_TIMER_STYLE = "border-ds-error bg-ds-error text-white hover:bg-ds-error-hover";

const RECURRENCE_LABELS: Record<NonNullable<TimeEntry["recurrence"]>, string> = {
  none: "Doesn't repeat",
  daily: "Daily",
  weekly: "Weekly",
  custom: "Custom",
};

function TimerActionIcon({ active, paused }: { active: boolean; paused: boolean }) {
  if (!active) return <Play className="size-3.5" aria-hidden="true" />;

  return (
    <span className="relative grid size-ds-base shrink-0 place-items-center" aria-hidden="true">
      {!paused ? (
        <span className="pointer-events-none absolute inset-0.5 rounded-ds-full border border-white/75 motion-safe:animate-ping motion-safe:[animation-duration:1.6s] motion-reduce:hidden" />
      ) : null}
      <Square className="relative size-ds-sm" />
    </span>
  );
}

function InfoTooltip({
  icon: Icon,
  label,
  message,
  className,
}: {
  icon: typeof Info;
  label: string;
  message: string;
  className: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number>(undefined);
  const [open, setOpen] = useState(false);

  const show = () => {
    window.clearTimeout(hideTimer.current);
    setOpen(true);
  };
  const hide = () => {
    window.clearTimeout(hideTimer.current);
    setOpen(false);
  };
  const scheduleHide = () => {
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setOpen(false), 150);
  };

  useEffect(() => () => window.clearTimeout(hideTimer.current), []);

  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const anchor = trigger.current?.getBoundingClientRect();
      const popup = tooltip.current;
      if (!anchor || !popup) return;

      const { width, height } = popup.getBoundingClientRect();
      const left = Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8));
      const top = anchor.bottom + 6 + height <= window.innerHeight - 8
        ? anchor.bottom + 6
        : Math.max(8, anchor.top - height - 6);
      popup.style.left = `${left}px`;
      popup.style.top = `${top}px`;
    };

    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    window.addEventListener("keydown", dismissOnEscape);

    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open, message]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={scheduleHide}
        onFocus={show}
        onBlur={hide}
        onClick={show}
        className={`inline-flex size-ds-md shrink-0 items-center justify-center rounded-ds-full focus-visible:outline-2 focus-visible:outline-ds-primary ${className}`}
      >
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
      {open && createPortal(
        <div
          ref={tooltip}
          id={id}
          role="tooltip"
          onMouseEnter={show}
          onMouseLeave={scheduleHide}
          className="fixed z-[100] w-max max-w-[min(18rem,calc(100vw-1rem))] whitespace-pre-wrap rounded-ds-lg border border-line bg-surface px-ds-sm py-ds-xs text-left text-ds-sm font-normal text-foreground shadow-ds-secondary"
        >
          {message}
        </div>,
        document.body
      )}
    </>
  );
}

function DailyTotal({
  seconds,
  leaveDay,
}: {
  seconds: number;
  leaveDay?: string;
}) {
  const showTarget = Boolean(leaveDay);
  const difference = seconds - DAILY_TIME_TARGET_SECONDS;
  const showWarning = seconds >= 60 && difference !== 0;
  const minutes = Math.round(Math.abs(difference) / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  const amount = minutes === 0
    ? "Less than 1m"
    : [hours && `${hours}h`, remainingMinutes && `${remainingMinutes}m`].filter(Boolean).join(" ");
  const short = difference < 0;

  return (
    <span className={cn("inline-flex items-center gap-ds-xxs tabular-nums", showTarget && "flex-wrap gap-x-ds-xs")}>
      <span className={cn("font-medium text-foreground", showTarget && "text-ds-h3 leading-8")}>
        {duration(seconds)}
        {showTarget && (
          <span className="ml-ds-xs text-ds-base font-normal text-muted">/ {duration(DAILY_TIME_TARGET_SECONDS)}</span>
        )}
      </span>
      {showWarning && (
        <span className="inline-flex items-center gap-ds-xxs text-amber-800">
          <InfoTooltip
            icon={TriangleAlert}
            label={short ? "Below the daily 8h target" : "Above the daily 8h target"}
            message={short
              ? `${amount} short of 8h. Please log more work or request leave.`
              : `${amount} over the 8h daily target. Please review your logged time.`}
            className="text-amber-700 hover:bg-amber-50 focus-visible:bg-amber-50"
          />
          {showTarget && <span className="text-ds-sm font-medium">{amount} {short ? "short" : "over"}</span>}
        </span>
      )}
      {showWarning && short && leaveDay && (
        <Link
          href={{ pathname: "/leave", query: { day: leaveDay } }}
          className="text-ds-sm font-medium text-accent-hover underline decoration-accent/40 underline-offset-2 hover:decoration-accent-hover"
        >
          Request time off
        </Link>
      )}
    </span>
  );
}

function TaskLink({
  task,
  project,
  fallback,
  className,
}: {
  task?: Task;
  project?: Project;
  fallback: string;
  className: string;
}) {
  if (!task || task.deleted || !project) return <span className={className}>{task?.name ?? fallback}</span>;

  return (
    <Link
      href={{ pathname: "/projects", query: { project: project.id, task: task.id } }}
      draggable={false}
      className={`underline decoration-current/40 underline-offset-2 hover:decoration-current ${className}`}
    >
      {task.name}
    </Link>
  );
}

function TaskLabel({ task, project, taskId, projectId }: {
  task?: Task;
  project?: Project;
  taskId: string;
  projectId: string;
}) {
  return (
    <>
      <span className="flex items-center gap-ds-xxs font-semibold text-foreground">
        <TaskLink task={task} project={project} fallback={taskId} className="font-semibold text-ds-primary-text-active" />
        {task && (
          <InfoTooltip
            icon={Info}
            label={`Task description for ${task.name}`}
            message={task.description?.trim() || "No task description yet."}
            className="text-muted hover:bg-accent-soft hover:text-accent-hover focus-visible:bg-accent-soft"
          />
        )}
      </span>
      <span className="block text-ds-sm font-normal text-muted">{project?.name ?? projectId}</span>
    </>
  );
}

type Props = {
  period: "day" | "week" | "month";
  selectedDay: string;
  entries: TimeEntry[];
  rows: TimesheetRow[];
  projects: Project[];
  tasks: Task[];
  activeTimer: ActiveTimer | null;
  activeElapsedLabel: string;
  onSelectDay(day: string): void;
  onAddTime(project: string, task: string, day: string): void;
  onConnectCalendar(): void;
  onOpenRecurring(): void;
  onEditEntry(entry: TimeEntry): void;
  onChangeEntryDate(entry: TimeEntry, day: string): void;
  onDeleteEntry(entry: TimeEntry): void;
  onChangeRowDate(row: TimesheetRow, day: string): void;
  onDeleteRow(row: TimesheetRow): void;
  onStartTimer(task: string, sourceKey: string, day: string): void;
  onStartTimerForDay(day: string): void;
  onCopyPreviousDay(day: string, week: string): void;
  onCopyPreviousWeek(week: string): void;
  onMoveEntry(entry: TimeEntry, day: string, startTime: string, endTime: string): void;
  onAddCalendarTime(day: string, startTime: string, endTime: string): void;
  lastSavedLabel?: string | null;
};

export function TimesheetView({
  period,
  selectedDay,
  entries,
  rows,
  projects,
  tasks,
  activeTimer,
  activeElapsedLabel,
  onSelectDay,
  onAddTime,
  onConnectCalendar,
  onOpenRecurring,
  onEditEntry,
  onChangeEntryDate,
  onDeleteEntry,
  onChangeRowDate,
  onDeleteRow,
  onStartTimer,
  onStartTimerForDay,
  onCopyPreviousDay,
  onCopyPreviousWeek,
  onMoveEntry,
  onAddCalendarTime,
  lastSavedLabel,
}: Props) {
  const today = localDayKey();
  const week = weekStartKey(selectedDay);
  const weekEnd = addLocalDays(week, 6);
  const days = Array.from({ length: 7 }, (_, index) => addLocalDays(week, index));
  const weekEntries = entries.filter((entry) => entry.day >= week && entry.day <= weekEnd);
  const dayEntries = weekEntries.filter((entry) => entry.day === selectedDay);
  const dayRows = rows.filter((row) => row.day === selectedDay && row.week === week);
  const missingRows = dayRows.filter(
    (row) => !dayEntries.some((entry) => entry.project === row.project && entry.task === row.task)
  );
  const dailyTotals = new Map<string, number>();
  for (const entry of weekEntries) {
    dailyTotals.set(entry.day, (dailyTotals.get(entry.day) ?? 0) + entry.seconds);
  }
  const dayTotal = dailyTotals.get(selectedDay) ?? 0;
  const weekTotal = weekEntries.reduce((sum, entry) => sum + entry.seconds, 0);
  const calendarViewport = useRef<HTMLDivElement>(null);
  const [calendarView, setCalendarView] = useState<"day" | "five-day" | "week">("week");
  const [calendarSelection, setCalendarSelection] = useState<{
    day: string;
    start: number;
    end: number;
  } | null>(null);
  const dragStartRef = useRef<{ day: string; minutes: number } | null>(null);
  const projectMap = new Map(projects.map((project) => [project.id, project]));
  const taskMap = new Map(tasks.map((task) => [task.id, task]));
  const timeFromMinutes = (minutes: number) => {
    const safeMinutes = Math.max(0, Math.min(23 * 60 + 59, minutes));
    return `${String(Math.floor(safeMinutes / 60)).padStart(2, "0")}:${String(
      safeMinutes % 60
    ).padStart(2, "0")}`;
  };
  const editLock = (item: Pick<TimeEntry, "day" | "task">) =>
    isHistoricalTaskLocked(item.day, today, taskMap.get(item.task)?.status) ? COMPLETED_TASK_LOCK : undefined;
  const deleteLock = (item: Pick<TimeEntry, "day" | "project" | "task">) =>
    editLock(item) ?? (hasRunningTaskTimer(activeTimer, item) ? RUNNING_TIMER_DELETE_LOCK : undefined);

  const handleCalendarDrop = (event: DragEvent<HTMLDivElement>, day: string) => {
    event.preventDefault();
    const entry = weekEntries.find((item) => item.id === event.dataTransfer.getData("text/plain"));
    if (!entry || editLock(entry)) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
    const startMinutes = Math.floor((ratio * 24 * 60) / 15) * 15;
    const endMinutes = Math.min(23 * 60 + 59, startMinutes + Math.max(15, Math.round(entry.seconds / 60)));
    const startTime = timeFromMinutes(startMinutes);
    const endTime = timeFromMinutes(endMinutes);
    onMoveEntry(entry, day, startTime, endTime);
  };
  const calendarDays =
    calendarView === "day" ? [selectedDay] : calendarView === "five-day" ? days.slice(0, 5) : days;
  const calendarEntries = weekEntries.filter((entry) => calendarDays.includes(entry.day));
  const calendarRangeStart = calendarDays[0];
  const calendarStartTime = calendarEntries.reduce<string | null>(
    (first, entry) => first === null || entry.startTime < first ? entry.startTime : first,
    null,
  ) ?? "08:00";

  useLayoutEffect(() => {
    const viewport = calendarViewport.current;
    if (period !== "month" || !viewport || !window.matchMedia("(min-width: 64rem)").matches) return;

    const [hour, minute] = calendarStartTime.split(":").map(Number);
    // The day labels are sticky, so this offset places the first working hour just below them.
    viewport.scrollTop = (hour + minute / 60) * CALENDAR_HOUR_HEIGHT;
  }, [period, calendarView, calendarRangeStart, calendarStartTime]);
  const calendarTotal = calendarEntries.reduce((sum, entry) => sum + entry.seconds, 0);
  const calendarGridStyle = {
    gridTemplateColumns: `52px repeat(${calendarDays.length}, minmax(120px, 1fr))`,
    minWidth: 52 + calendarDays.length * 120,
  };
  const minuteAtPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(24 * 60, Math.floor(((event.clientY - bounds.top) / bounds.height) * 24 * 60)));
  };
  const beginCalendarSelection = (event: ReactPointerEvent<HTMLDivElement>, day: string) => {
    if (event.pointerType === "touch" || (event.target as HTMLElement).closest("button, a")) return;
    const minutes = minuteAtPointer(event);
    dragStartRef.current = { day, minutes };
    setCalendarSelection({ day, start: minutes, end: minutes });
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const updateCalendarSelection = (event: ReactPointerEvent<HTMLDivElement>, day: string) => {
    if (dragStartRef.current?.day !== day) return;
    const end = minuteAtPointer(event);
    setCalendarSelection({
      day,
      start: Math.min(dragStartRef.current.minutes, end),
      end: Math.max(dragStartRef.current.minutes, end),
    });
  };
  const finishCalendarSelection = (event: ReactPointerEvent<HTMLDivElement>, day: string) => {
    const selection = dragStartRef.current;
    if (!selection || selection.day !== day) return;
    const end = minuteAtPointer(event);
    const startMinute = Math.min(
      1425,
      Math.floor(Math.min(selection.minutes, end) / 15) * 15
    );
    const endMinute = Math.min(
      1439,
      Math.max(startMinute + 15, Math.ceil(Math.max(selection.minutes, end) / 15) * 15)
    );
    dragStartRef.current = null;
    setCalendarSelection(null);
    if (endMinute - startMinute < 14) return;
    onAddCalendarTime(day, timeFromMinutes(startMinute), timeFromMinutes(endMinute));
  };
  const taskRows = new Map<string, { project: string; task: string }>();
  for (const entry of weekEntries)
    taskRows.set(`${entry.project}:${entry.task}`, { project: entry.project, task: entry.task });
  for (const row of rows.filter((item) => item.week === week))
    taskRows.set(`${row.project}:${row.task}`, { project: row.project, task: row.task });

  const timerButtonTitle = (
    task: Task | undefined,
    timerIsActive: boolean
  ): string => {
    if (timerIsActive && activeTimer) {
      return `Timer started at ${timerStartedLabel(activeTimer)} · elapsed ${activeElapsedLabel}`;
    }
    if (!task || task.deleted) return "This task is no longer available.";
    if (task.status !== "open") return "Completed tasks cannot be timed with the timer.";
    if (activeTimer) {
      return `Start this task. The running timer for ${
        taskMap.get(activeTimer.task)?.name ?? activeTimer.task
      } (${activeElapsedLabel}) will stop and save automatically.`;
    }
    return "Start timing this task.";
  };

  const entryRow = (entry: TimeEntry) => {
    const task = taskMap.get(entry.task);
    const project = projectMap.get(entry.project);
    const sourceKey = `entry:${entry.id}`;
    const timerIsActive =
      activeTimer?.task === entry.task && activeTimer.sourceKey === sourceKey;
    const activeTimerDay = activeTimer ? localDayKey(new Date(activeTimer.start)) : "";
    const isSameDayActive = timerIsActive && entry.day === activeTimerDay;
    const startLabel = timerIsActive ? "Stop" : "Start";
    const timerTitle = timerButtonTitle(task, timerIsActive);
    return (
      <div
        key={entry.id}
        className={cn(ROW_LAYOUT, timerIsActive && "bg-accent-soft")}
      >
        <div className="min-w-0">
          <TaskLabel task={task} project={project} taskId={entry.task} projectId={entry.project} />
        </div>
        <div className={ROW_TIME}>
          {entry.recurrence && entry.recurrence !== "none" && (
            <Badge variant="muted" className="bg-surface-muted text-ds-xxs text-muted">
              {RECURRENCE_LABELS[entry.recurrence]}
            </Badge>
          )}
          <span className="text-ds-sm text-muted">{entry.startTime}–{entry.endTime}</span>
          <strong className={cn("min-w-ds-xxl text-right text-ds-base font-semibold", timerIsActive ? "text-ds-primary-text-active" : "text-foreground")}>
            {isSameDayActive ? (
              activeElapsedLabel
            ) : timerIsActive ? (
              <>
                <span>{duration(entry.seconds)}</span>
                <span className="block text-ds-xxs font-medium text-ds-primary-text-active">
                  +{activeElapsedLabel} today
                </span>
              </>
            ) : (
              duration(entry.seconds)
            )}
          </strong>
        </div>
        <div className={ROW_ACTIONS}>
          <Button
            size="sm"
            variant={timerIsActive ? "danger" : "secondary"}
            className={cn("h-ds-control-lg sm:h-ds-xl", timerIsActive ? STOP_TIMER_STYLE : START_TIMER_STYLE)}
            disabled={!timerIsActive && (!task || task.deleted || task.status !== "open")}
            aria-label={`${startLabel} ${task?.name ?? "task"}`}
            title={timerTitle}
            onClick={() => (task || timerIsActive) && onStartTimer(entry.task, sourceKey, entry.day)}
          >
            <TimerActionIcon active={timerIsActive} paused={Boolean(activeTimer?.pausedAt)} />
            {startLabel}
          </Button>
          <TimesheetRowActions
            name={task?.name ?? entry.task}
            day={entry.day}
            editLock={editLock(entry)}
            deleteLock={deleteLock(entry)}
            onEdit={() => onEditEntry(entry)}
            onChangeDate={(day) => onChangeEntryDate(entry, day)}
            onDelete={() => onDeleteEntry(entry)}
          />
        </div>
      </div>
    );
  };

  return (
    <Card className="flex min-w-0 flex-col overflow-hidden rounded-ds-xl border-line bg-surface shadow-none lg:min-h-56 lg:flex-1">
      <CardContent className="flex min-h-0 flex-1 flex-col p-0">
        {period === "day" ? (
          <>
            <div className="grid shrink-0 gap-ds-xs border-b border-line px-ds-xs py-ds-xs sm:grid-cols-[minmax(0,1fr)_auto] sm:px-ds-base">
              <div className="grid min-w-0 grid-cols-7 gap-ds-xxs" role="group" aria-label="Days of the week">
                {days.map((day) => {
                  const total = dailyTotals.get(day) ?? 0;
                  const active = day === selectedDay;
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={active}
                      aria-current={day === today ? "date" : undefined}
                      onClick={() => onSelectDay(day)}
                      className="grid min-h-ds-xxl min-w-0 cursor-pointer content-center gap-ds-xxs rounded-ds-lg px-ds-xxs text-center font-normal text-ds-text transition-colors aria-[current=date]:font-ds-strong outline-none hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent aria-pressed:bg-accent-soft"
                    >
                      <span className="text-ds-xs sm:text-ds-sm">{weekdayShort(day)} {Number(day.slice(8))}</span>
                      <span className="text-ds-base tabular-nums">{duration(total)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-ds-xs border-t border-line px-ds-xs pt-ds-xs text-ds-sm text-muted sm:min-w-24 sm:flex-col sm:justify-center sm:gap-ds-xxs sm:border-t-0 sm:border-l sm:px-ds-sm sm:pt-0">
                <span>Week total</span>
                <strong className="text-ds-base font-ds-strong tabular-nums text-ds-text">{duration(weekTotal)}</strong>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-ds-xs border-b border-line px-ds-sm py-ds-sm sm:px-ds-base">
              <div>
                <p className="text-ds-sm font-medium text-muted">Daily total</p>
                <DailyTotal seconds={dayTotal} leaveDay={selectedDay} />
              </div>
              <Button
                size="sm"
                variant="secondary"
                className={cn("h-ds-control-lg sm:h-ds-xl", SECONDARY_ACTION)}
                onClick={onOpenRecurring}
                title="Add a task to repeat on selected weekdays"
              >
                <Repeat2 className="size-3.5" aria-hidden="true" />
                Recurring
              </Button>
            </div>

            <div className={SCROLL_AREA} role="region" aria-label="Daily time entries" tabIndex={0}>
              {dayEntries.length || missingRows.length ? (
                <div className="divide-y divide-line">
                  {dayEntries.map(entryRow)}
                  {missingRows.map((row) => {
                    const task = taskMap.get(row.task);
                    const project = projectMap.get(row.project);
                    const sourceKey = plannedRowKey(row);
                    const timerIsActive =
                      activeTimer?.task === row.task && activeTimer.sourceKey === sourceKey;
                    const timerTitle = timerButtonTitle(task, timerIsActive);
                    return (
                      <div key={`${row.project}:${row.task}`} className={cn(ROW_LAYOUT, timerIsActive && "bg-accent-soft")}>
                        <div className="min-w-0">
                          <TaskLabel task={task} project={project} taskId={row.task} projectId={row.project} />
                        </div>
                        <div className={ROW_TIME}>
                          <strong className={cn("min-w-ds-xxl text-right text-ds-base font-medium", timerIsActive ? "text-ds-primary-text-active" : "text-muted")}>
                            {timerIsActive ? activeElapsedLabel : "0:00"}
                          </strong>
                        </div>
                        <div className={ROW_ACTIONS}>
                          <Button
                            size="sm"
                            variant={timerIsActive ? "danger" : "secondary"}
                            className={cn("h-ds-control-lg sm:h-ds-xl", timerIsActive ? STOP_TIMER_STYLE : START_TIMER_STYLE)}
                            disabled={!timerIsActive && (!task || task.deleted || task.status !== "open")}
                            aria-label={`${timerIsActive ? "Stop" : "Start"} ${task?.name ?? row.task}`}
                            title={timerTitle}
                            onClick={() => (task || timerIsActive) && onStartTimer(row.task, sourceKey, row.day)}
                          >
                            <TimerActionIcon active={timerIsActive} paused={Boolean(activeTimer?.pausedAt)} />
                            {timerIsActive ? "Stop" : "Start"}
                          </Button>
                          <TimesheetRowActions
                            name={task?.name ?? row.task}
                            day={row.day}
                            editLock={editLock(row)}
                            deleteLock={deleteLock(row)}
                            onEdit={() => onAddTime(row.project, row.task, row.day)}
                            onChangeDate={(day) => onChangeRowDate(row, day)}
                            onDelete={() => onDeleteRow(row)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid justify-items-center gap-ds-sm px-ds-base py-ds-xl text-center">
                  <p className="text-ds-base text-muted">No time entries for this day.</p>
                  <Button size="sm" variant="secondary" className={cn("h-ds-control-lg sm:h-ds-xl", SECONDARY_ACTION)} onClick={() => onStartTimerForDay(selectedDay)}>
                    <Play className="size-3.5" aria-hidden="true" />
                    Start timer
                  </Button>
                </div>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-ds-xs border-t border-line bg-background px-ds-sm py-ds-xs sm:px-ds-base">
              <Button
                variant="secondary"
                size="sm"
                className={cn("h-ds-control-lg sm:h-ds-xl", SECONDARY_ACTION)}
                onClick={() => onCopyPreviousDay(selectedDay, week)}
              >
                <Copy className="size-3.5" aria-hidden="true" />
                Copy tasks from previous day
              </Button>
              {lastSavedLabel ? <p className="text-ds-sm text-muted">Last saved at {lastSavedLabel}</p> : null}
            </div>
          </>
        ) : null}

        {period === "week" ? (
          <>
            <div className={cn("overflow-x-auto", SCROLL_AREA)} role="region" aria-label="Weekly timesheet" tabIndex={0}>
              <table className="w-full min-w-[820px] border-separate border-spacing-0 text-ds-base lg:h-full">
                <thead className="lg:sticky lg:top-0 lg:z-20">
                  <tr className="bg-background [&>th]:border-b [&>th]:border-line lg:h-px">
                    <th scope="col" className="sticky left-0 z-10 bg-background px-ds-sm py-ds-sm text-left text-ds-sm font-medium text-muted">
                      Task / project
                    </th>
                    {days.map((day) => {
                      const isSelected = day === selectedDay;
                      const isToday = day === today;
                      return (
                        <th key={day} scope="col" className={cn("bg-background px-ds-xs py-ds-xs text-center text-ds-sm", isToday && "bg-accent-soft")}>
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            aria-current={isToday ? "date" : undefined}
                            onClick={() => onSelectDay(day)}
                            className={cn(
                              "cursor-pointer whitespace-nowrap rounded-ds-base px-ds-xs py-ds-xs text-ds-sm font-medium text-muted outline-none transition-colors hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-accent",
                              (isToday || isSelected) && "text-accent-hover",
                              isSelected && "bg-accent-soft hover:bg-accent-soft",
                            )}
                          >
                            {isToday ? "Today · " : ""}{weekdayShort(day)} {formatShortDateDM(day)}
                          </button>
                        </th>
                      );
                    })}
                    <th scope="col" className="border-l bg-background px-ds-base py-ds-sm text-right text-ds-sm font-semibold whitespace-nowrap text-foreground">
                      Week total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from(taskRows.values()).map(({ project, task }) => {
                    const taskInfo = taskMap.get(task);
                    const taskEntries = weekEntries.filter(
                      (entry) => entry.project === project && entry.task === task
                    );
                    const total = taskEntries.reduce((sum, entry) => sum + entry.seconds, 0);
                    return (
                      <tr key={`${project}:${task}`} className="[&>*]:border-b [&>*]:border-line lg:h-px">
                        <th scope="row" className="sticky left-0 z-10 w-36 min-w-36 border-r border-line bg-surface px-ds-sm py-ds-sm text-left sm:w-52 sm:min-w-52">
                          <TaskLabel task={taskInfo} project={projectMap.get(project)} taskId={task} projectId={project} />
                        </th>
                        {days.map((day) => {
                          const dayItem = taskEntries.filter((entry) => entry.day === day);
                          const seconds = dayItem.reduce((sum, entry) => sum + entry.seconds, 0);
                          const isSelected = day === selectedDay;
                          const isToday = day === today;
                          const hasRow = dayItem.length > 0 || rows.some(
                            (row) => row.day === day && row.project === project && row.task === task,
                          );
                          const lock = hasRow ? editLock({ day, task }) : undefined;
                          return (
                            <td
                              key={day}
                              className={cn(
                                "px-ds-xs py-ds-xs text-center",
                                isToday ? "bg-accent-soft/40" : isSelected && "bg-background",
                              )}
                            >
                              <button
                                type="button"
                                disabled={Boolean(lock)}
                                title={lock}
                                aria-label={`Log ${
                                  projectMap.get(project)?.name ?? project
                                } ${taskInfo?.name ?? task} on ${day}, ${duration(seconds)}`}
                                onClick={() =>
                                  dayItem.length
                                    ? onEditEntry(dayItem[0])
                                    : onAddTime(project, task, day)
                                }
                                className={cn(
                                  "h-ds-xl min-w-ds-xxl cursor-pointer rounded-ds-base px-ds-xs text-ds-sm font-medium tabular-nums outline-none transition-colors enabled:hover:bg-surface-muted enabled:focus-visible:ring-2 enabled:focus-visible:ring-accent disabled:cursor-default disabled:text-muted",
                                  seconds ? "text-foreground" : "text-muted",
                                )}
                              >
                                {seconds ? duration(seconds) : <Plus className="mx-auto size-3.5" aria-hidden="true" />}
                              </button>
                            </td>
                          );
                        })}
                        <td className="border-l border-line px-ds-base text-right text-ds-base font-semibold tabular-nums text-foreground">
                          {duration(total)}
                        </td>
                      </tr>
                    );
                  })}
                  {taskRows.size === 0 ? (
                    <tr className="lg:h-px">
                      <td colSpan={9} className="py-ds-xl text-center text-ds-base text-muted">
                        <div className="grid justify-items-center gap-ds-sm">
                          <p>No time entries for this week.</p>
                          <Button size="sm" variant="secondary" className={cn("h-ds-control-lg sm:h-ds-xl", SECONDARY_ACTION)} onClick={() => onStartTimerForDay(today)}>
                            <Play className="size-3.5" aria-hidden="true" />
                            Start timer
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                  <tr aria-hidden="true" className="hidden lg:table-row">
                    <td className="sticky left-0 z-10 border-r border-line bg-surface" />
                    {days.map((day) => <td key={day} className={day === today ? "bg-accent-soft/40" : undefined} />)}
                    <td className="border-l border-line" />
                  </tr>
                </tbody>
                <tfoot className="lg:sticky lg:bottom-0 lg:z-20">
                  <tr className="bg-background font-semibold [&>*]:border-t [&>*]:border-line lg:h-px">
                    <th scope="row" className="sticky left-0 z-10 bg-background px-ds-sm py-ds-sm text-left text-ds-sm font-medium text-muted">Daily total</th>
                    {days.map((day) => (
                      <td key={day} className={cn("bg-background px-ds-xs py-ds-sm text-center", day === today && "bg-accent-soft")}>
                        <DailyTotal seconds={dailyTotals.get(day) ?? 0} />
                      </td>
                    ))}
                    <td className="border-l border-line bg-ds-fill-secondary px-ds-base py-ds-sm text-right font-ds-strong tabular-nums text-ds-text">
                      {duration(weekTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-ds-xs border-t border-line bg-background px-ds-sm py-ds-xs sm:px-ds-base">
              <Button
                size="sm"
                variant="secondary"
                className={cn("h-ds-control-lg sm:h-ds-xl", SECONDARY_ACTION)}
                onClick={() => onCopyPreviousWeek(week)}
              >
                <Copy className="size-3.5" aria-hidden="true" />
                Copy tasks from last week
              </Button>
              {lastSavedLabel ? <p className="text-ds-sm text-muted">Last saved at {lastSavedLabel}</p> : null}
            </div>
          </>
        ) : null}

        {period === "month" ? (
          <>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-ds-xs border-b border-line px-ds-sm py-ds-xs sm:px-ds-base">
              <Select
                aria-label="Calendar range"
                value={calendarView}
                onChange={(event) =>
                  setCalendarView(event.target.value as "day" | "five-day" | "week")
                }
                className="h-ds-control-lg w-32 border-line bg-surface text-foreground sm:h-9 sm:w-36"
              >
                <option value="day">Day view</option>
                <option value="five-day">5-day view</option>
                <option value="week">Week view</option>
              </Select>
              <Button size="sm" variant="secondary" className={cn("h-ds-control-lg sm:h-ds-xl", SECONDARY_ACTION)} onClick={onConnectCalendar}>
                <CalendarPlus className="size-3.5" aria-hidden="true" />
                Connect to Calendar
              </Button>
            </div>
            {calendarEntries.length === 0 ? (
              <div className="grid shrink-0 justify-items-center gap-ds-sm border-b border-line px-ds-base py-ds-xl text-center">
                <p className="text-ds-base text-muted">No time entries this week. Drag on the calendar to log a time range, or start a timer.</p>
                <Button size="sm" variant="secondary" className={cn("h-ds-control-lg sm:h-ds-xl", SECONDARY_ACTION)} onClick={() => onStartTimerForDay(today)}>
                  <Play className="size-3.5" aria-hidden="true" />
                  Start timer
                </Button>
              </div>
            ) : null}
            <div ref={calendarViewport} className={cn("overflow-x-auto", SCROLL_AREA)} role="region" aria-label="Calendar timesheet" tabIndex={0}>
              <div
                className="grid border-b border-line bg-background text-ds-sm lg:sticky lg:top-0 lg:z-30"
                style={calendarGridStyle}
              >
                <div />
                {calendarDays.map((day) => (
                  <div
                    key={day}
                    className={cn("border-l border-line px-ds-xs py-ds-xs text-muted", day === selectedDay && "bg-accent-soft/60 text-accent-hover")}
                  >
                    <button
                      type="button"
                      aria-pressed={day === selectedDay}
                      onClick={() => onSelectDay(day)}
                      className="-mx-ds-xxs block cursor-pointer rounded-ds-base px-ds-xxs text-left font-semibold transition-colors hover:bg-surface-muted"
                    >
                      {weekdayShort(day)} {formatShortDateDM(day)}
                    </button>
                    <div className="mt-ds-xxs text-ds-xs">
                      <DailyTotal seconds={dailyTotals.get(day) ?? 0} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid" style={calendarGridStyle}>
                <div className="text-right text-ds-sm text-muted">
                  {Array.from({ length: 24 }, (_, hour) => (
                    <div key={hour} className="h-ds-xxl border-b border-line pr-ds-xs pt-ds-xxs">
                      {String(hour).padStart(2, "0")}:00
                    </div>
                  ))}
                </div>
                {calendarDays.map((day) => {
                  const items = calendarEntries
                    .filter((entry) => entry.day === day)
                    .sort((left, right) => left.startTime.localeCompare(right.startTime));
                  const laneEnds: number[] = [];
                  const positionedItems = items.map((entry) => {
                    const [hour, minute] = entry.startTime.split(":").map(Number);
                    const startMinutes = hour * 60 + minute;
                    const visibleMinutes = Math.min(
                      24 * 60 - startMinutes,
                      Math.max(45, Math.ceil(entry.seconds / 60))
                    );
                    let lane = laneEnds.findIndex((end) => end <= startMinutes);
                    if (lane < 0) lane = laneEnds.length;
                    laneEnds[lane] = startMinutes + visibleMinutes;
                    return { entry, lane, startMinutes, visibleMinutes };
                  });
                  const laneCount = Math.max(1, laneEnds.length);
                  return (
                    <div
                      key={day}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => handleCalendarDrop(event, day)}
                      onPointerDown={(event) => beginCalendarSelection(event, day)}
                      onPointerMove={(event) => updateCalendarSelection(event, day)}
                      onPointerUp={(event) => finishCalendarSelection(event, day)}
                      className="relative h-[1152px] border-l border-line bg-surface"
                      style={{
                        backgroundImage:
                          "linear-gradient(to bottom, var(--line) 1px, transparent 1px)",
                        backgroundSize: `100% ${CALENDAR_HOUR_HEIGHT}px`,
                      }}
                    >
                      {Array.from({ length: 24 }, (_, hour) => (
                        <div
                          key={`${day}-${hour}`}
                          className="group/hour absolute left-0 right-0 z-[1] h-ds-xxl"
                          style={{ top: hour * CALENDAR_HOUR_HEIGHT }}
                        >
                          <button
                            type="button"
                            aria-label={`Add time on ${day} at ${String(hour).padStart(2, "0")}:00`}
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={() =>
                              onAddCalendarTime(
                                day,
                                `${String(hour).padStart(2, "0")}:00`,
                                `${String(Math.min(23, hour + 1)).padStart(2, "0")}:${hour === 23 ? "59" : "00"}`
                              )
                            }
                            className="absolute right-1 top-1 rounded-ds-sm border border-line bg-surface px-ds-xs py-ds-xxs text-ds-xxs font-medium text-accent-hover opacity-0 transition-opacity outline-none group-hover/hour:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            + Add time
                          </button>
                        </div>
                      ))}
                      {calendarSelection?.day === day && calendarSelection.end > calendarSelection.start ? (
                        <div
                          className="pointer-events-none absolute left-1 right-1 z-20 rounded-ds-base border border-accent bg-accent-soft/90 px-ds-xs py-ds-xxs text-ds-sm font-semibold text-accent-hover"
                          style={{
                            top: (calendarSelection.start / 60) * CALENDAR_HOUR_HEIGHT,
                            height: Math.max(24, ((calendarSelection.end - calendarSelection.start) / 60) * CALENDAR_HOUR_HEIGHT),
                          }}
                        >
                          {timeFromMinutes(calendarSelection.start)}–{timeFromMinutes(calendarSelection.end)}
                        </div>
                      ) : null}
                      {positionedItems.map(({ entry, lane, startMinutes, visibleMinutes }) => {
                        const top = (startMinutes / 60) * CALENDAR_HOUR_HEIGHT;
                        const height = (visibleMinutes / 60) * CALENDAR_HOUR_HEIGHT;
                        const task = taskMap.get(entry.task);
                        const project = projectMap.get(entry.project);
                        const lock = editLock(entry);
                        return (
                          <div
                            key={entry.id}
                            draggable={!lock}
                            onPointerDown={(event) => event.stopPropagation()}
                            onDragStart={(event) => {
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", entry.id);
                            }}
                            className={`absolute z-10 overflow-hidden rounded-ds-base border border-line border-l-2 border-l-accent bg-accent-soft text-left leading-tight text-foreground transition-colors hover:border-accent hover:bg-ds-primary-bg-hover ${
                              laneCount > 1 ? "px-ds-xxs py-ds-xxs text-ds-xxs" : "px-ds-xs py-ds-xxs text-ds-xs"
                            }`}
                            style={{
                              top,
                              height,
                              left: `calc(${(lane * 100) / laneCount}% + 2px)`,
                              width: `calc(${100 / laneCount}% - 4px)`,
                            }}
                          >
                            <button
                              type="button"
                              aria-label={`Edit time entry for ${task?.name ?? entry.task}`}
                              disabled={Boolean(lock)}
                              title={lock ?? "Edit time entry"}
                              onClick={() => onEditEntry(entry)}
                              className="absolute inset-0 cursor-pointer disabled:cursor-default focus-visible:-outline-offset-2 focus-visible:outline-accent"
                            />
                            <span className="pointer-events-none relative flex items-center justify-between gap-ds-xxs font-semibold">
                              <TaskLink
                                task={task}
                                project={project}
                                fallback={entry.task}
                                className="pointer-events-auto min-w-0 truncate"
                              />
                              <span className="shrink-0 tabular-nums">{duration(entry.seconds)}</span>
                            </span>
                            <span className="pointer-events-none relative block truncate">
                              {project?.name ?? entry.project}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-ds-xs border-t border-line bg-background px-ds-sm py-ds-sm text-ds-base sm:px-ds-base">
              <span className="font-medium text-muted">
                {calendarView === "day" ? "Day total" : calendarView === "five-day" ? "5-day total" : "Week total"} <strong className="ml-ds-xxs font-semibold tabular-nums text-accent-hover">{duration(calendarTotal)}</strong>
              </span>
              <span className="flex flex-wrap items-center gap-ds-base text-ds-sm text-muted">
                <span className="hidden sm:inline">Drag to log a time range or move an entry.</span>
                {lastSavedLabel ? <span>Last saved at {lastSavedLabel}</span> : null}
              </span>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
