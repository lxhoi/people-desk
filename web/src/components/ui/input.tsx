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
        "flex h-9 w-full rounded-ds-lg border border-ds-border bg-white px-ds-sm py-ds-xs text-ds-base text-ds-text placeholder:text-ds-text-placeholder focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary disabled:cursor-not-allowed disabled:opacity-50",
        invalid && "border-2 border-ds-error text-ds-error-text focus-visible:ring-ds-error",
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
  ({ className, invalid, ...props }, ref) => (
    <textarea
      ref={ref}
      aria-invalid={invalid || props["aria-invalid"]}
      className={cn(
        "flex min-h-[84px] w-full rounded-ds-lg border border-ds-border bg-white px-ds-sm py-ds-xs text-ds-base text-ds-text placeholder:text-ds-text-placeholder focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary disabled:cursor-not-allowed disabled:opacity-50",
        invalid && "border-2 border-ds-error text-ds-error-text focus-visible:ring-ds-error",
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
        "flex h-9 w-full rounded-ds-lg border border-ds-border bg-white px-ds-sm py-ds-xs text-ds-base text-ds-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary disabled:cursor-not-allowed disabled:opacity-50",
        invalid && "border-2 border-ds-error text-ds-error-text focus-visible:ring-ds-error",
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
      <span className={error ? "text-ds-error-text" : undefined}>{label}</span>
      {children}
      {error ? <span className="text-ds-sm font-semibold text-ds-error-text">{error}</span> : null}
    </label>
  );
}
