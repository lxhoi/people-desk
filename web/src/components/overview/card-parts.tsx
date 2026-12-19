import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/* Shared building blocks of the Overview cards. */

export function OverviewCard({ title, badge, action, children, className }: { title?: string; badge?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn("flex min-w-0 flex-col", className)}>
      {title ? (
        <div className={cn("flex min-h-ds-xxl items-center justify-between gap-ds-base border-b border-ds-border-secondary pl-ds-lg", action ? "pr-ds-xs" : "pr-ds-lg")}>
          <h2 className="flex items-center gap-ds-xs text-ds-lg font-ds-strong text-ds-text">{title}{badge}</h2>
          {action}
        </div>
      ) : null}
      <div className="flex flex-1 flex-col gap-ds-sm p-ds-lg">{children}</div>
    </Card>
  );
}

/** Icon-only "open" link for a card header; the old text stays as its accessible name and tooltip. */
export function CardLink({ href, label }: { href: string; label: string }) {
  return (
    <span className="group/open relative shrink-0">
      <Button
        asChild
        variant="ghost"
        size="sm"
        className="size-ds-xl bg-ds-fill-tertiary p-0 text-ds-text hover:bg-ds-fill-secondary hover:text-ds-text"
      >
        <Link href={href} aria-label={label}>
          <ArrowUpRight aria-hidden className="size-ds-control-xs" />
        </Link>
      </Button>
      <span
        aria-hidden
        className="pointer-events-none absolute right-0 top-full z-10 mt-ds-xs hidden w-max rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xs text-ds-sm text-ds-text shadow-ds-secondary group-hover/open:block group-has-[:focus-visible]/open:block"
      >
        {label}
      </span>
    </span>
  );
}

export function EmptyState({ children, action, small }: { children: ReactNode; action?: ReactNode; small?: boolean }) {
  return (
    <div className={cn("flex flex-1 flex-col items-center justify-center gap-ds-xs text-center", small ? "py-ds-xs" : "py-ds-lg")}>
      <p className="max-w-ds-screen-xs text-ds-base text-ds-text-secondary">{children}</p>
      {action}
    </div>
  );
}
