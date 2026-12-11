"use client";

import * as Popover from "@radix-ui/react-popover";
import { Calendar, ChevronLeft, ChevronRight, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { addLocalDays, localDayKey, weekStartKey } from "@/lib/timesheet";

const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "full" });
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function shiftMonth(day: string, offset: number) {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(1);
  date.setMonth(date.getMonth() + offset);
  return localDayKey(date);
}

function DatePicker({ day, onSelect }: { day: string; onSelect(day: string): void }) {
  const [activeDay, setActiveDay] = useState(day);
  const activeButton = useRef<HTMLButtonElement>(null);
  const keyboardNavigation = useRef(false);
  const currentMonth = activeDay.slice(0, 7);
  const firstDay = weekStartKey(`${currentMonth}-01`);
  const nextMonth = shiftMonth(activeDay, 1);
  const today = localDayKey();

  useLayoutEffect(() => {
    if (keyboardNavigation.current) {
      activeButton.current?.focus();
      keyboardNavigation.current = false;
    }
  }, [activeDay]);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <Button
          size="icon"
          variant="ghost"
          className="size-8"
          aria-label="Previous month"
          onClick={() => setActiveDay(shiftMonth(activeDay, -1))}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Button>
        <p className="text-sm font-semibold" aria-live="polite">
          {monthFormat.format(new Date(`${activeDay}T12:00:00`))}
        </p>
        <Button
          size="icon"
          variant="ghost"
          className="size-8"
          aria-label="Next month"
          onClick={() => setActiveDay(nextMonth)}
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {weekdays.map((weekday) => (
          <span key={weekday} className="pb-1 text-[11px] font-medium text-muted">{weekday}</span>
        ))}
        {Array.from({ length: 42 }, (_, index) => addLocalDays(firstDay, index)).map((date) => {
          const selected = date === day;
          return (
            <button
              key={date}
              ref={date === activeDay ? activeButton : undefined}
              type="button"
              aria-label={dayFormat.format(new Date(`${date}T12:00:00`))}
              aria-current={date === today ? "date" : undefined}
              aria-pressed={selected}
              tabIndex={date === activeDay ? 0 : -1}
              onClick={() => onSelect(date)}
              onKeyDown={(event) => {
                const offsets: Record<string, number> = {
                  ArrowLeft: -1,
                  ArrowRight: 1,
                  ArrowUp: -7,
                  ArrowDown: 7,
                };
                const offset = offsets[event.key];
                if (offset === undefined) return;

                event.preventDefault();
                keyboardNavigation.current = true;
                setActiveDay(addLocalDays(date, offset));
              }}
              className={`size-8 cursor-pointer rounded-md text-xs font-semibold focus-visible:outline-2 focus-visible:outline-[#613ae5] ${
                selected
                  ? "bg-[#613ae5] text-white"
                  : date.startsWith(currentMonth)
                  ? "text-foreground hover:bg-[#efeaff]"
                  : "text-[#786e90] hover:bg-[#efeaff]"
              }`}
            >
              {Number(date.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TimesheetRowActions({
  name,
  day,
  editLock,
  deleteLock,
  onEdit,
  onChangeDate,
  onDelete,
}: {
  name: string;
  day: string;
  editLock?: string;
  deleteLock?: string;
  onEdit(): void;
  onChangeDate(day: string): void;
  onDelete(): void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const openingPicker = useRef(false);

  return (
    <Popover.Root open={pickerOpen} onOpenChange={setPickerOpen}>
      <DropdownMenu modal={false} open={menuOpen} onOpenChange={setMenuOpen}>
        <Popover.Anchor asChild>
          <DropdownMenuTrigger asChild>
            <Button
              ref={trigger}
              size="icon"
              variant="secondary"
              className="size-10 border-line bg-surface text-muted hover:bg-surface-muted hover:text-foreground sm:size-8"
              aria-label={`More actions for ${name}`}
            >
              <MoreVertical className="size-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
        </Popover.Anchor>
        <DropdownMenuContent
          className="border-line bg-surface"
          onCloseAutoFocus={(event) => {
            if (!openingPicker.current) return;
            openingPicker.current = false;
            event.preventDefault();
          }}
        >
          <DropdownMenuItem disabled={Boolean(editLock)} onSelect={onEdit}>
            <Pencil className="mr-2 size-3.5 text-muted" aria-hidden="true" />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={Boolean(editLock)}
            onSelect={() => {
              openingPicker.current = true;
              setPickerOpen(true);
            }}
          >
            <Calendar className="mr-2 size-3.5 text-muted" aria-hidden="true" />
            Change date
          </DropdownMenuItem>
          <DropdownMenuItem destructive disabled={Boolean(deleteLock)} onSelect={onDelete}>
            <Trash2 className="mr-2 size-3.5" aria-hidden="true" />
            Delete
          </DropdownMenuItem>
          {(editLock || deleteLock) && (
            <p className="max-w-48 px-3 py-1.5 text-xs text-muted">{editLock || deleteLock}</p>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          aria-label="Change date"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            const content = event.currentTarget as HTMLElement | null;
            content?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
          className="z-50 rounded-xl border border-line bg-surface p-3 text-foreground shadow-xl"
        >
          <DatePicker
            day={day}
            onSelect={(date) => {
              setPickerOpen(false);
              if (date !== day) onChangeDate(date);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
