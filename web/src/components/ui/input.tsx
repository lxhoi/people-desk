import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, invalid, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={invalid || props["aria-invalid"]}
      className={cn(
        "flex h-ds-control w-full rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-ds-base text-ds-text placeholder:text-ds-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary disabled:cursor-not-allowed disabled:opacity-50",
        invalid && "border-(length:--ds-line-width-bold) border-ds-error text-ds-red-7 focus-visible:ring-ds-error",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, invalid, rows = 3, ...props }, ref) => (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || props["aria-invalid"]}
      className={cn(
        "flex w-full rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-ds-base text-ds-text placeholder:text-ds-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary disabled:cursor-not-allowed disabled:opacity-50",
        invalid && "border-(length:--ds-line-width-bold) border-ds-error text-ds-red-7 focus-visible:ring-ds-error",
        className
      )}
      {...props}
    />
  )
);
Textarea.displayName = "Textarea";

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, invalid, ...props }, ref) => (
    <select
      ref={ref}
      aria-invalid={invalid || props["aria-invalid"]}
      className={cn(
        "flex h-ds-control w-full rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm text-ds-base text-ds-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary disabled:cursor-not-allowed disabled:opacity-50",
        invalid && "border-(length:--ds-line-width-bold) border-ds-error text-ds-red-7 focus-visible:ring-ds-error",
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
);
Select.displayName = "Select";

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-ds-xs text-ds-base text-ds-text">
      <span className={error ? "text-ds-red-7" : undefined}>{label}</span>
      {children}
      {error ? <span className="text-ds-sm font-ds-strong text-ds-red-7">{error}</span> : null}
    </label>
  );
}
