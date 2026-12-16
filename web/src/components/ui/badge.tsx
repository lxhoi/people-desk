import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-ds-base px-ds-xs py-ds-xxs text-ds-sm font-normal transition-colors",
  {
    variants: {
      variant: {
        default: "bg-ds-primary-bg text-ds-primary-text-active",
        success: "bg-ds-success-bg text-ds-green-8",
        danger: "bg-ds-error-bg text-ds-red-7",
        warning: "bg-ds-warning-bg text-ds-gold-9",
        muted: "bg-ds-bg-text-hover text-ds-text-secondary",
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
