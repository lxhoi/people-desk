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

  const notifications = isHiringAdmin(state.role) ? state.hiring.notifications ?? [] : [];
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
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
          className="relative size-ds-control-lg text-ds-text-secondary hover:bg-ds-bg-text-hover hover:text-ds-text sm:size-ds-xl"
        >
          <Bell className="size-ds-base" aria-hidden="true" />
          {unread ? (
            <span aria-hidden="true" className="absolute -right-ds-xxs -top-ds-xxs grid min-w-ds-base place-items-center rounded-ds-full bg-ds-error px-ds-xxs text-ds-xxs font-ds-strong text-ds-text-light-solid tabular-nums">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="Notifications"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 w-ds-notification rounded-ds-xl border border-ds-border bg-ds-bg-container shadow-ds-secondary"
        >
          <div className="flex items-center justify-between border-b border-ds-border px-ds-base py-ds-sm">
            <p className="text-ds-base font-ds-strong text-ds-text">Notifications</p>
            <button
              type="button"
              onClick={markAllRead}
              disabled={!unread}
              className="text-ds-sm font-ds-strong text-ds-primary-text-active hover:underline disabled:cursor-default disabled:text-ds-text-secondary disabled:no-underline"
            >
              Mark all read{unread ? ` (${formatCount(unread)})` : ""}
            </button>
          </div>
          {notifications.length ? (
            <ul className="max-h-ds-notification divide-y divide-ds-border overflow-y-auto">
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
                    className={`block px-ds-base py-ds-sm text-ds-base hover:bg-ds-bg-text-hover ${item.read ? "text-ds-text-secondary" : "text-ds-text"}`}
                  >
                    <span className="flex items-start gap-ds-xs">
                      {!item.read ? <span aria-label="Unread" className="mt-ds-xs size-ds-xs shrink-0 rounded-ds-full bg-ds-primary" /> : null}
                      <span className="min-w-0">
                        <span className="block">{item.message}</span>
                        <span className="mt-ds-xxs block text-ds-sm text-ds-text-secondary">{formatDateTime(item.date)}</span>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-ds-base py-ds-lg text-center text-ds-base text-ds-text-secondary">You’re all caught up.</p>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
