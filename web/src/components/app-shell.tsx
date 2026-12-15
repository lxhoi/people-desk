"use client";

import * as Popover from "@radix-ui/react-popover";
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  Clock,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Receipt,
  RotateCcw,
  Search,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { WORKFLOW_SETTINGS_HREF } from "@/components/hiring/hiring-nav";
import { HrNotifications } from "@/components/hiring/hr-notifications";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/input";
import { useAppMutation, useAppState, useResetAppState } from "@/lib/queries";
import type { Role } from "@/lib/types";
import { canAccess, type AppArea } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { DEMO_COMPANY, DEMO_USER } from "@/lib/demo-identity";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard, area: "overview" as AppArea },
      { href: "/time", label: "Time tracking", icon: Clock, area: "time" as AppArea },
      { href: "/projects", label: "Projects", icon: FolderKanban, area: "projects" as AppArea },
      { href: "/leave", label: "Leave", icon: CalendarDays, area: "leave" as AppArea },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/reports", label: "Reports", icon: BarChart3, area: "reports" as AppArea },
      { href: "/invoices", label: "Invoices", icon: Receipt, area: "invoices" as AppArea },
    ],
  },
  {
    label: "Recruiting",
    items: [
      { href: "/hiring", label: "Hiring", icon: Briefcase, area: "hiring" as AppArea },
      { href: WORKFLOW_SETTINGS_HREF, label: "Workflow", icon: Workflow, area: "hiringSetup" as AppArea },
    ],
  },
];

function WorkspaceNavigation({
  activeHref,
  onNavigate,
  role,
}: {
  activeHref: string;
  onNavigate?: () => void;
  role: Role;
}) {
  return (
    <nav className="grid gap-ds-md" aria-label="Main navigation">
      {NAV_GROUPS.map((group) => ({ ...group, items: group.items.filter((item) => canAccess(role, item.area)) }))
        .filter((group) => group.items.length > 0)
        .map((group) => (
        <div key={group.label}>
          <p className="mb-ds-xxs px-ds-sm text-ds-sm font-medium text-muted">{group.label}</p>
          <div className="grid gap-ds-xxs">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = activeHref === href || (href !== "/" && activeHref.startsWith(`${href}/`));

              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onNavigate={onNavigate}
                  className={cn(
                    "flex min-h-11 items-center gap-ds-sm rounded-ds-lg px-ds-sm py-ds-xs text-ds-base font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent lg:min-h-ds-control-lg",
                    active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-muted hover:text-foreground",
                  )}
                >
                  <Icon className="size-ds-base shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ children, activeNavHref }: { children: ReactNode; activeNavHref?: string }) {
  const pathname = usePathname();
  const isTimesheet = pathname === "/time";
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const resetMutation = useResetAppState();
  const { notify } = useToast();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeMobileNavigation = (event: MediaQueryListEvent) => {
      if (event.matches) setNavigationOpen(false);
    };
    desktop.addEventListener("change", closeMobileNavigation);
    return () => desktop.removeEventListener("change", closeMobileNavigation);
  }, []);

  const handleRoleChange = (role: Role) => {
    mutation.mutate((draft) => {
      draft.role = role;
    });
    notify(`Switched demo role to ${role === "admin" ? "Admin / HR" : role}`);
  };

  const handleReset = async () => {
    await resetMutation.mutateAsync();
    setDemoOpen(false);
    notify("Demo data reset to initial state.");
  };

  return (
    <div className={cn("flex min-h-screen bg-background text-foreground", isTimesheet && "lg:h-dvh lg:min-h-0")}>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 overflow-y-auto border-r border-line bg-surface p-ds-sm lg:block">
        <Link href="/" className="mb-ds-lg flex items-center gap-ds-sm rounded-ds-lg px-ds-xs py-ds-xxs outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={DEMO_COMPANY.logo} alt="" width={40} height={40} className="size-ds-control-lg shrink-0 rounded-ds-lg" />
          <span>
            <span className="block text-ds-base font-semibold">{DEMO_COMPANY.name}</span>
            <span className="block text-ds-sm text-muted">Workspace</span>
          </span>
        </Link>
        <WorkspaceNavigation role={state.role} activeHref={activeNavHref ?? pathname} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-ds-base border-b border-line bg-surface px-ds-base sm:px-ds-lg xl:px-ds-xl">
          <div className="flex min-w-0 items-center gap-ds-xs">
            <Dialog open={navigationOpen} onOpenChange={setNavigationOpen}>
              <DialogTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Open navigation"
                  className="size-11 text-foreground hover:bg-surface-muted lg:hidden"
                >
                  <Menu className="size-ds-md" aria-hidden="true" />
                </Button>
              </DialogTrigger>
              <DialogContent className="inset-y-0 left-0 flex h-dvh max-h-none w-[min(19rem,calc(100vw-2rem))] translate-x-0 translate-y-0 flex-col gap-ds-md rounded-none border-0 border-r border-line p-ds-base">
                <div className="flex min-h-ds-xl flex-col justify-center pr-ds-xxl">
                  <DialogTitle className="text-ds-lg font-semibold text-foreground">{DEMO_COMPANY.name} workspace</DialogTitle>
                  <DialogDescription className="sr-only">Navigate to another section of People Desk.</DialogDescription>
                </div>
                <WorkspaceNavigation role={state.role} activeHref={activeNavHref ?? pathname} onNavigate={() => setNavigationOpen(false)} />
              </DialogContent>
            </Dialog>
            <Link href="/" aria-label="peopleDesk home" className="flex shrink-0 items-center rounded-ds-base outline-none focus-visible:ring-2 focus-visible:ring-accent">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/peopledesk-logo.svg" alt="peopleDesk" width={100} height={24} className="h-ds-lg w-auto" />
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-ds-xs sm:gap-ds-sm">
            <form role="search" className="relative hidden md:block" onSubmit={(event) => event.preventDefault()}>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search"
                placeholder="Search people, projects…"
                className="h-ds-xl w-72 rounded-ds-lg border border-line bg-surface pl-ds-xl pr-ds-sm text-ds-base text-foreground outline-none placeholder:text-muted focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
              />
            </form>
            <HrNotifications />
            <Popover.Root open={demoOpen} onOpenChange={setDemoOpen}>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  aria-label="Account menu"
                  className="grid size-11 shrink-0 place-items-center rounded-ds-full outline-none focus-visible:ring-2 focus-visible:ring-accent sm:size-ds-xl"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={DEMO_USER.avatar} alt={DEMO_USER.name} width={32} height={32} className="size-ds-xl rounded-ds-full" />
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  aria-label="Account menu"
                  align="end"
                  sideOffset={8}
                  collisionPadding={12}
                  className="z-50 grid w-56 gap-ds-sm rounded-ds-xl border border-line bg-surface p-ds-sm shadow-ds-secondary"
                >
                  <Field label="View as role">
                    <Select
                      value={state.role}
                      onChange={(event) => handleRoleChange(event.target.value as Role)}
                      className="border-line text-foreground"
                    >
                      <option value="admin">Admin / HR</option>
                      <option value="manager">Manager</option>
                      <option value="employee">Employee</option>
                    </Select>
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleReset}
                    disabled={resetMutation.isPending}
                    className="justify-start text-muted hover:bg-surface-muted hover:text-foreground"
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    Reset sample data
                  </Button>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>
        </header>

        <main className={cn(
          "mx-auto w-full flex-1 px-ds-base py-ds-lg sm:px-ds-lg xl:px-ds-xl",
          "max-w-none",
          isTimesheet && "lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto",
        )}>
          {children}
        </main>
      </div>
    </div>
  );
}
