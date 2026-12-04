"use client";

import { Calendar, Info, MoreVertical, Pencil, Play, Repeat2, Square, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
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
import { formatDateDMY, formatShortDateDM } from "@/lib/utils";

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

function TaskInfoTooltip({
  task,
  project,
  entry,
}: {
  task?: Task;
  project?: Project;
  entry?: TimeEntry;
}) {
  const descriptionText = entry?.notes || task?.description || project?.description || project?.note;
  const [tooltipPosition, setTooltipPosition] = useState<{ left: number; top: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hideTooltipTimer = useRef<number | undefined>(undefined);
  const showTooltip = () => {
    window.clearTimeout(hideTooltipTimer.current);
    const bounds = triggerRef.current?.getBoundingClientRect();
    if (!bounds) return;
    setTooltipPosition({
      left: Math.max(8, Math.min(bounds.left, window.innerWidth - 296)),
      top: Math.max(8, Math.min(bounds.bottom + 6, window.innerHeight - 300)),
    });
  };
  return (
    <span className="relative inline-flex items-center">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Task info for ${task?.name ?? entry?.task ?? "task"}`}
        onMouseEnter={showTooltip}
        onFocus={showTooltip}
        onMouseLeave={() => {
          hideTooltipTimer.current = window.setTimeout(() => setTooltipPosition(null), 1800);
        }}
        onBlur={() => setTooltipPosition(null)}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#8b81a3] transition-colors hover:bg-[#efeaff] hover:text-[#512ed0] focus-visible:bg-[#efeaff] focus-visible:text-[#512ed0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {tooltipPosition && typeof document !== "undefined" ? createPortal(
        <div
          role="tooltip"
          style={{ left: tooltipPosition.left, top: tooltipPosition.top }}
          className="pointer-events-none fixed z-[100] w-72 rounded-xl border border-[#e7e1f7] bg-white p-3.5 text-left text-xs font-normal text-[#29213d] shadow-xl"
        >
        <p className="font-bold text-[#29213d]">{task?.name ?? entry?.task ?? "Task"}</p>
        <p className="mt-0.5 text-[11px] font-medium text-[#625878]">
          {project?.name ?? entry?.project ?? "Unknown project"}
        </p>

        {entry?.notes ? (
          <div className="mt-2 rounded-lg bg-[#faf8ff] px-2.5 py-2 text-[#29213d]">
            <span className="block text-[10px] font-bold uppercase tracking-wide text-[#625878]">
              Note
            </span>
            <p className="mt-0.5 whitespace-pre-wrap">{entry.notes}</p>
          </div>
        ) : null}

        <div className="mt-2 text-[#625878]">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-[#8b81a3]">
            Description
          </span>
          <p className="mt-0.5">
            {task?.description || project?.description || project?.note || descriptionText || "No description provided."}
          </p>
        </div>

        {project ? (
          <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[#eeebf4] pt-2 text-[11px]">
            <div>
              <dt className="text-[#8b81a3]">Department</dt>
              <dd className="font-semibold text-[#29213d]">{project.department}</dd>
            </div>
            <div>
              <dt className="text-[#8b81a3]">Project manager</dt>
              <dd className="font-semibold text-[#29213d]">{project.lead}</dd>
            </div>
            <div>
              <dt className="text-[#8b81a3]">Health</dt>
              <dd className="font-semibold text-[#29213d]">{project.health}</dd>
            </div>
            <div>
              <dt className="text-[#8b81a3]">Phase</dt>
              <dd className="font-semibold text-[#29213d]">{project.phase}</dd>
            </div>
          </dl>
        ) : null}

        {task ? (
          <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[#eeebf4] pt-2 text-[11px]">
            <div>
              <dt className="text-[#8b81a3]">Type</dt>
              <dd className="font-semibold capitalize text-[#29213d]">{task.type}</dd>
            </div>
            <div>
              <dt className="text-[#8b81a3]">Status</dt>
              <dd className="font-semibold capitalize text-[#29213d]">{task.status}</dd>
            </div>
            <div>
              <dt className="text-[#8b81a3]">Priority</dt>
              <dd className="font-semibold text-[#29213d]">{task.priority}</dd>
            </div>
            <div>
              <dt className="text-[#8b81a3]">Estimate</dt>
              <dd className="font-semibold text-[#29213d]">{task.estimate}h</dd>
            </div>
            <div>
              <dt className="text-[#8b81a3]">Owner</dt>
              <dd className="font-semibold capitalize text-[#29213d]">{task.owner}</dd>
            </div>
            <div>
              <dt className="text-[#8b81a3]">Due</dt>
              <dd className="font-semibold text-[#29213d]">{formatDateDMY(task.due)}</dd>
            </div>
            <div>
              <dt className="text-[#8b81a3]">Label</dt>
              <dd className="font-semibold text-[#29213d]">{task.label}</dd>
            </div>
            {entry?.recurrence && entry.recurrence !== "none" ? (
              <div>
                <dt className="text-[#8b81a3]">Repeats</dt>
                <dd className="font-semibold text-[#512ed0]">
                  {RECURRENCE_LABELS[entry.recurrence]}
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}
        </div>,
        document.body
      ) : null}
    </span>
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
  const dayTotal = dayEntries.reduce((sum, entry) => sum + entry.seconds, 0);
  const weekTotal = weekEntries.reduce((sum, entry) => sum + entry.seconds, 0);
  const [calendarView, setCalendarView] = useState<"day" | "five-day" | "week">("week");
  const [calendarSelection, setCalendarSelection] = useState<{
    day: string;
    start: number;
    end: number;
  } | null>(null);
  const dragStartRef = useRef<{ day: string; minutes: number } | null>(null);
  const projectMap = new Map(projects.map((project) => [project.id, project]));
  const projectNames = new Map(projects.map((project) => [project.id, project.name]));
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
    if ((event.target as HTMLElement).closest("button")) return;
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
          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#29213d]">
            <span>{task?.name ?? entry.task}</span>
            <TaskInfoTooltip task={task} project={project} entry={entry} />
            {entry.recurrence && entry.recurrence !== "none" ? (
              <Badge variant="muted" className="text-[10px]">
                {RECURRENCE_LABELS[entry.recurrence]}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-[#625878]">
            {project?.name ?? entry.project}{" "}
            <span className="font-mono text-xs text-[#8b81a3]">
              ({entry.startTime}–{entry.endTime})
            </span>
          </p>
        </div>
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
                  const total = weekEntries
                    .filter((entry) => entry.day === day)
                    .reduce((sum, entry) => sum + entry.seconds, 0);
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
                  Total: {duration(dayTotal)}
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
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#29213d]">
                            <span>{task?.name ?? row.task}</span>
                            <TaskInfoTooltip task={task} project={project} />
                          </div>
                          <p className="text-sm text-[#625878]">
                            {project?.name ?? row.project}
                          </p>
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
                      Copy from previous day (projects only)
                    </Button>
                  </div>
                  <strong className="text-sm text-[#29213d]">Total: {duration(dayTotal)}</strong>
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
                    Copy from previous day (projects only)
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
                    <th className="px-3 py-3.5 text-left text-xs font-bold text-[#625878]">
                      Project / task
                    </th>
                    {days.map((day) => {
                      const isSelected = day === selectedDay;
                      const isToday = day === today;
                      return (
                        <th key={day} className={`px-1.5 py-2.5 text-center text-xs font-bold ${isToday ? "bg-[#f1edff]" : ""}`}>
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
                    <th className="px-3 py-3.5 text-center text-xs font-bold text-[#625878]">
                      Total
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
                        <th className="min-w-48 px-4 py-3.5 text-left">
                          <span className="flex items-center gap-1.5 font-semibold text-[#29213d]">
                            {projectNames.get(project) ?? project}
                            <TaskInfoTooltip task={taskInfo} project={projectMap.get(project)} />
                          </span>
                          <span className="text-xs font-normal text-[#625878]">
                            {taskInfo?.name ?? task}
                          </span>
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
                                  projectNames.get(project) ?? project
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
                    <th className="px-4 py-3 text-left text-xs text-[#625878]">Daily total</th>
                    {days.map((day) => (
                      <td key={day} className="px-2 py-3 text-center">
                        <span className="font-mono text-xs text-[#29213d]">
                          {duration(
                            weekEntries
                              .filter((entry) => entry.day === day)
                              .reduce((sum, entry) => sum + entry.seconds, 0)
                          )}
                        </span>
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
                  Copy from last week (projects only)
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
            <div
              className="grid min-w-[900px] border-b border-[#e7e1f7] bg-[#faf8ff] text-xs"
              style={{ gridTemplateColumns: calendarGridColumns }}
            >
              <div className="py-3" />
              {calendarDays.map((day) => {
                const total = weekEntries
                  .filter((entry) => entry.day === day)
                  .reduce((sum, entry) => sum + entry.seconds, 0);
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={day === selectedDay}
                    onClick={() => onSelectDay(day)}
                    className={`border-l border-[#e7e1f7] px-2 py-2 text-left ${
                      day === selectedDay ? "text-[#512ed0]" : "text-[#625878]"
                    }`}
                  >
                    <span className="block font-semibold">
                      {weekdayShort(day)} {formatShortDateDM(day)}
                    </span>
                    <span className="mt-0.5 block font-mono text-[11px]">
                      {duration(total)}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="max-h-[240px] overflow-auto">
              <div className="grid min-w-[900px]" style={{ gridTemplateColumns: calendarGridColumns }}>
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
                      Math.max(35, Math.ceil(entry.seconds / 60))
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
                          <button
                            key={entry.id}
                            type="button"
                            draggable
                            onDragStart={(event) => {
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", entry.id);
                            }}
                            onClick={() => onEditEntry(entry)}
                            title={[
                              `${project?.name ?? entry.project} · ${task?.name ?? entry.task} · ${duration(entry.seconds)}`,
                              project ? `${project.department} · Project manager: ${project.lead}` : "",
                              project ? `${project.health} · ${project.phase}` : "",
                              project?.description ?? "",
                              "Drag to move this time entry.",
                            ].filter(Boolean).join("\n")}
                            className={`absolute z-10 overflow-hidden rounded-md border border-[#c2410c] bg-[#f97316] text-left leading-tight text-white shadow-sm hover:bg-[#ea580c] ${
                              laneCount > 1 ? "px-0.5 py-1 text-[9px]" : "px-2 py-1 text-[11px]"
                            }`}
                            style={{
                              top,
                              height,
                              left: `calc(${(lane * 100) / laneCount}% + 2px)`,
                              width: `calc(${100 / laneCount}% - 4px)`,
                            }}
                          >
                            <span className="flex justify-between gap-1 font-semibold">
                              {laneCount === 1 ? (
                                <span className="truncate">
                                  {project?.name ?? entry.project}
                                </span>
                              ) : null}
                              <span className="shrink-0 font-mono">
                                {duration(entry.seconds)}
                              </span>
                            </span>
                            {laneCount === 1 ? (
                              <span className="block truncate">{task?.name ?? entry.task}</span>
                            ) : null}
                          </button>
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
