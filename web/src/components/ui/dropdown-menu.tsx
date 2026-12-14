"use client";

import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { EllipsisVertical } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

export const DropdownMenuContent = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      align="end"
      className={cn(
        "dropdown-menu-content z-50 min-w-[180px] rounded-xl border border-[#e7e1f7] bg-white p-1.5 shadow-xl",
        className
      )}
      {...props}
    />
  </DropdownMenuPrimitive.Portal>
));
DropdownMenuContent.displayName = "DropdownMenuContent";

export const DropdownMenuItem = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & { destructive?: boolean }
>(({ className, destructive, ...props }, ref) => (
  <DropdownMenuPrimitive.Item
    ref={ref}
    className={cn(
      "flex cursor-pointer select-none items-center rounded-lg px-3 py-2 text-sm font-medium outline-none transition-colors focus:bg-[#f4f0ff]",
      "data-[disabled]:cursor-not-allowed data-[disabled]:text-[#8b81a3] data-[disabled]:focus:bg-transparent",
      destructive ? "text-[#9f2338] focus:bg-[#fff5f6]" : "text-[#29213d]",
      className
    )}
    {...props}
  />
));
DropdownMenuItem.displayName = "DropdownMenuItem";

export const RowActionsButton = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<"button">
>(({ className, ...props }, ref) => (
  <Button
    ref={ref}
    type="button"
    variant="secondary"
    size="icon"
    className={cn("size-8 text-muted hover:text-foreground", className)}
    {...props}
  >
    <EllipsisVertical className="size-4" aria-hidden="true" />
  </Button>
));
RowActionsButton.displayName = "RowActionsButton";

export function RowActionsMenu({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <RowActionsButton aria-label={label} />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="border-line bg-surface">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
