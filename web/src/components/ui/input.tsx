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
        "flex h-9 w-full rounded-lg border border-[#dfd8f7] bg-white px-3 py-1.5 text-sm text-[#29213d] placeholder:text-[#8f86a6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5] disabled:cursor-not-allowed disabled:opacity-50",
        invalid && "border-2 border-[#b4233b] text-[#b4233b] focus-visible:ring-[#b4233b]",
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
        "flex min-h-[84px] w-full rounded-lg border border-[#dfd8f7] bg-white px-3 py-2 text-sm text-[#29213d] placeholder:text-[#8f86a6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5] disabled:cursor-not-allowed disabled:opacity-50",
        invalid && "border-2 border-[#b4233b] text-[#b4233b] focus-visible:ring-[#b4233b]",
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
        "flex h-9 w-full rounded-lg border border-[#dfd8f7] bg-white px-3 py-1.5 text-sm text-[#29213d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5] disabled:cursor-not-allowed disabled:opacity-50",
        invalid && "border-2 border-[#b4233b] text-[#b4233b] focus-visible:ring-[#b4233b]",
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
    <label className="grid gap-1.5 text-sm font-semibold text-[#29213d]">
      <span className={error ? "text-[#b4233b]" : undefined}>{label}</span>
      {children}
      {error ? <span className="text-xs font-semibold text-[#b4233b]">{error}</span> : null}
    </label>
  );
}
