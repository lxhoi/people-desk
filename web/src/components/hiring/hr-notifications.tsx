"use client";

import * as Popover from "@radix-ui/react-popover";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAppMutation, useAppState } from "@/lib/queries";
import { isHiringAdmin } from "@/lib/permissions";
import { formatCount, formatDateTime } from "@/lib/utils";

/** Hiring-team inbox for candidate actions (interview confirmations, schedule requests, submitted assessments). */
export function HrNotifications() {
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const [open, setOpen] = useState(false);

  if (!isHiringAdmin(state.role)) return null;
  const notifications = state.hiring.notifications ?? [];
  const unread = notifications.filter((item) => !item.read).length;

  const markAllRead = () => {
    if (!unread) return;
    mutation.mutate((draft) => {
      for (const item of draft.hiring.notifications ?? []) item.read = true;
    });
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={unread ? `Hiring notifications, ${unread} unread` : "Hiring notifications"}
          className="relative size-11 text-muted hover:bg-surface-muted hover:text-foreground sm:size-8"
        >
          <Bell className="size-4" aria-hidden="true" />
          {unread ? (
            <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-[#b4233b] px-1 text-[10px] font-semibold leading-4 text-white tabular-nums">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="Hiring notifications"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 w-80 rounded-xl border border-line bg-surface shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-foreground">Hiring updates</p>
            <button
              type="button"
              onClick={markAllRead}
              disabled={!unread}
              className="text-xs font-semibold text-[#5147bd] hover:underline disabled:cursor-default disabled:text-muted disabled:no-underline"
            >
              Mark all read{unread ? ` (${formatCount(unread)})` : ""}
            </button>
          </div>
          {notifications.length ? (
            <ul className="max-h-96 divide-y divide-line overflow-y-auto">
              {notifications.slice(0, 20).map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/hiring/jobs/${item.jobId}?tab=candidates&candidate=${encodeURIComponent(item.candidateId)}`}
                    onClick={() => {
                      setOpen(false);
                      if (!item.read) {
                        mutation.mutate((draft) => {
                          const target = draft.hiring.notifications?.find((notice) => notice.id === item.id);
                          if (target) target.read = true;
                        });
                      }
                    }}
                    className={`block px-4 py-3 text-sm hover:bg-surface-muted ${item.read ? "text-muted" : "text-foreground"}`}
                  >
                    <span className="flex items-start gap-2">
                      {!item.read ? <span aria-label="Unread" className="mt-1.5 size-2 shrink-0 rounded-full bg-[#613ae5]" /> : null}
                      <span className="min-w-0">
                        <span className="block">{item.message}</span>
                        <span className="mt-0.5 block text-xs text-muted">{formatDateTime(item.date)}</span>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-sm text-muted">No updates from candidates yet.</p>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
