import type { ActiveTimer, Task, TimeEntry, TimesheetRow } from "./types";

export const COMPLETED_TASK_LOCK = "Reopen this task to change past time entries or planned rows.";
export const RUNNING_TIMER_DELETE_LOCK = "Stop the timer before deleting time for this task.";

export function localDayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addLocalDays(day: string, amount: number): string {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return localDayKey(date);
}

export function weekStartKey(day: string): string {
  const date = new Date(`${day}T12:00:00`);
  return addLocalDays(day, -((date.getDay() + 6) % 7));
}

export function isHistoricalTaskLocked(day: string, today: string, status?: Task["status"]) {
  return status === "done" && day < today;
}

export function hasRunningTaskTimer(
  timer: ActiveTimer | null,
  item: Pick<TimeEntry, "project" | "task">,
) {
  return timer?.project === item.project && timer.task === item.task;
}

export function plannedRowKey(row: TimesheetRow) {
  return `row:${row.week}:${row.day}:${row.project}:${row.task}`;
}
