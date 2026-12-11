"use client";

import { Calendar, Info, MoreVertical, Pencil, Play, Repeat2, Square, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { DragEvent, PointerEvent as ReactPointerEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ActiveTimer, Project, Task, TimeEntry, TimesheetRow } from "@/lib/types";
import { DAILY_TIME_TARGET_SECONDS, formatDateDMY, formatShortDateDM } from "@/lib/utils";

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;

const addDays = (day: string, amount: number) => {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return dayKey(date);
};

const weekStart = (day: string) =>
  addDays(day, -((new Date(`${day}T12:00:00`).getDay() + 6) % 7));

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

const weekdayLong = (day: string) =>
  new Intl.DateTimeFormat("en", { weekday: "long" }).format(new Date(`${day}T12:00:00`));

const RECURRENCE_LABELS: Record<NonNullable<TimeEntry["recurrence"]>, string> = {
  none: "Doesn't repeat",
  daily: "Daily",
  weekly: "Weekly",
  custom: "Custom",
};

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
        className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[#613ae5] ${className}`}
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
          className="fixed z-[100] w-max max-w-[min(18rem,calc(100vw-1rem))] whitespace-pre-wrap rounded-lg border border-[#e7e1f7] bg-white px-3 py-2 text-left text-xs font-normal text-[#29213d] shadow-lg"
        >
          {message}
        </div>,
        document.body
      )}
    </>
  );
}

function DailyTotal({ seconds }: { seconds: number }) {
  const difference = seconds - DAILY_TIME_TARGET_SECONDS;
  const minutes = Math.round(Math.abs(difference) / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  const amount = minutes === 0
    ? "Less than 1m"
    : [hours && `${hours}h`, remainingMinutes && `${remainingMinutes}m`].filter(Boolean).join(" ");
  const short = difference < 0;

  return (
    <span className="inline-flex items-center gap-1 align-middle">
      <span className="font-mono tabular-nums">{duration(seconds)}</span>
      {difference !== 0 && (
        <InfoTooltip
          icon={TriangleAlert}
          label={short ? "Below the daily 8h target" : "Above the daily 8h target"}
          message={short
            ? `${amount} short of 8h. Please log more work or request leave.`
            : `${amount} over the 8h daily target. Please review your logged time.`}
          className="text-amber-700 hover:bg-amber-50 focus-visible:bg-amber-50"
        />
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
  if (!task || !project) return <span className={className}>{task?.name ?? fallback}</span>;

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
      <span className="flex items-center gap-1 font-semibold text-[#29213d]">
        <TaskLink task={task} project={project} fallback={taskId} className="text-[#512ed0]" />
        {task && (
          <InfoTooltip
            icon={Info}
            label={`Task description for ${task.name}`}
            message={task.description?.trim() || "No task description yet."}
            className="text-[#786e90] hover:bg-[#efeaff] hover:text-[#512ed0] focus-visible:bg-[#efeaff]"
          />
        )}
      </span>
      <span className="block text-xs font-normal text-[#625878]">{project?.name ?? projectId}</span>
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
  onAddRow(): void;
  onOpenRecurring(): void;
  onEditEntry(entry: TimeEntry): void;
  onChangeEntryDate(entry: TimeEntry): void;
  onDeleteEntry(entry: TimeEntry): void;
  onChangeRowDate(row: TimesheetRow): void;
  onDeleteRow(row: TimesheetRow): void;
  onStartTimer(task: string, sourceKey: string, day: string): void;
  onStartTimerForDay(day: string): void;
  onCopyPreviousDay(day: string, week: string): void;
  onCopyPreviousWeek(week: string): void;
  onMoveEntry(entry: TimeEntry, day: string, startTime: string, endTime: string): void;
  onAddCalendarTime(day: string, startTime: string, endTime: string): void;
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
  onAddRow,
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
}: Props) {
  const today = dayKey(new Date());
  const week = weekStart(selectedDay);
  const weekEnd = addDays(week, 6);
  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index));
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
  const handleCalendarDrop = (event: DragEvent<HTMLDivElement>, day: string) => {
    event.preventDefault();
    const entry = weekEntries.find((item) => item.id === event.dataTransfer.getData("text/plain"));
    if (!entry) return;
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
  const calendarTotal = calendarEntries.reduce((sum, entry) => sum + entry.seconds, 0);
  const calendarGridColumns = `52px repeat(${calendarDays.length}, minmax(120px, 1fr))`;
  const minuteAtPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(24 * 60, Math.floor(((event.clientY - bounds.top) / bounds.height) * 24 * 60)));
  };
  const beginCalendarSelection = (event: ReactPointerEvent<HTMLDivElement>, day: string) => {
    if ((event.target as HTMLElement).closest("button, a")) return;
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
    if (!task) return "This task is no longer available.";
    if (task.status !== "open") return "Completed tasks cannot be timed with the timer.";
    if (timerIsActive && activeTimer) {
      return `Timer started at ${timerStartedLabel(activeTimer)} · elapsed ${activeElapsedLabel}`;
    }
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
    const activeTimerDay = activeTimer ? dayKey(new Date(activeTimer.start)) : "";
    const isSameDayActive = timerIsActive && entry.day === activeTimerDay;
    const startLabel = timerIsActive ? "Stop" : "Start";
    const TimerIcon = timerIsActive ? Square : Play;
    const timerTitle = timerButtonTitle(task, timerIsActive);
    return (
      <div
        key={entry.id}
        className="flex flex-wrap items-center gap-3 border-b border-[#eeebf4] px-5 py-3.5 last:border-0 sm:flex-nowrap"
      >
        <div className="min-w-0 flex-1">
          <TaskLabel task={task} project={project} taskId={entry.task} projectId={entry.project} />
        </div>
        {entry.recurrence && entry.recurrence !== "none" ? (
          <Badge variant="muted" className="text-[10px]">
            {RECURRENCE_LABELS[entry.recurrence]}
          </Badge>
        ) : null}
        <span className="font-mono text-xs text-[#786e90]">
          {entry.startTime}–{entry.endTime}
        </span>
        <strong className="min-w-16 text-right font-mono tabular-nums text-[#29213d]">
          {isSameDayActive ? (
            activeElapsedLabel
          ) : timerIsActive ? (
            <>
              <span>{duration(entry.seconds)}</span>
              <span className="block text-[10px] font-medium text-[#512ed0]">
                +{activeElapsedLabel} today
              </span>
            </>
          ) : (
            duration(entry.seconds)
          )}
        </strong>
        <Button
          size="sm"
          variant={timerIsActive ? "danger" : "default"}
          disabled={!timerIsActive && (!task || task.status !== "open")}
          aria-label={`${startLabel} ${task?.name ?? "task"}`}
          title={timerTitle}
          onClick={() => (task || timerIsActive) && onStartTimer(entry.task, sourceKey, entry.day)}
        >
          <TimerIcon className="h-3.5 w-3.5" />
          {startLabel}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon"
              variant="secondary"
              aria-label={`More actions for ${task?.name ?? entry.task}`}
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onEditEntry(entry)}>
              <Pencil className="mr-2 h-3.5 w-3.5 text-[#625878]" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onChangeEntryDate(entry)}>
              <Calendar className="mr-2 h-3.5 w-3.5 text-[#625878]" />
              Change date
            </DropdownMenuItem>
            <DropdownMenuItem destructive onSelect={() => onDeleteEntry(entry)}>
              <Trash2 className="mr-2 h-3.5 w-3.5" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  };

  return (
    <Card>
      <CardContent className="p-0">
        {period === "day" ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-[#e7e1f7] bg-[#faf8ff] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                {days.map((day) => {
                  const total = dailyTotals.get(day) ?? 0;
                  const active = day === selectedDay;
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSelectDay(day)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? "bg-[#efeaff] text-[#512ed0]"
                          : "bg-white text-[#625878] hover:bg-[#f2effa] hover:text-[#29213d]"
                      }`}
                    >
                      {weekdayShort(day)} {Number(day.slice(8))} · {duration(total)}
                    </button>
                  );
                })}
              </div>
              <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#625878]">
                Week total · {duration(weekTotal)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e7e1f7] px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-3">
                <strong className="text-[#29213d]">
                  {weekdayLong(selectedDay)}, {formatDateDMY(selectedDay)}
                </strong>
                <span className="text-sm font-medium text-[#625878]">
                  Daily total <DailyTotal seconds={dayTotal} />
                </span>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={onOpenRecurring}
                title="Add a task to repeat on selected weekdays"
              >
                <Repeat2 className="h-3.5 w-3.5" />
                Recurring
              </Button>
            </div>

            {dayEntries.length || missingRows.length ? (
              <>
                <div className="divide-y divide-[#eeebf4]">
                  {dayEntries.map(entryRow)}
                  {missingRows.map((row) => {
                    const task = taskMap.get(row.task);
                    const project = projectMap.get(row.project);
                    const sourceKey = `row:${week}:${row.day}:${row.project}:${row.task}`;
                    const timerIsActive =
                      activeTimer?.task === row.task && activeTimer.sourceKey === sourceKey;
                    const timerTitle = timerButtonTitle(task, timerIsActive);
                    return (
                      <div
                        key={`${row.project}:${row.task}`}
                        className="flex flex-wrap items-center gap-3 px-5 py-3.5 sm:flex-nowrap"
                      >
                        <div className="min-w-0 flex-1">
                          <TaskLabel task={task} project={project} taskId={row.task} projectId={row.project} />
                        </div>
                        <strong className="min-w-16 text-right font-mono text-[#8b81a3]">
                          {timerIsActive ? activeElapsedLabel : "0:00"}
                        </strong>
                        <Button
                          size="sm"
                          variant={timerIsActive ? "danger" : "default"}
                          disabled={!timerIsActive && (!task || task.status !== "open")}
                          aria-label={`${timerIsActive ? "Stop" : "Start"} ${task?.name ?? row.task}`}
                          title={timerTitle}
                          onClick={() => (task || timerIsActive) && onStartTimer(row.task, sourceKey, row.day)}
                        >
                          {timerIsActive ? (
                            <>
                              <Square className="h-3.5 w-3.5" />
                              Stop
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" />
                              Start
                            </>
                          )}
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              size="icon"
                              variant="secondary"
                              aria-label={`More actions for ${task?.name ?? row.task}`}
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() => onAddTime(row.project, row.task, selectedDay)}
                            >
                              <Pencil className="mr-2 h-3.5 w-3.5 text-[#625878]" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onChangeRowDate(row)}>
                              <Calendar className="mr-2 h-3.5 w-3.5 text-[#625878]" />
                              Change date
                            </DropdownMenuItem>
                            <DropdownMenuItem destructive onSelect={() => onDeleteRow(row)}>
                              <Trash2 className="mr-2 h-3.5 w-3.5" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e7e1f7] px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" onClick={onAddRow}>
                      Track Time
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onCopyPreviousDay(selectedDay, week)}
                    >
                      Copy tasks from previous day
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="grid justify-items-center gap-3 px-6 py-12 text-center">
                <Badge variant="muted">EMPTY DAY STATE · 0:00 LOGGED</Badge>
                <p className="text-base font-semibold text-[#29213d]">
                  No time entries on this day. Track time manually or start a timer.
                </p>
                <Button size="sm" variant="secondary" onClick={() => onStartTimerForDay(selectedDay)}>
                  <Play className="h-3.5 w-3.5" />
                  Start timer
                </Button>
                <div className="mt-1 flex flex-wrap justify-center gap-2.5">
                  <Button onClick={onAddRow}>+ Track time</Button>
                  <Button
                    variant="secondary"
                    onClick={() => onCopyPreviousDay(selectedDay, week)}
                  >
                    Copy tasks from previous day
                  </Button>
                </div>
              </div>
            )}
          </>
        ) : null}

        {period === "week" ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#e7e1f7] bg-[#faf8ff]">
                    <th scope="col" className="px-3 py-3.5 text-left text-xs font-bold text-[#625878]">
                      Task / project
                    </th>
                    {days.map((day) => {
                      const isSelected = day === selectedDay;
                      const isToday = day === today;
                      return (
                        <th key={day} scope="col" className={`px-1.5 py-2.5 text-center text-xs font-bold ${isToday ? "bg-[#f1edff]" : ""}`}>
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => onSelectDay(day)}
                            className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                              isToday
                                ? "bg-[#613ae5] text-white"
                                : isSelected
                                ? "bg-[#efeaff] text-[#512ed0]"
                                : "text-[#625878] hover:bg-[#efeaff]/60 hover:text-[#29213d]"
                            }`}
                          >
                            {isToday ? "Today · " : ""}{weekdayShort(day)} {formatShortDateDM(day)}
                          </button>
                        </th>
                      );
                    })}
                    <th scope="col" className="px-3 py-3.5 text-center text-xs font-bold text-[#625878]">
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
                      <tr key={`${project}:${task}`} className="border-b border-[#eeebf4]">
                        <th scope="row" className="min-w-48 px-4 py-3.5 text-left">
                          <TaskLabel task={taskInfo} project={projectMap.get(project)} taskId={task} projectId={project} />
                        </th>
                        {days.map((day) => {
                          const dayItem = taskEntries.filter((entry) => entry.day === day);
                          const seconds = dayItem.reduce((sum, entry) => sum + entry.seconds, 0);
                          const isSelected = day === selectedDay;
                          const isToday = day === today;
                          return (
                            <td
                              key={day}
                              className={`px-1.5 py-2.5 text-center ${
                                isToday ? "bg-[#f7f4ff]" : isSelected ? "bg-[#faf8ff]" : ""
                              }`}
                            >
                              <button
                                type="button"
                                aria-label={`Log ${
                                  projectMap.get(project)?.name ?? project
                                } ${taskInfo?.name ?? task} on ${day}, ${duration(seconds)}`}
                                onClick={() =>
                                  dayItem.length
                                    ? onEditEntry(dayItem[0])
                                    : onAddTime(project, task, day)
                                }
                                className={
                                  seconds
                                    ? "min-w-14 cursor-pointer rounded-md border border-[#dfd8f7] bg-[#efeaff] px-3 py-1.5 font-mono text-xs font-bold text-[#4c2cc7] hover:bg-[#e5dcff]"
                                    : "min-w-14 cursor-pointer rounded-md border border-[#e7e1f7] bg-white px-3 py-1.5 font-mono text-xs text-[#8b81a3] hover:border-[#dfd8f7] hover:bg-[#faf8ff]"
                                }
                              >
                                {seconds ? duration(seconds) : "+"}
                              </button>
                            </td>
                          );
                        })}
                        <td className="px-3 text-right">
                          <span className="inline-block min-w-14 rounded-md border border-[#dfd8f7] bg-[#efeaff] px-3 py-1.5 text-center font-mono text-xs font-bold text-[#4c2cc7]">
                            {duration(total)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {taskRows.size === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-sm text-[#625878]">
                        No time rows logged this week yet. Click Track Time to get started.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#e7e1f7] bg-[#faf8ff] font-semibold">
                    <th scope="row" className="px-4 py-3 text-left text-xs text-[#625878]">Daily total</th>
                    {days.map((day) => (
                      <td key={day} className="px-2 py-3 text-center">
                        <DailyTotal seconds={dailyTotals.get(day) ?? 0} />
                      </td>
                    ))}
                    <td className="px-3 py-3 text-right">
                      <span className="font-mono text-xs font-bold text-[#4c2cc7]">
                        {duration(weekTotal)}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e7e1f7] bg-[#faf8ff] px-5 py-3.5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="default" onClick={onAddRow}>
                  Track Time
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onCopyPreviousWeek(week)}
                >
                  Copy tasks from last week
                </Button>
              </div>
            </div>
          </>
        ) : null}

        {period === "month" ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e7e1f7] bg-[#faf8ff] px-3 py-2">
              <Select
                aria-label="Calendar range"
                value={calendarView}
                onChange={(event) =>
                  setCalendarView(event.target.value as "day" | "five-day" | "week")
                }
                className="w-36"
              >
                <option value="day">Day view</option>
                <option value="five-day">5-day view</option>
                <option value="week">Week view</option>
              </Select>
              <span className="text-xs text-[#625878]">Drag on the calendar to select a time range.</span>
            </div>
            <div className="overflow-x-auto">
              <div
                className="grid border-b border-[#e7e1f7] bg-[#faf8ff] text-xs"
                style={{ gridTemplateColumns: calendarGridColumns }}
              >
                <div />
                {calendarDays.map((day) => (
                  <div
                    key={day}
                    className={`border-l border-[#e7e1f7] px-2 py-2 ${day === selectedDay ? "text-[#512ed0]" : "text-[#625878]"}`}
                  >
                    <button
                      type="button"
                      aria-pressed={day === selectedDay}
                      onClick={() => onSelectDay(day)}
                      className="block cursor-pointer text-left font-semibold hover:underline"
                    >
                      {weekdayShort(day)} {formatShortDateDM(day)}
                    </button>
                    <div className="mt-0.5 text-[11px]">
                      <DailyTotal seconds={dailyTotals.get(day) ?? 0} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid" style={{ gridTemplateColumns: calendarGridColumns }}>
                <div className="text-right text-[10px] text-[#8b81a3]">
                  {Array.from({ length: 24 }, (_, hour) => (
                    <div key={hour} className="h-12 border-b border-[#eeebf4] pr-2 pt-0.5">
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
                      className="relative h-[1152px] border-l border-[#e7e1f7] bg-white"
                      style={{
                        backgroundImage:
                          "linear-gradient(to bottom, #eeebf4 1px, transparent 1px)",
                        backgroundSize: "100% 48px",
                      }}
                    >
                      {Array.from({ length: 24 }, (_, hour) => (
                        <div
                          key={`${day}-${hour}`}
                          className="group/hour absolute left-0 right-0 z-[1] h-12"
                          style={{ top: hour * 48 }}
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
                            className="absolute right-1 top-1 hidden rounded border border-[#d8cdfa] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#512ed0] shadow-sm group-hover/hour:block focus:block"
                          >
                            + Add time
                          </button>
                        </div>
                      ))}
                      {calendarSelection?.day === day && calendarSelection.end > calendarSelection.start ? (
                        <div
                          className="pointer-events-none absolute left-1 right-1 z-20 rounded-md border border-[#613ae5] bg-[#efeaff]/90 px-2 py-1 text-xs font-semibold text-[#512ed0]"
                          style={{
                            top: (calendarSelection.start / 60) * 48,
                            height: Math.max(24, ((calendarSelection.end - calendarSelection.start) / 60) * 48),
                          }}
                        >
                          {timeFromMinutes(calendarSelection.start)}–{timeFromMinutes(calendarSelection.end)}
                        </div>
                      ) : null}
                      {positionedItems.map(({ entry, lane, startMinutes, visibleMinutes }) => {
                        const top = (startMinutes / 60) * 48;
                        const height = (visibleMinutes / 60) * 48;
                        const task = taskMap.get(entry.task);
                        const project = projectMap.get(entry.project);
                        return (
                          <div
                            key={entry.id}
                            draggable
                            onDragStart={(event) => {
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", entry.id);
                            }}
                            className={`absolute z-10 overflow-hidden rounded-md border border-[#c2410c] bg-[#f97316] text-left leading-tight text-white shadow-sm hover:bg-[#ea580c] ${
                              laneCount > 1 ? "px-1 py-0.5 text-[9px]" : "px-2 py-0.5 text-[11px]"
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
                              title="Edit time entry"
                              onClick={() => onEditEntry(entry)}
                              className="absolute inset-0 cursor-pointer focus-visible:-outline-offset-2 focus-visible:outline-white"
                            />
                            <span className="pointer-events-none relative flex items-center justify-between gap-1 font-semibold">
                              <TaskLink
                                task={task}
                                project={project}
                                fallback={entry.task}
                                className="pointer-events-auto min-w-0 truncate"
                              />
                              <span className="shrink-0 font-mono">{duration(entry.seconds)}</span>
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
            <div className="flex items-center justify-between border-t border-[#e7e1f7] bg-[#faf8ff] px-5 py-3 text-sm">
              <span className="font-semibold text-[#29213d]">
                {calendarView === "day" ? "Day total" : calendarView === "five-day" ? "5-day total" : "Week total"}: <strong className="font-mono">{duration(calendarTotal)}</strong>
              </span>
              <span className="text-xs text-[#625878]">Drag an entry to move it to another day or time.</span>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
