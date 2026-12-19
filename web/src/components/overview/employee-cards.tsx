"use client";

import {
  CalendarCheck,
  CalendarPlus,
  CalendarX,
  Check,
  ClipboardList,
  Clock,
  PartyPopper,
  PenLine,
  Target,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { CardLink, EmptyState, OverviewCard } from "@/components/overview/card-parts";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CELEBRATIONS,
  EMPLOYEE_TASKS,
  FEED_POSTS,
  HOLIDAYS,
  TEAM_TIME_OFF,
  formatLeaveDays,
  personName,
  workDays,
  workdaysBetween,
  type FeedPost,
} from "@/lib/overview";
import { CURRENT_USER_ID } from "@/lib/permissions";
import { personAvatar } from "@/lib/seed";
import { addLocalDays, weekStartKey } from "@/lib/timesheet";
import type { LeaveRequest, TimeEntry } from "@/lib/types";
import { cn } from "@/lib/utils";

const shortDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const weekdayDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const daysLabel = (days: number) => `${days} ${days === 1 ? "day" : "days"}`;

function PersonAvatar({ id, size = "md" }: { id: string; size?: "sm" | "md" }) {
  return <Avatar name={personName(id)} src={personAvatar(id)} size={size} decorative />;
}

function IconDisc({ icon: Icon, tone = "neutral" }: { icon: LucideIcon; tone?: "neutral" | "danger" | "success" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-ds-control shrink-0 place-items-center rounded-ds-full",
        tone === "danger" ? "bg-ds-error-bg text-ds-red-7" : tone === "success" ? "bg-ds-success-bg text-ds-green-8" : "bg-ds-fill-tertiary text-ds-text-secondary",
      )}
    >
      <Icon className="size-ds-control-xs" />
    </span>
  );
}

/* ---------- Things to do ---------- */

type Todo = { id: string; icon: LucideIcon; title: string; due: string; action: string; href?: string };

function DueLabel({ due, today }: { due: string; today: string }) {
  if (due < today) return <span className="text-ds-sm text-ds-red-7">Overdue, {shortDay(due)}</span>;
  if (due === today) return <span className="text-ds-sm text-ds-gold-9">Due today</span>;
  return <span className="text-ds-sm text-ds-text-secondary">Due {shortDay(due)}</span>;
}

export function ThingsToDoCard({ entries, leave, today }: { entries: TimeEntry[]; leave: LeaveRequest[]; today: string }) {
  const [done, setDone] = useState<string[]>([]);
  const days = workDays(weekStartKey(today));
  const friday = days[days.length - 1];
  const logged = new Set(entries.filter((entry) => entry.person === CURRENT_USER_ID).map((entry) => entry.day));

  const todos: Todo[] = [
    ...days
      .filter((day) => day < today && !logged.has(day))
      .map((day) => ({ id: `log-${day}`, icon: Clock, title: `Log time for ${weekdayDay(day)}`, due: day, action: "Log time", href: `/time?day=${day}` })),
    { id: "submit-week", icon: CalendarCheck, title: `Submit your timesheet for ${formatLeaveDays(days[0], friday)}`, due: friday, action: "Submit", href: "/time" },
    ...leave
      .filter((request) => request.person === CURRENT_USER_ID && request.status === "Rejected" && request.to >= addLocalDays(today, -30))
      .map((request) => ({ id: `rejected-${request.id}`, icon: CalendarX, title: `Your leave for ${formatLeaveDays(request.from, request.to)} was declined`, due: request.from, action: "Review", href: "/leave" })),
    ...EMPLOYEE_TASKS.map((task) => ({
      id: task.id,
      icon: task.kind === "sign" ? PenLine : task.kind === "survey" ? ClipboardList : Target,
      title: task.title,
      due: task.due,
      action: task.action,
    })),
  ]
    .filter((todo) => !done.includes(todo.id))
    .sort((left, right) => left.due.localeCompare(right.due));

  return (
    <OverviewCard title="Things to do" badge={todos.length ? <Badge>{todos.length}</Badge> : undefined}>
      {todos.length === 0 ? (
        <EmptyState small>You&apos;re all caught up.</EmptyState>
      ) : (
        <ul className="grid gap-ds-sm">
          {todos.slice(0, 5).map((todo) => (
            <li key={todo.id} className="flex items-center gap-ds-sm">
              <IconDisc icon={todo.icon} tone={todo.due < today ? "danger" : "neutral"} />
              <div className="grid min-w-0 flex-1">
                <p className="text-ds-base text-ds-text">{todo.title}</p>
                <DueLabel due={todo.due} today={today} />
              </div>
              {todo.href ? (
                <Button asChild variant="secondary" size="sm" className="shrink-0">
                  <Link href={todo.href}>{todo.action}</Link>
                </Button>
              ) : (
                <Button variant="secondary" size="sm" className="shrink-0" onClick={() => setDone((ids) => [...ids, todo.id])}>
                  {todo.action}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </OverviewCard>
  );
}

/* ---------- Upcoming time off & holidays ---------- */

type TimeOffItem = { id: string; kind: "mine" | "team" | "holiday"; person?: string; title: string; detail: string; from: string; to: string; status?: LeaveRequest["status"] };

export function UpcomingTimeOffCard({ leave, today }: { leave: LeaveRequest[]; today: string }) {
  const upcoming = (request: { to: string; status?: string }) => request.to >= today && request.status !== "Rejected";
  const items: TimeOffItem[] = [
    ...leave
      .filter((request) => request.person === CURRENT_USER_ID && upcoming(request))
      .map((request) => ({ id: request.id, kind: "mine" as const, person: request.person, title: `Your ${request.type.toLowerCase()}`, detail: formatLeaveDays(request.from, request.to), from: request.from, to: request.to, status: request.status })),
    ...[...leave.filter((request) => request.person !== CURRENT_USER_ID), ...TEAM_TIME_OFF]
      .filter(upcoming)
      .map((request) => ({ id: request.id, kind: "team" as const, person: request.person, title: personName(request.person), detail: `${request.type}, ${formatLeaveDays(request.from, request.to)}`, from: request.from, to: request.to })),
    ...HOLIDAYS.filter(upcoming).map((holiday) => ({ id: holiday.id, kind: "holiday" as const, title: holiday.name, detail: formatLeaveDays(holiday.from, holiday.to), from: holiday.from, to: holiday.to })),
  ].sort((left, right) => left.from.localeCompare(right.from));

  let requestDay = addLocalDays(today, 1);
  while (workdaysBetween(requestDay, requestDay) === 0) requestDay = addLocalDays(requestDay, 1);

  return (
    <OverviewCard title="Time off & holidays" action={<CardLink href="/leave" label="Leave calendar" />}>
      {items.length === 0 ? (
        <EmptyState small>No upcoming time off or holidays.</EmptyState>
      ) : (
        <ul className="grid gap-ds-sm">
          {items.slice(0, 5).map((item) => {
            const now = item.from <= today && item.to >= today;
            return (
              <li key={item.id} className="flex items-center gap-ds-sm">
                {item.person ? <PersonAvatar id={item.person} /> : <IconDisc icon={PartyPopper} tone="success" />}
                <div className="grid min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-ds-xs text-ds-base font-ds-strong text-ds-text">
                    {item.title}
                    {item.status === "Pending" ? <Badge variant="warning">Pending</Badge> : null}
                  </p>
                  <p className="text-ds-sm text-ds-text-secondary">{now && item.from === item.to ? "Today" : item.detail}</p>
                </div>
                <span className="shrink-0 text-ds-sm tabular-nums text-ds-text-secondary">{daysLabel(Math.max(1, workdaysBetween(item.from, item.to)))}</span>
              </li>
            );
          })}
        </ul>
      )}
      <Button asChild variant="secondary" className="mt-auto self-start">
        <Link href={`/leave?day=${requestDay}`}>
          <CalendarPlus aria-hidden className="size-ds-control-xs" />
          Request time off
        </Link>
      </Button>
    </OverviewCard>
  );
}

/* ---------- Company feed ---------- */

type CelebrationPost = { id: string; kind: "celebration"; person: string; at: string; label: string };
type Post = FeedPost | CelebrationPost;

function postDay(at: string, today: string) {
  const day = at.slice(0, 10);
  if (day === today) return "Today";
  if (day === addLocalDays(today, -1)) return "Yesterday";
  return shortDay(day);
}

export function CompanyFeedCard({ today }: { today: string }) {
  const [shoutout, setShoutout] = useState("");
  const [ownPosts, setOwnPosts] = useState<FeedPost[]>([]);
  const [wished, setWished] = useState<string[]>([]);

  // Birthdays and work anniversaries from the last 3 days become posts.
  const celebrations: CelebrationPost[] = CELEBRATIONS.flatMap((item) =>
    [Number(today.slice(0, 4)) - 1, Number(today.slice(0, 4))].map((year) => ({ ...item, day: `${year}-${item.monthDay}` })),
  )
    .filter((item) => item.day <= today && item.day >= addLocalDays(today, -3))
    .map((item) => ({ id: `celebration-${item.person}-${item.day}`, kind: "celebration", person: item.person, at: `${item.day}T08:00`, label: item.label }));

  const posts: Post[] = [...ownPosts, ...celebrations, ...FEED_POSTS].sort((left, right) => right.at.localeCompare(left.at)).slice(0, 4);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body = shoutout.trim();
    if (!body) return;
    const now = new Date();
    const at = `${today}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    setOwnPosts((current) => [{ id: `own-${current.length}`, kind: "shoutout", author: CURRENT_USER_ID, at, body }, ...current]);
    setShoutout("");
  };

  return (
    <OverviewCard title="Company feed">
      <form onSubmit={submit} className="-mx-ds-lg flex items-center gap-ds-xs border-b border-ds-border-secondary px-ds-lg pb-ds-base">
        <PersonAvatar id={CURRENT_USER_ID} />
        <Input value={shoutout} onChange={(event) => setShoutout(event.target.value)} placeholder="Give a shout-out" aria-label="Shout out a teammate" className="min-w-0" />
        <Button type="submit" variant="secondary" disabled={!shoutout.trim()}>Post</Button>
      </form>
      {/* On wide screens the other two cards set the row height; the posts scroll inside it. */}
      <div className="lg:relative lg:min-h-ds-steps-desc lg:flex-1">
      <ul aria-label="Posts" tabIndex={0} className="grid grid-cols-1 content-start gap-ds-base rounded-ds-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary lg:absolute lg:inset-0 lg:overflow-y-auto lg:pr-ds-xs">
        {posts.map((post) => {
          const who = post.kind === "celebration" ? post.person : post.author;
          let content: ReactNode;
          if (post.kind === "announcement") {
            content = (
              <>
                <p className="text-ds-base text-ds-text">{post.title}</p>
                <p className="text-ds-sm text-ds-text-secondary">{post.body}</p>
              </>
            );
          } else if (post.kind === "shoutout") {
            content = (
              <>
                {post.to ? (
                  <p className="flex items-center gap-ds-xxs text-ds-base text-ds-text">
                    To <PersonAvatar id={post.to} size="sm" /> <span className="font-ds-strong">{personName(post.to)}</span>
                  </p>
                ) : null}
                <p className="text-ds-sm text-ds-text-secondary">{post.body}</p>
              </>
            );
          } else {
            const sent = wished.includes(post.id);
            content = (
              <>
                <p className="text-ds-base text-ds-text">{post.label === "Birthday" ? "Happy birthday!" : `Celebrating ${post.label}`}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-ds-xxs justify-self-start"
                  disabled={sent}
                  onClick={() => setWished((ids) => [...ids, post.id])}
                >
                  {sent ? <><Check aria-hidden className="size-ds-control-xs" />Wishes sent</> : "Send wishes"}
                </Button>
              </>
            );
          }
          return (
            <li key={post.id} className="flex gap-ds-sm">
              <PersonAvatar id={who} />
              <div className="grid min-w-0 flex-1 grid-cols-1 gap-ds-xxs">
                <p className="flex items-center gap-ds-xs">
                  {"unread" in post && post.unread ? <span aria-label="Unread" className="size-ds-xs shrink-0 rounded-ds-full bg-ds-primary" /> : null}
                  <span className="min-w-0 truncate text-ds-base font-ds-strong text-ds-text">{post.kind !== "celebration" && post.author === CURRENT_USER_ID ? "You" : personName(who)}</span>
                  <span className="ml-auto shrink-0 whitespace-nowrap text-ds-sm text-ds-text-secondary">{postDay(post.at, today)}</span>
                </p>
                {content}
              </div>
            </li>
          );
        })}
      </ul>
      </div>
    </OverviewCard>
  );
}
