import { useSyncExternalStore } from "react";
import { ownTodos, approvalTodos } from "@/lib/todos";
import {
  ANNUAL_BALANCE_TYPES,
  ANNUAL_LEAVE_DAYS,
  HOLIDAYS,
  formatLeaveDays,
  leaveDaysInYear,
  personName,
  sumSeconds,
} from "@/lib/overview";
import { CURRENT_USER_ID, canAccess, canSeeMoney, isProjectInScope, teamOf } from "@/lib/permissions";
import { PEOPLE } from "@/lib/seed";
import { absencesOn, invoicesToIssue, teamWeekEntries } from "@/lib/team-overview";
import { addLocalDays, localDayKey, weekStartKey } from "@/lib/timesheet";
import type { AppState, Role, TimeEntry } from "@/lib/types";
import { formatDurationHours } from "@/lib/utils";

/*
 * Demo AI assistant. No model is called: a question is matched to a topic by its words and the answer is worked out
 * from the data already in the app, limited to what the role can see.
 */

export type AssistantAnswer = { text: string; items?: { title: string; detail?: string }[]; link?: { href: string; label: string } };
export type AssistantMessage =
  | { id: string; from: "user"; text: string }
  | { id: string; from: "assistant"; status: "thinking" | "done" | "stopped"; step: string; answer: AssistantAnswer };
export type Conversation = { id: string; role: Role; title: string; messages: AssistantMessage[] };

/* ---------- Answers ---------- */

type Topic = { step: string; match: RegExp; allowed: (role: Role) => boolean; question: (role: Role) => string; answer: (state: AppState, today: string) => AssistantAnswer };

const MAX_ITEMS = 5;
const shortDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const everyone = () => true;

const TOPICS: Topic[] = [
  {
    step: "Checking invoices",
    match: /invoice|hóa đơn|hoá đơn/,
    allowed: (role) => canAccess(role, "invoices") && canSeeMoney(role),
    question: () => "Which invoices need attention?",
    answer: (state, today) => {
      const overdue = state.invoices.filter((invoice) => invoice.status === "Overdue" && state.projects.some((project) => project.id === invoice.project && isProjectInScope(state.role, project)));
      const toIssue = invoicesToIssue(state, state.role, today);
      if (overdue.length + toIssue.length === 0) return { text: "All billable hours are invoiced and paid.", link: { href: "/invoices", label: "Open invoices" } };
      return {
        text: `${plural(overdue.length, "invoice is", "invoices are")} overdue, and ${plural(toIssue.length, "project has", "projects have")} hours to invoice.`,
        items: [
          ...overdue.map((invoice) => ({ title: `${invoice.number} for ${invoice.recipient}`, detail: `Overdue, sent ${shortDay(invoice.date)}` })),
          ...toIssue.map((item) => ({ title: item.project.name, detail: `${formatDurationHours(item.seconds)} not invoiced` })),
        ],
        link: { href: "/invoices", label: "Open invoices" },
      };
    },
  },
  {
    step: "Loading candidates",
    match: /hiring|candidate|interview|recruit|position|tuyển|ứng viên|phỏng vấn/,
    allowed: (role) => canAccess(role, "hiring"),
    question: () => "How is hiring going?",
    answer: (state) => {
      const jobs = state.hiring.jobs.filter((job) => job.status === "published");
      const active = (job: string) => state.hiring.applications.filter((item) => item.job === job && item.outcome === "active").length;
      return {
        text: jobs.length ? `${plural(jobs.length, "position is", "positions are")} open.` : "There are no open positions.",
        items: jobs.map((job) => ({ title: job.title, detail: plural(active(job.id), "active candidate") })),
        link: { href: "/hiring", label: "Open job postings" },
      };
    },
  },
  {
    step: "Loading time off and holidays",
    match: /who.*(off|away|leave)|time off|holiday|ai.*nghỉ|ngày lễ|lịch nghỉ/,
    allowed: everyone,
    question: () => "Who is off in the next two weeks?",
    answer: (state, today) => {
      const until = addLocalDays(today, 14);
      const team = teamOf(state.role, state.projects);
      const days = Array.from({ length: 15 }, (_, index) => addLocalDays(today, index));
      const requests = [...new Map(days.flatMap((day) => absencesOn(day, state.leave)).map((request) => [request.id, request])).values()]
        .filter((request) => request.person === CURRENT_USER_ID || team.has(request.person))
        .map((request) => ({ from: request.from, title: request.person === CURRENT_USER_ID ? "You" : personName(request.person), detail: `${request.type}, ${formatLeaveDays(request.from, request.to)}${request.status === "Pending" ? " (pending)" : ""}` }));
      const holidays = HOLIDAYS.filter((holiday) => holiday.from <= until && holiday.to >= today).map((holiday) => ({ from: holiday.from, title: holiday.name, detail: `Holiday, ${formatLeaveDays(holiday.from, holiday.to)}` }));
      const items = [...requests, ...holidays].sort((left, right) => left.from.localeCompare(right.from));
      return {
        text: items.length ? `From today to ${shortDay(until)}: ${plural(requests.length, "absence")} and ${plural(holidays.length, "holiday")}.` : "Nobody is off and there are no holidays in the next two weeks.",
        items: items.map(({ title, detail }) => ({ title, detail })),
        link: { href: "/leave", label: "Open leave" },
      };
    },
  },
  {
    step: "Checking your leave balance",
    match: /leave|balance|days left|vacation|phép|ngày nghỉ/,
    allowed: everyone,
    question: () => "How many leave days do I have left?",
    answer: (state, today) => {
      const year = today.slice(0, 4);
      const annual = state.leave.filter((request) => request.person === CURRENT_USER_ID && ANNUAL_BALANCE_TYPES.includes(request.type));
      const days = (status: string) => annual.filter((request) => request.status === status).reduce((sum, request) => sum + leaveDaysInYear(request, year), 0);
      const used = days("Approved");
      const pending = days("Pending");
      return {
        text: `You have ${plural(Math.max(0, ANNUAL_LEAVE_DAYS - used - pending), "annual day")} left of ${ANNUAL_LEAVE_DAYS} in ${year}. ${plural(used, "day")} used and ${plural(pending, "day")} waiting for approval.`,
        link: { href: "/leave", label: "Open leave" },
      };
    },
  },
  {
    step: "Adding up hours",
    match: /hour|billable|logged|giờ/,
    allowed: everyone,
    question: (role) => (role === "admin" ? "Summarise company hours this week" : role === "manager" ? "Summarise team hours this week" : "Summarise my hours this week"),
    answer: (state, today) => {
      const weekStart = weekStartKey(today);
      const projects = state.projects.filter((project) => !project.deleted && isProjectInScope(state.role, project));
      const scope = new Set(projects.map((project) => project.id));
      const ids = state.role === "admin" ? Object.keys(PEOPLE) : state.role === "manager" ? [...teamOf(state.role, state.projects)] : [];
      const entries = (
        ids.length
          ? teamWeekEntries(state, new Set([...ids, CURRENT_USER_ID]), weekStart, today)
          : state.entries.filter((entry) => entry.person === CURRENT_USER_ID && entry.day >= weekStart && entry.day <= addLocalDays(weekStart, 6))
      ).filter((entry) => scope.has(entry.project)) as TimeEntry[];
      const byProject = projects
        .map((project) => ({ project, seconds: sumSeconds(entries.filter((entry) => entry.project === project.id)) }))
        .filter((item) => item.seconds > 0)
        .sort((left, right) => right.seconds - left.seconds);
      const billable = byProject.filter((item) => item.project.billable !== false).reduce((sum, item) => sum + item.seconds, 0);
      const total = sumSeconds(entries);
      const who = state.role === "admin" ? "The company has" : state.role === "manager" ? "Your team has" : "You have";
      return {
        text: total ? `${who} logged ${formatDurationHours(total)} this week, ${Math.round((billable / total) * 100)}% billable.` : `${who} no hours logged this week yet.`,
        items: byProject.map((item) => ({ title: item.project.name, detail: formatDurationHours(item.seconds) })),
        link: { href: state.role === "employee" ? "/reports?scope=personal" : "/reports?scope=team", label: "Open report" },
      };
    },
  },
  {
    step: "Loading your tasks",
    match: /task|to.?do|attention|overdue|approv|pending|urgent|focus|priorit|today|timesheet|việc|duyệt|quá hạn/,
    allowed: everyone,
    question: () => "What needs my attention first?",
    answer: (state, today) => {
      const todos = [...(state.role === "employee" ? [] : approvalTodos(state)), ...(state.role === "admin" ? [] : ownTodos(state, today))].sort((left, right) => left.due.localeCompare(right.due));
      const overdue = todos.filter((todo) => todo.due < today).length;
      return {
        text: todos.length ? `${plural(todos.length, "thing needs", "things need")} your attention${overdue ? `, ${overdue} overdue` : ""}. Start with the oldest:` : "You're all caught up.",
        items: todos.map((todo) => ({ title: todo.title, detail: todo.due < today ? `Overdue, ${shortDay(todo.due)}` : todo.due === today ? "Due today" : `Due ${shortDay(todo.due)}` })),
        link: { href: "/", label: "Open overview" },
      };
    },
  },
];

/** Questions to start with, for what the role can see. */
export function suggestedQuestions(role: Role) {
  const order = ["Loading your tasks", "Loading time off and holidays", "Checking your leave balance", "Adding up hours", "Loading candidates", "Checking invoices"];
  return [...TOPICS].sort((left, right) => order.indexOf(left.step) - order.indexOf(right.step)).filter((topic) => topic.allowed(role)).map((topic) => topic.question(role));
}

function answerFor(question: string, state: AppState): { step: string; answer: AssistantAnswer } {
  const topic = TOPICS.find((item) => item.match.test(question.toLowerCase()));
  if (!topic) return { step: "Looking through peopleDesk", answer: { text: "I can't answer that in this demo yet. I can help with your tasks, time off, leave balance, hours and, if your role has access, hiring and invoices." } };
  if (!topic.allowed(state.role)) return { step: "Checking your access", answer: { text: "Your role doesn't have access to that. Ask your manager or HR if you need it." } };
  const answer = topic.answer(state, localDayKey());
  const hidden = (answer.items?.length ?? 0) - MAX_ITEMS;
  return { step: topic.step, answer: hidden > 0 ? { ...answer, items: [...answer.items!.slice(0, MAX_ITEMS), { title: `And ${hidden} more` }] } : answer };
}

/* ---------- Store: kept across pages and visits ---------- */

type Store = { docked: boolean; sheet: boolean; conversations: Conversation[]; active: Partial<Record<Role, string>> };

const STORE_KEY = "peopledesk-assistant";
const THINKING_MS = 1600;
const EMPTY: Store = { docked: false, sheet: false, conversations: [], active: {} };
const DOCKED_QUERY = "(min-width: 1360px)";

let store: Store | null = null;
let timer: { message: string; id: number } | null = null;
const listeners = new Set<() => void>();

function readStore(): Store {
  if (store) return store;
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? "null") as Store | null;
    // A reload ends the wait, so a reply that was on its way is shown at once.
    store = saved && Array.isArray(saved.conversations)
      ? { ...EMPTY, ...saved, sheet: false, conversations: saved.conversations.map((item) => ({ ...item, messages: item.messages.map((message) => (message.from === "assistant" && message.status === "thinking" ? { ...message, status: "done" as const } : message)) })) }
      : EMPTY;
  } catch {
    store = EMPTY;
  }
  return store;
}

function update(change: (current: Store) => Store) {
  store = change(readStore());
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // Storage is full or blocked: the assistant still works for this visit.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useAssistantStore = () => useSyncExternalStore(subscribe, readStore, () => EMPTY);

function useMedia(query: string) {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Where the assistant is: beside the page once that leaves the Overview about 1040px, over it on smaller screens. `tight` means it needs the sidebar's room. */
export function useAssistantLayout() {
  const { docked, sheet } = useAssistantStore();
  const canDock = useMedia(DOCKED_QUERY);
  const roomForBoth = useMedia("(min-width: 1600px)");
  return { docked: canDock && docked, sheet: !canDock && sheet, tight: canDock && docked && !roomForBoth };
}

export function setAssistantOpen(open: boolean) {
  const canDock = window.matchMedia(DOCKED_QUERY).matches;
  update((current) => (canDock ? { ...current, docked: open } : { ...current, sheet: open }));
}

export const selectConversation = (role: Role, id?: string) => update((current) => ({ ...current, active: { ...current.active, [role]: id } }));

export function deleteConversation(id: string) {
  update((current) => ({ ...current, conversations: current.conversations.filter((item) => item.id !== id) }));
}

function settle(id: string, status: "done" | "stopped") {
  if (timer?.message === id) {
    window.clearTimeout(timer.id);
    timer = null;
  }
  update((current) => ({
    ...current,
    conversations: current.conversations.map((item) => ({ ...item, messages: item.messages.map((message) => (message.id === id && message.from === "assistant" && message.status === "thinking" ? { ...message, status } : message)) })),
  }));
}

export const stopAnswer = (id: string) => settle(id, "stopped");

export function ask(question: string, state: AppState) {
  const text = question.trim();
  if (!text) return;
  // One reply at a time: a question asked elsewhere meanwhile finishes the one on its way.
  if (timer) settle(timer.message, "done");
  const { role } = state;
  const reply: AssistantMessage = { id: crypto.randomUUID(), from: "assistant", status: "thinking", ...answerFor(text, state) };
  const messages: AssistantMessage[] = [{ id: crypto.randomUUID(), from: "user", text }, reply];
  update((current) => {
    const active = current.conversations.find((item) => item.id === current.active[role] && item.role === role);
    if (active) return { ...current, conversations: current.conversations.map((item) => (item.id === active.id ? { ...item, messages: [...item.messages, ...messages] } : item)) };
    const id = crypto.randomUUID();
    return { ...current, active: { ...current.active, [role]: id }, conversations: [{ id, role, title: text, messages }, ...current.conversations] };
  });
  timer = { message: reply.id, id: window.setTimeout(() => settle(reply.id, "done"), THINKING_MS) };
}
