"use client";

import { useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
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
import type { ActiveTimer, Project, Task, TimeEntry, TimesheetRow } from "@/lib/types";

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const addDays = (day: string, amount: number) => {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return dayKey(date);
};
const weekStart = (day: string) => addDays(day, -((new Date(`${day}T12:00:00`).getDay() + 6) % 7));
const duration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
};
const dateLabel = (day: string, weekday: "short" | "long" = "short") => new Intl.DateTimeFormat("en", { weekday, day: "2-digit", month: "short" }).format(new Date(`${day}T12:00:00`));

type Props = {
  period: "day" | "week" | "month";
  selectedDay: string;
  dateRange: { from: string; to: string };
  entries: TimeEntry[];
  rows: TimesheetRow[];
  projects: Project[];
  tasks: Task[];
  submittedWeeks: string[];
  activeTimer: ActiveTimer | null;
  onSelectDay(day: string): void;
  onAddTime(project: string, task: string, day: string): void;
  onAddRow(): void;
  onEditEntry(entry: TimeEntry): void;
  onStartTimer(task: string): void;
  onCopyPreviousDay(day: string, week: string): void;
  onSubmitWeek(week: string): void;
};

export function TimesheetView({ period, selectedDay, dateRange, entries, rows, projects, tasks, submittedWeeks, activeTimer, onSelectDay, onAddTime, onAddRow, onEditEntry, onStartTimer, onCopyPreviousDay, onSubmitWeek }: Props) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const week = weekStart(selectedDay);
  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index));
  const weekEntries = useMemo(() => entries.filter((entry) => entry.day >= week && entry.day <= addDays(week, 6)), [entries, week]);
  const dayEntries = weekEntries.filter((entry) => entry.day === selectedDay);
  const dayRows = rows.filter((row) => row.day === selectedDay && row.week === week);
  const missingRows = dayRows.filter((row) => !dayEntries.some((entry) => entry.project === row.project && entry.task === row.task));
  const dayTotal = dayEntries.reduce((sum, entry) => sum + entry.seconds, 0);
  const weekTotal = weekEntries.reduce((sum, entry) => sum + entry.seconds, 0);
  const weekSubmitted = submittedWeeks.includes(week);
  const projectNames = new Map(projects.map((project) => [project.id, project.name]));
  const taskMap = new Map(tasks.map((task) => [task.id, task]));
  const rangeStart = dateRange.from;
  const rangeEnd = dateRange.to;
  const leadingDays = (new Date(`${rangeStart}T12:00:00`).getDay() + 6) % 7;
  const trailingDays = 6 - ((new Date(`${rangeEnd}T12:00:00`).getDay() + 6) % 7);
  const calendarStart = addDays(rangeStart, -leadingDays);
  const calendarEnd = addDays(rangeEnd, trailingDays);
  const calendarCount = Math.round((new Date(`${calendarEnd}T12:00:00`).getTime() - new Date(`${calendarStart}T12:00:00`).getTime()) / 86400000) + 1;
  const calendarDays = Array.from({ length: calendarCount }, (_, index) => addDays(calendarStart, index));
  const monthEntries = entries.filter((entry) => entry.day >= rangeStart && entry.day <= rangeEnd);
  const monthTotal = monthEntries.reduce((sum, entry) => sum + entry.seconds, 0);
  const taskRows = new Map<string, { project: string; task: string }>();
  for (const entry of weekEntries) taskRows.set(`${entry.project}:${entry.task}`, { project: entry.project, task: entry.task });
  for (const row of rows.filter((item) => item.week === week)) taskRows.set(`${row.project}:${row.task}`, { project: row.project, task: row.task });

  const entryRow = (entry: TimeEntry) => {
    const task = taskMap.get(entry.task);
    const timerIsActive = activeTimer?.task === entry.task;
    const startLabel = timerIsActive ? (activeTimer.pausedAt ? "Resume" : "Pause") : "Start";
    const TimerIcon = timerIsActive && !activeTimer.pausedAt ? Pause : Play;
    return <div key={entry.id} className="flex flex-wrap items-center gap-3 border-b border-[#eeebf4] px-4 py-3 last:border-0 sm:flex-nowrap">
      <div className="min-w-0 flex-1"><p className="font-semibold text-[#29213d]">{projectNames.get(entry.project) ?? entry.project}</p><p className="text-sm text-[#625878]">{task?.name ?? entry.task}</p></div>
      <strong className="min-w-16 text-right font-mono tabular-nums">{duration(entry.seconds)}</strong>
      <Button size="sm" variant="secondary" disabled={!task || task.status !== "open"} aria-label={`${startLabel} ${task?.name ?? "task"}`} onClick={() => task && onStartTimer(task.id)}><TimerIcon className="h-3.5 w-3.5" />{startLabel}</Button>
      <Button size="sm" variant="secondary" disabled={weekSubmitted} onClick={() => onEditEntry(entry)}>Edit</Button>
    </div>;
  };

  return <Card className="overflow-hidden"><CardContent className="p-0">
    {period === "day" ? <>
      <div className="grid grid-cols-4 border-b border-[#e7e1f7] sm:grid-cols-8">{days.map((day) => {
        const total = weekEntries.filter((entry) => entry.day === day).reduce((sum, entry) => sum + entry.seconds, 0);
        const active = day === selectedDay;
        return <button key={day} type="button" aria-pressed={active} onClick={() => onSelectDay(day)} className={`grid justify-items-start gap-0.5 border-b-2 px-3 py-3 text-left text-xs ${active ? "border-orange-500 text-[#512ed0]" : "border-transparent text-[#625878]"}`}><span>{dateLabel(day).split(",")[0]}</span><strong className="text-[#29213d]">{dateLabel(day).slice(5)}</strong><span>{duration(total)}</span></button>;
      })}<div className="grid content-center justify-items-end gap-0.5 px-3 py-3 text-xs"><span>Week total</span><strong>{duration(weekTotal)}</strong></div></div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e7e1f7] px-4 py-3"><div><strong>{dateLabel(selectedDay, "long")}</strong><span className="ml-3 text-sm text-[#625878]">Total: {duration(dayTotal)}</span></div><Button size="sm" onClick={onAddRow}>+ Track time</Button></div>
      {dayEntries.length || missingRows.length ? <div className="divide-y divide-[#eeebf4]">{dayEntries.map(entryRow)}{missingRows.map((row) => { const task = taskMap.get(row.task); return <div key={`${row.project}:${row.task}`} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap"><div className="min-w-0 flex-1"><p className="font-semibold text-[#29213d]">{projectNames.get(row.project) ?? row.project}</p><p className="text-sm text-[#625878]">{task?.name ?? row.task}</p></div><strong className="min-w-16 text-right font-mono">0:00</strong><Button size="sm" variant="secondary" disabled={!task || task.status !== "open"} onClick={() => task && onStartTimer(task.id)}><Play className="h-3.5 w-3.5" />Start</Button><Button size="sm" variant="secondary" disabled={weekSubmitted} onClick={() => onAddTime(row.project, row.task, selectedDay)}>Edit</Button></div>; })}</div> : <p className="px-4 py-8 text-center text-sm text-[#625878]">No time entries on this day. Track time to add the first task.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e7e1f7] p-4"><Button variant="secondary" size="sm" disabled={weekSubmitted} onClick={() => onCopyPreviousDay(selectedDay, week)}>Copy from previous day (projects only)</Button><strong>Total: {duration(dayTotal)}</strong></div>
    </> : null}

    {period === "week" ? <>
      <div className="overflow-x-auto"><table className="w-full min-w-[860px] border-collapse text-sm"><thead><tr className="border-b border-[#e7e1f7]">{["Project / task", ...days.map((day) => `${dateLabel(day).split(",")[0]} ${dateLabel(day).slice(5)}`), "Total"].map((label) => <th key={label} className="px-2 py-3 text-center text-xs font-semibold text-[#625878] first:text-left">{label}</th>)}</tr></thead><tbody>{Array.from(taskRows.values()).map(({ project, task }) => { const taskInfo = taskMap.get(task); const taskEntries = weekEntries.filter((entry) => entry.project === project && entry.task === task); const total = taskEntries.reduce((sum, entry) => sum + entry.seconds, 0); return <tr key={`${project}:${task}`} className="border-b border-[#eeebf4]"><th className="min-w-48 px-3 py-3 text-left"><span className="block font-semibold">{projectNames.get(project) ?? project}</span><span className="text-xs font-normal text-[#625878]">{taskInfo?.name ?? task}</span></th>{days.map((day) => { const dayItem = taskEntries.filter((entry) => entry.day === day); const seconds = dayItem.reduce((sum, entry) => sum + entry.seconds, 0); return <td key={day} className="px-1 py-2 text-center"><button type="button" disabled={weekSubmitted} aria-label={`Log ${projectNames.get(project) ?? project} ${taskInfo?.name ?? task} on ${day}, ${duration(seconds)}`} onClick={() => dayItem.length ? onEditEntry(dayItem[0]) : onAddTime(project, task, day)} className="min-w-14 rounded-md border border-transparent px-2 py-1.5 hover:border-[#dfd8f7] hover:bg-[#faf9fd] disabled:cursor-not-allowed">{seconds ? duration(seconds) : "+"}</button></td>; })}<td className="px-2 text-right font-semibold">{duration(total)}</td></tr>; })}</tbody><tfoot><tr className="border-t border-[#e7e1f7] font-semibold"><th className="px-3 py-3 text-left">Daily total</th>{days.map((day) => <td key={day} className="px-2 py-3 text-center">{duration(weekEntries.filter((entry) => entry.day === day).reduce((sum, entry) => sum + entry.seconds, 0))}</td>)}<td className="px-2 py-3 text-right">{duration(weekTotal)}</td></tr></tfoot></table></div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e7e1f7] p-4 text-sm"><Button size="sm" variant="secondary" disabled={weekSubmitted} onClick={onAddRow}>+ Add row</Button><span className="text-[#625878]">Week total: <strong className="text-[#29213d]">{duration(weekTotal)}</strong>{weekSubmitted ? " · Submitted for approval" : ""}</span>{weekSubmitted ? <span className="font-semibold text-emerald-700">Submitted</span> : <Button disabled={!weekEntries.length} onClick={() => setConfirmOpen(true)}>Submit week for approval</Button>}</div>
    </> : null}

    {period === "month" ? <>
      <div className="grid grid-cols-7 border-b border-[#e7e1f7] text-center text-sm font-semibold text-[#625878]">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <div key={day} className="py-3">{day}</div>)}</div>
      <div className="grid grid-cols-7">{calendarDays.map((day) => { const items = monthEntries.filter((entry) => entry.day === day); const total = items.reduce((sum, entry) => sum + entry.seconds, 0); const inMonth = day >= rangeStart && day <= rangeEnd; return <button key={day} type="button" aria-pressed={day === selectedDay} onClick={() => onSelectDay(day)} className={`min-h-28 border-b border-r border-[#eeebf4] p-2 text-left ${day === selectedDay ? "bg-[#f5f0ff]" : "hover:bg-[#faf9fd]"} ${inMonth ? "text-[#29213d]" : "text-[#aaa3b5]"}`}><div className="flex items-center justify-between text-xs"><span className="font-semibold">{Number(day.slice(8))}</span>{total ? <span>{duration(total)}</span> : null}</div><div className="mt-2 grid gap-1">{items.slice(0, 2).map((entry) => <span key={entry.id} className="truncate rounded bg-orange-100 px-1.5 py-1 text-[10px] text-orange-800">{projectNames.get(entry.project) ?? entry.project} · {duration(entry.seconds)}</span>)}{items.length > 2 ? <span className="text-[10px] text-[#625878]">+{items.length - 2} more</span> : null}</div></button>; })}</div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e7e1f7] p-4"><span className="text-sm text-[#625878]">Range total: <strong className="text-[#29213d]">{duration(monthTotal)}</strong></span><span className="text-sm">{dateLabel(selectedDay, "long")} · {duration(dayTotal)}</span></div>
    </> : null}
  </CardContent>
  <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}><DialogContent><DialogHeader><DialogTitle>Submit week for approval?</DialogTitle><DialogDescription>Review your time for {week} – {addDays(week, 6)} before submitting.</DialogDescription></DialogHeader><div className="rounded-lg bg-[#f7f6fb] p-4 text-sm"><strong>{duration(weekTotal)} tracked</strong><p className="mt-1 text-[#625878]">{weekEntries.length} entries across {new Set(weekEntries.map((entry) => entry.project)).size} projects.</p></div><DialogFooter><Button variant="secondary" onClick={() => setConfirmOpen(false)}>Keep editing</Button><Button onClick={() => { onSubmitWeek(week); setConfirmOpen(false); }}>Submit for approval</Button></DialogFooter></DialogContent></Dialog>
  </Card>;
}
