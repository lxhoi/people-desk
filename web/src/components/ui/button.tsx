import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-ds-xs whitespace-nowrap rounded-ds-lg text-ds-base font-normal transition-[transform,color,background-color,border-color] duration-150 ease-ui active:scale-[0.97] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-ds-primary text-ds-text-light-solid hover:bg-ds-primary-hover",
        secondary: "border border-ds-border bg-ds-bg-container text-ds-text hover:bg-ds-bg-text-hover",
        danger: "border border-ds-error-border bg-ds-error-bg text-ds-red-7 hover:bg-ds-error-bg",
        dashed: "border border-dashed border-ds-border bg-ds-bg-container text-ds-text hover:border-ds-primary hover:text-ds-primary-text-active",
        text: "text-ds-text hover:bg-ds-bg-text-hover",
        ghost: "text-ds-text-secondary hover:bg-ds-bg-text-hover hover:text-ds-text",
        link: "text-ds-primary-text-active underline-offset-4 hover:underline p-0 h-auto font-normal",
      },
      size: {
        default: "h-ds-control px-ds-base py-ds-xs",
        sm: "h-ds-xl px-ds-sm text-ds-sm",
        lg: "h-ds-control-lg px-ds-md text-ds-lg",
        icon: "h-ds-control w-ds-control",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  }
);
Button.displayName = "Button";
