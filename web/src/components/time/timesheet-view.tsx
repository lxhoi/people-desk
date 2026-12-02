"use client";

import { Pause, Play, Repeat2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

const weekdayShort = (day: string) =>
  new Intl.DateTimeFormat("en", { weekday: "short" }).format(new Date(`${day}T12:00:00`));

const weekdayLong = (day: string) =>
  new Intl.DateTimeFormat("en", { weekday: "long" }).format(new Date(`${day}T12:00:00`));

type Props = {
  period: "day" | "week" | "month";
  selectedDay: string;
  dateRange: { from: string; to: string };
  entries: TimeEntry[];
  rows: TimesheetRow[];
  projects: Project[];
  tasks: Task[];
  activeTimer: ActiveTimer | null;
  onSelectDay(day: string): void;
  onAddTime(project: string, task: string, day: string): void;
  onAddRow(): void;
  onOpenRecurring(): void;
  onEditEntry(entry: TimeEntry): void;
  onStartTimer(task: string): void;
  onCopyPreviousDay(day: string, week: string): void;
};

export function TimesheetView({
  period,
  selectedDay,
  dateRange,
  entries,
  rows,
  projects,
  tasks,
  activeTimer,
  onSelectDay,
  onAddTime,
  onAddRow,
  onOpenRecurring,
  onEditEntry,
  onStartTimer,
  onCopyPreviousDay,
}: Props) {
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
  const projectNames = new Map(projects.map((project) => [project.id, project.name]));
  const taskMap = new Map(tasks.map((task) => [task.id, task]));
  const rangeStart = dateRange.from;
  const rangeEnd = dateRange.to;
  const leadingDays = (new Date(`${rangeStart}T12:00:00`).getDay() + 6) % 7;
  const trailingDays = 6 - ((new Date(`${rangeEnd}T12:00:00`).getDay() + 6) % 7);
  const calendarStart = addDays(rangeStart, -leadingDays);
  const calendarEnd = addDays(rangeEnd, trailingDays);
  const calendarCount =
    Math.round(
      (new Date(`${calendarEnd}T12:00:00`).getTime() -
        new Date(`${calendarStart}T12:00:00`).getTime()) /
        86400000
    ) + 1;
  const calendarDays = Array.from({ length: calendarCount }, (_, index) =>
    addDays(calendarStart, index)
  );
  const monthEntries = entries.filter((entry) => entry.day >= rangeStart && entry.day <= rangeEnd);
  const monthTotal = monthEntries.reduce((sum, entry) => sum + entry.seconds, 0);
  const taskRows = new Map<string, { project: string; task: string }>();
  for (const entry of weekEntries)
    taskRows.set(`${entry.project}:${entry.task}`, { project: entry.project, task: entry.task });
  for (const row of rows.filter((item) => item.week === week))
    taskRows.set(`${row.project}:${row.task}`, { project: row.project, task: row.task });

  const entryRow = (entry: TimeEntry) => {
    const task = taskMap.get(entry.task);
    const timerIsActive = activeTimer?.task === entry.task;
    const startLabel = timerIsActive ? (activeTimer.pausedAt ? "Resume" : "Pause") : "Start";
    const TimerIcon = timerIsActive && !activeTimer.pausedAt ? Pause : Play;
    return (
      <div
        key={entry.id}
        className="flex flex-wrap items-center gap-3 border-b border-[#eeebf4] px-5 py-3.5 last:border-0 sm:flex-nowrap"
      >
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[#29213d]">
            {projectNames.get(entry.project) ?? entry.project}
          </p>
          <p className="text-sm text-[#625878]">
            {task?.name ?? entry.task}{" "}
            <span className="font-mono text-xs text-[#8b81a3]">
              ({entry.startTime}–{entry.endTime})
            </span>
          </p>
        </div>
        <strong className="min-w-16 text-right font-mono tabular-nums text-[#29213d]">
          {duration(entry.seconds)}
        </strong>
        <Button
          size="sm"
          variant={timerIsActive ? "secondary" : "default"}
          disabled={!task || task.status !== "open"}
          aria-label={`${startLabel} ${task?.name ?? "task"}`}
          onClick={() => task && onStartTimer(task.id)}
        >
          <TimerIcon className="h-3.5 w-3.5" />
          {startLabel}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => onEditEntry(entry)}>
          Edit
        </Button>
      </div>
    );
  };

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        {period === "day" ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e7e1f7] bg-[#faf8ff] px-4 py-3">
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
                    return (
                      <div
                        key={`${row.project}:${row.task}`}
                        className="flex flex-wrap items-center gap-3 px-5 py-3.5 sm:flex-nowrap"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[#29213d]">
                            {projectNames.get(row.project) ?? row.project}
                          </p>
                          <p className="text-sm text-[#625878]">{task?.name ?? row.task}</p>
                        </div>
                        <strong className="min-w-16 text-right font-mono text-[#8b81a3]">
                          0:00
                        </strong>
                        <Button
                          size="sm"
                          disabled={!task || task.status !== "open"}
                          onClick={() => task && onStartTimer(task.id)}
                        >
                          <Play className="h-3.5 w-3.5" />
                          Start
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onAddTime(row.project, row.task, selectedDay)}
                        >
                          Edit
                        </Button>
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
                  No time entries on this day. Track time to add the first task.
                </p>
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
                      return (
                        <th key={day} className="px-1.5 py-2.5 text-center text-xs font-bold">
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => onSelectDay(day)}
                            className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                              isSelected
                                ? "bg-[#efeaff] text-[#512ed0]"
                                : "text-[#625878] hover:bg-[#efeaff]/60 hover:text-[#29213d]"
                            }`}
                          >
                            {weekdayShort(day)} {formatShortDateDM(day)}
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
                          <span className="block font-semibold text-[#29213d]">
                            {projectNames.get(project) ?? project}
                          </span>
                          <span className="text-xs font-normal text-[#625878]">
                            {taskInfo?.name ?? task}
                          </span>
                        </th>
                        {days.map((day) => {
                          const dayItem = taskEntries.filter((entry) => entry.day === day);
                          const seconds = dayItem.reduce((sum, entry) => sum + entry.seconds, 0);
                          const isSelected = day === selectedDay;
                          return (
                            <td
                              key={day}
                              className={`px-1.5 py-2.5 text-center ${
                                isSelected ? "bg-[#faf8ff]" : ""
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
                      <td
                        key={day}
                        className={`px-2 py-3 text-center font-mono text-xs ${
                          day === selectedDay ? "bg-[#f4f0ff] font-bold text-[#512ed0]" : "text-[#29213d]"
                        }`}
                      >
                        {duration(
                          weekEntries
                            .filter((entry) => entry.day === day)
                            .reduce((sum, entry) => sum + entry.seconds, 0)
                        )}
                      </td>
                    ))}
                    <td className="px-3 py-3 text-right font-mono text-xs font-bold text-[#4c2cc7]">
                      {duration(weekTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e7e1f7] bg-[#faf8ff] px-5 py-3.5 text-sm">
              <Button size="sm" variant="secondary" onClick={onAddRow}>
                Track Time
              </Button>
              <span className="text-[#625878]">
                Week total: <strong className="font-mono text-[#29213d]">{duration(weekTotal)}</strong>
              </span>
            </div>
          </>
        ) : null}

        {period === "month" ? (
          <>
            <div className="grid grid-cols-7 border-b border-[#e7e1f7] bg-[#faf8ff] text-center text-xs font-bold text-[#625878]">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                <div key={day} className="py-3">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {calendarDays.map((day) => {
                const items = monthEntries.filter((entry) => entry.day === day);
                const total = items.reduce((sum, entry) => sum + entry.seconds, 0);
                const inMonth = day >= rangeStart && day <= rangeEnd;
                const isSelected = day === selectedDay;
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectDay(day)}
                    className={`min-h-28 border-b border-r border-[#eeebf4] p-2.5 text-left transition-colors ${
                      isSelected ? "bg-[#f5f0ff]" : "hover:bg-[#faf9fd]"
                    } ${inMonth ? "text-[#29213d]" : "text-[#aaa3b5]"}`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className={
                          isSelected ? "font-bold text-[#4c2cc7]" : "font-semibold"
                        }
                      >
                        {inMonth ? Number(day.slice(8)) : formatShortDateDM(day)}
                        {isSelected ? " (Selected)" : ""}
                      </span>
                      {total ? (
                        <span className="font-mono text-[11px] font-semibold text-[#625878]">
                          {duration(total)}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2 grid gap-1">
                      {items.slice(0, 2).map((entry) => (
                        <span
                          key={entry.id}
                          className="truncate rounded-full bg-[#ffedd5] px-2 py-0.5 text-[11px] font-semibold text-[#9a3412]"
                        >
                          {projectNames.get(entry.project) ?? entry.project} ·{" "}
                          {duration(entry.seconds)}
                        </span>
                      ))}
                      {items.length > 2 ? (
                        <span className="text-[10px] font-medium text-[#625878]">
                          +{items.length - 2} more
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e7e1f7] bg-[#faf8ff] px-5 py-3.5 text-sm">
              <span className="font-semibold text-[#29213d]">
                Range total: <strong className="font-mono">{duration(monthTotal)}</strong>
              </span>
              <span className="font-medium text-[#4c2cc7]">
                {weekdayLong(selectedDay)}, {formatDateDMY(selectedDay)} · {duration(dayTotal)}{" "}
                <span className="text-xs font-normal text-[#625878]">
                  (Click any date → switches to Day view)
                </span>
              </span>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
