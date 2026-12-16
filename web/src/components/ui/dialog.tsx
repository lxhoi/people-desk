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
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ds-bg-mask" />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed left-1/2 top-1/2 z-50 grid max-h-[calc(100vh-var(--spacing-ds-xxl))] w-[min(var(--spacing-ds-modal-md),calc(100vw-var(--spacing-ds-xl)))] -translate-x-1/2 -translate-y-1/2 gap-ds-base overflow-y-auto rounded-ds-xxl border border-ds-border bg-ds-bg-container p-ds-lg shadow-ds-secondary focus:outline-none",
        className
      )}
      {...props}
    >
      {children}
      {hideClose ? null : <DialogPrimitive.Close
        aria-label="Close dialog"
        className="absolute right-ds-base top-ds-base inline-flex h-ds-xl w-ds-xl items-center justify-center rounded-ds-lg border border-ds-border text-ds-text-secondary hover:bg-ds-primary-bg hover:text-ds-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
      >
        <X className="h-ds-base w-ds-base" />
      </DialogPrimitive.Close>}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
DialogContent.displayName = "DialogContent";

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-ds-xxs pr-ds-xl", className)} {...props} />;
}

export const DialogTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn("text-ds-lg font-ds-strong text-ds-text", className)} {...props} />
));
DialogTitle.displayName = "DialogTitle";

export const DialogDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn("text-ds-base text-ds-text-secondary", className)} {...props} />
));
DialogDescription.displayName = "DialogDescription";

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mt-ds-xs flex flex-wrap items-center justify-end gap-ds-xs", className)} {...props} />;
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
    <DialogContent hideClose className={cn("w-[min(var(--spacing-ds-modal-dialog),calc(100vw-var(--spacing-ds-xl)))] gap-ds-lg rounded-ds-lg px-ds-xl pb-ds-lg pt-ds-xl", className)}>
      <div className="flex gap-ds-base">
        <AlertCircle aria-hidden="true" className="mt-ds-xxs size-ds-modal-icon shrink-0 fill-ds-warning text-ds-text-light-solid" />
        <div className="grid min-w-0 gap-ds-xs">
          <DialogPrimitive.Title className="text-ds-lg font-ds-strong text-ds-text">{title}</DialogPrimitive.Title>
          {description ? (
            <DialogPrimitive.Description className="text-ds-base text-ds-text">{description}</DialogPrimitive.Description>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-ds-xs">{footer}</div>
    </DialogContent>
  );
}
