import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-ds-base px-ds-xs py-ds-xxs text-ds-sm font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "bg-ds-primary-bg text-ds-primary-text-active",
        success: "bg-ds-success-bg text-ds-success-text-active",
        danger: "bg-ds-error-bg text-ds-error-text",
        warning: "bg-ds-warning-bg text-ds-warning-text-active",
        muted: "bg-surface-muted text-muted",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
