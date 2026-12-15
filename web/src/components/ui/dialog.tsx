"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AlertCircle, X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export const DialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { hideClose?: boolean }
>(({ className, children, hideClose, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ds-bg-spotlight/45 backdrop-blur-[1px]" />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed left-1/2 top-1/2 z-50 grid max-h-[90vh] w-[min(640px,calc(100vw-28px))] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-2xl border border-ds-border bg-white p-6 shadow-2xl focus:outline-none",
        className
      )}
      {...props}
    >
      {children}
      {hideClose ? null : <DialogPrimitive.Close
        aria-label="Close dialog"
        className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-ds-border text-ds-text-secondary hover:bg-ds-primary-bg hover:text-ds-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
      >
        <X className="h-4 w-4" />
      </DialogPrimitive.Close>}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
DialogContent.displayName = "DialogContent";

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1 pr-9", className)} {...props} />;
}

export const DialogTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn("text-lg font-bold text-ds-text", className)} {...props} />
));
DialogTitle.displayName = "DialogTitle";

export const DialogDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn("text-sm text-ds-text-secondary", className)} {...props} />
));
DialogDescription.displayName = "DialogDescription";

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mt-2 flex flex-wrap items-center justify-end gap-2", className)} {...props} />;
}

/**
 * Confirm dialog (DS "Modal / Type=dialog"): a small 416px modal for text-only
 * confirmations and warnings. Icon + title + description on the left, actions
 * bottom-right. Use it instead of a full modal whenever the body is only a
 * message (delete, over-8h warning, "not on today's timesheet", ...).
 */
export function ConfirmDialogContent({
  title,
  description,
  footer,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  footer: React.ReactNode;
  className?: string;
}) {
  return (
    <DialogContent hideClose className={cn("w-[min(416px,calc(100vw-28px))] gap-6 rounded-lg px-8 pb-6 pt-8", className)}>
      <div className="flex gap-4">
        <AlertCircle aria-hidden="true" className="mt-0.5 size-[22px] shrink-0 fill-ds-warning text-white" />
        <div className="grid min-w-0 gap-2">
          <DialogPrimitive.Title className="text-base font-semibold text-ds-text">{title}</DialogPrimitive.Title>
          {description ? (
            <DialogPrimitive.Description className="text-sm text-ds-text">{description}</DialogPrimitive.Description>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">{footer}</div>
    </DialogContent>
  );
}
