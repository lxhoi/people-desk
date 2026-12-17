"use client";

import * as Popover from "@radix-ui/react-popover";
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  ChevronDown,
  Clock,
  LayoutDashboard,
  Menu,
  RotateCcw,
  Search,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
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

type NavLeaf = { href: string; label: string; area: AppArea; hide?: (role: Role) => boolean };
type NavModule = {
  key: string;
  label: string;
  icon: typeof LayoutDashboard;
  href?: string;
  area?: AppArea;
  items?: NavLeaf[];
};

/** Left navigation, following the peopleDesk IA (CS-05): one entry per module, pages nested under it. */
const NAV_MODULES: NavModule[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard, href: "/", area: "overview" },
  {
    key: "time",
    label: "Projects & time",
    icon: Clock,
    items: [
      { href: "/projects", label: "Projects", area: "projects" },
      { href: "/time", label: "Time tracking", area: "time" },
    ],
  },
  {
    key: "reports",
    label: "Reports & invoices",
    icon: BarChart3,
    items: [
      { href: "/reports?scope=personal", label: "Personal report", area: "reports" },
      { href: "/reports?scope=team", label: "Team report", area: "reports", hide: (role) => role === "employee" },
      { href: "/invoices", label: "Invoices", area: "invoices" },
    ],
  },
  {
    key: "leave",
    label: "Calendar & leave",
    icon: CalendarDays,
    items: [{ href: "/leave", label: "Leave requests", area: "leave" }],
  },
  {
    key: "hiring",
    label: "Hiring & candidates",
    icon: Briefcase,
    items: [
      { href: "/hiring", label: "Job postings", area: "hiring" },
      { href: "/hiring?tab=workflows", label: "Hiring workflows", area: "hiringSetup" },
      { href: "/hiring?tab=templates", label: "Email templates", area: "hiringSetup" },
      { href: "/hiring?tab=assessments", label: "Assessments", area: "hiringSetup" },
    ],
  },
];

/** Matches a nav href (path plus optional query) against the current location. */
function isHrefActive(href: string, pathname: string, search: URLSearchParams) {
  const [path, query] = href.split("?");
  const onPath = pathname === path || (path !== "/" && pathname.startsWith(`${path}/`));
  if (!onPath) return false;
  if (path === "/hiring" && pathname.startsWith("/hiring/")) return !query;
  const wanted = new URLSearchParams(query ?? "");
  if (path === "/hiring" && !query) return !search.get("tab") || search.get("tab") === "jobs";
  if (path === "/reports" && wanted.get("scope") === "personal") return search.get("scope") === "personal";
  if (path === "/reports" && wanted.get("scope") === "team") return search.get("scope") !== "personal";
  for (const [key, value] of wanted) if (search.get(key) !== value) return false;
  return true;
}

const itemClass = (active: boolean) =>
  cn(
    "flex min-h-11 w-full items-center gap-ds-sm rounded-ds-lg px-ds-sm py-ds-xs text-left text-ds-base font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent lg:min-h-ds-control-lg",
    active ? "bg-accent-soft text-ds-primary-text-active" : "text-muted hover:bg-surface-muted hover:text-foreground",
  );

function WorkspaceNavigationLinks({
  activeHref,
  onNavigate,
  role,
  search,
}: {
  activeHref: string;
  onNavigate?: () => void;
  role: Role;
  search: URLSearchParams;
}) {
  const modules = NAV_MODULES.map((module) => ({
    ...module,
    items: module.items?.filter((item) => canAccess(role, item.area) && !item.hide?.(role)),
  })).filter((module) => (module.items ? module.items.length > 0 : module.area ? canAccess(role, module.area) : false));

  const activeModule = modules.find((module) =>
    module.items ? module.items.some((item) => isHrefActive(item.href, activeHref, search)) : false,
  )?.key;
  // Every module starts open, as in the IA navbar; people can collapse the ones they do not use.
  const [openModules, setOpenModules] = useState<Set<string>>(() => new Set(NAV_MODULES.map((module) => module.key)));
  const [lastActiveModule, setLastActiveModule] = useState(activeModule);
  if (activeModule !== lastActiveModule) {
    setLastActiveModule(activeModule);
    if (activeModule && !openModules.has(activeModule)) setOpenModules(new Set([...openModules, activeModule]));
  }

  const toggle = (key: string) =>
    setOpenModules((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <nav className="grid gap-ds-xxs" aria-label="Main navigation">
      {modules.map(({ key, label, icon: Icon, href, items }) => {
        if (!items) {
          const active = href === activeHref;
          return (
            <Link
              key={key}
              href={href!}
              aria-current={active ? "page" : undefined}
              onNavigate={onNavigate}
              className={itemClass(active)}
            >
              <Icon className="size-ds-base shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {label}
            </Link>
          );
        }

        const open = openModules.has(key);
        const containsActive = activeModule === key;
        const listId = `nav-module-${key}`;
        return (
          <div key={key} className="grid gap-ds-xxs">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => toggle(key)}
              className={cn(
                itemClass(false),
                containsActive && "text-ds-primary-text-active hover:text-ds-primary-text-active",
              )}
            >
              <Icon className="size-ds-base shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="flex-1">{label}</span>
              <ChevronDown
                className={cn("size-ds-sm shrink-0 transition-transform", open && "rotate-180")}
                aria-hidden="true"
              />
            </button>
            {open ? (
              <ul id={listId} className="grid gap-ds-xxs pl-ds-lg">
                {items.map((item) => {
                  const active = isHrefActive(item.href, activeHref, search);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        onNavigate={onNavigate}
                        className={itemClass(active)}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}

function WorkspaceNavigationWithSearch(props: { activeHref: string; onNavigate?: () => void; role: Role }) {
  const searchParams = useSearchParams();
  return <WorkspaceNavigationLinks {...props} search={new URLSearchParams(searchParams.toString())} />;
}

function WorkspaceNavigation(props: { activeHref: string; onNavigate?: () => void; role: Role }) {
  return (
    <Suspense fallback={<WorkspaceNavigationLinks {...props} search={new URLSearchParams()} />}>
      <WorkspaceNavigationWithSearch {...props} />
    </Suspense>
  );
}

/** The current tab's name, shown at the top left of the header in place of the peopleDesk logo. */
function resolveTabTitle(activeHref: string, search: URLSearchParams) {
  for (const navModule of NAV_MODULES) {
    if (!navModule.items) {
      if (navModule.href === activeHref) return navModule.label;
      continue;
    }
    const leaf = navModule.items.find((item) => isHrefActive(item.href, activeHref, search));
    if (leaf) return leaf.label;
  }
  return undefined;
}

function HeaderTitle({ pageTitle, activeHref, search }: { pageTitle?: string; activeHref: string; search: URLSearchParams }) {
  const title = pageTitle ?? resolveTabTitle(activeHref, search);
  return title ? <p className="truncate text-ds-lg font-ds-strong text-ds-text">{title}</p> : null;
}

function HeaderTitleWithSearch(props: { pageTitle?: string; activeHref: string }) {
  const searchParams = useSearchParams();
  return <HeaderTitle {...props} search={new URLSearchParams(searchParams.toString())} />;
}

export function AppShell({ children, activeNavHref, pageTitle }: { children: ReactNode; activeNavHref?: string; pageTitle?: string }) {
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
            <Suspense fallback={<HeaderTitle pageTitle={pageTitle} activeHref={activeNavHref ?? pathname} search={new URLSearchParams()} />}>
              <HeaderTitleWithSearch pageTitle={pageTitle} activeHref={activeNavHref ?? pathname} />
            </Suspense>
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
