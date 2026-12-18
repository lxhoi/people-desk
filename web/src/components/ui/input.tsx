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

const TEXTAREA_CLASS =
  "flex w-full rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-ds-base text-ds-text placeholder:text-ds-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Multi-line text field. With `maxLength`, a character counter ("12 / 500") sits under the field's right edge,
 * as in the DS TextArea with showCount. Works controlled and with react-hook-form's register().
 */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, invalid, rows = 3, maxLength, onChange, ...props }, ref) => {
    const innerRef = React.useRef<HTMLTextAreaElement>(null);
    const [count, setCount] = React.useState(() => String(props.value ?? props.defaultValue ?? "").length);
    const setRefs = React.useCallback(
      (node: HTMLTextAreaElement | null) => {
        innerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );
    // Values set from outside (a controlled value, or a form reset) do not fire onChange: re-read the field after each render.
    React.useEffect(() => {
      if (maxLength === undefined || !innerRef.current) return;
      const length = innerRef.current.value.length;
      if (length !== count) setCount(length);
    });

    const field = (
      <textarea
        ref={setRefs}
        rows={rows}
        maxLength={maxLength}
        aria-invalid={invalid || props["aria-invalid"]}
        className={cn(
          TEXTAREA_CLASS,
          invalid && "border-(length:--ds-line-width-bold) border-ds-error text-ds-red-7 focus-visible:ring-ds-error",
          className
        )}
        onChange={(event) => {
          setCount(event.target.value.length);
          onChange?.(event);
        }}
        {...props}
      />
    );
    if (maxLength === undefined) return field;
    return (
      <span className="grid gap-ds-xxs">
        {field}
        <span aria-live="polite" className={cn("justify-self-end text-ds-sm tabular-nums", count >= maxLength ? "text-ds-red-7" : "text-ds-text-secondary")}>
          {count} / {maxLength}
        </span>
      </span>
    );
  }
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
