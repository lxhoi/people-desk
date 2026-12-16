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
        "dropdown-menu-content z-50 min-w-ds-sidebar-sm rounded-ds-xl border border-ds-border bg-ds-bg-container p-ds-xs shadow-ds-secondary",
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
      "flex cursor-pointer select-none items-center rounded-ds-lg px-ds-sm py-ds-xs text-ds-base font-normal outline-none transition-colors focus:bg-ds-primary-bg",
      "data-[disabled]:cursor-not-allowed data-[disabled]:text-ds-text-secondary data-[disabled]:focus:bg-transparent",
      destructive ? "text-ds-red-7 focus:bg-ds-error-bg" : "text-ds-text",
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
    className={cn("size-ds-xl text-ds-text-secondary hover:text-ds-text", className)}
    {...props}
  >
    <EllipsisVertical className="size-ds-base" aria-hidden="true" />
  </Button>
));
RowActionsButton.displayName = "RowActionsButton";

export function RowActionsMenu({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <RowActionsButton aria-label={label} />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="border-ds-border bg-ds-bg-container">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
