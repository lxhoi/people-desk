import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/* Shared building blocks of the Overview cards. */

export function OverviewCard({ title, badge, action, children, className, scroll = true }: { title?: string; badge?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; /** False when the content scrolls by itself or shows tooltips outside the card. */ scroll?: boolean }) {
  return (
    <Card className={cn("flex min-w-0 flex-col border-0 fit:min-h-0", className)}>
      {title ? (
        <div className={cn("flex min-h-ds-xxl shrink-0 items-center justify-between gap-ds-base fit:gap-ds-xs rounded-t-ds-xl bg-ds-fill-quaternary pl-ds-lg fit:min-h-ds-control-lg fit:pl-ds-sm roomy:pl-ds-base", action ? "pr-ds-xs" : "pr-ds-lg fit:pr-ds-sm")}>
          <h2 className="flex items-center gap-ds-xs text-ds-lg fit:whitespace-nowrap fit:text-ds-base fit:*:px-ds-xxs fit:*:py-0 fit:*:text-ds-xs font-ds-strong text-ds-text">{title}{badge}</h2>
          {action}
        </div>
      ) : null}
      <div className={cn("flex flex-1 flex-col gap-ds-sm p-ds-lg fit:min-h-0 fit:p-ds-sm roomy:p-ds-base", "@container", scroll && "fit-scroll")}>{children}</div>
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

export function SkeletonBar({ className }: { className?: string }) {
  return <div className={cn("h-ds-control-sm animate-pulse rounded-ds-base bg-ds-fill-secondary motion-reduce:animate-none", className)} />;
}

export function PeopleSkeleton() {
  return (
    <div className="grid gap-ds-sm" aria-hidden>
      {[0, 1, 2].map((key) => (
        <div key={key} className="flex items-center gap-ds-sm">
          <div className="size-ds-control animate-pulse rounded-ds-full bg-ds-fill-secondary motion-reduce:animate-none" />
          <SkeletonBar className="flex-1" />
        </div>
      ))}
    </div>
  );
}
