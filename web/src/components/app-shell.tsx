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
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { HrNotifications } from "@/components/hiring/hr-notifications";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/input";
import { useAppState, useResetAppState } from "@/lib/queries";
import type { Role } from "@/lib/types";
import { canAccess, isWorkspaceRole, type AppArea } from "@/lib/permissions";
import { ExternalRoleGate, RoleSelect } from "@/components/demo-role";
import { cn } from "@/lib/utils";
import { DEMO_COMPANY, DEMO_USER } from "@/lib/demo-identity";

type NavLeaf = { href: string; label: string; area: AppArea; hide?: (role: Role) => boolean };
type NavModule = {
  key: string;
  label: string;
  icon: typeof LayoutDashboard;
  /** Name beside the icon in the module rail. */
  short: string;
  href?: string;
  area?: AppArea;
  items?: NavLeaf[];
};

/** Left navigation, following the peopleDesk IA (CS-05): one entry per module, pages nested under it. */
const NAV_MODULES: NavModule[] = [
  { key: "overview", label: "Overview", short: "Overview", icon: LayoutDashboard, href: "/", area: "overview" },
  {
    key: "time",
    label: "Projects & time",
    short: "Time",
    icon: Clock,
    items: [
      { href: "/projects", label: "Projects", area: "projects" },
      { href: "/time", label: "Time tracking", area: "time" },
    ],
  },
  {
    key: "reports",
    label: "Reports & invoices",
    short: "Reports",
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
    short: "Leave",
    icon: CalendarDays,
    items: [{ href: "/leave", label: "Leave requests", area: "leave" }],
  },
  {
    key: "hiring",
    label: "Hiring & candidates",
    short: "Hiring",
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
  const modules = visibleModules(role);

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

/** The current tab's name, used as the page title when a page renders no title row of its own. */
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
  return title ? <p className="truncate text-ds-h2 font-ds-strong text-ds-text">{title}</p> : null;
}

function HeaderTitleWithSearch(props: { pageTitle?: string; activeHref: string }) {
  const searchParams = useSearchParams();
  return <HeaderTitle {...props} search={new URLSearchParams(searchParams.toString())} />;
}

/** The page's title row: a white bar across the top of the main column, title on the left, actions and HeaderUtilities on the right. */
export const PAGE_HEADER_CLASS =
  "sticky top-0 z-30 -mx-ds-base flex flex-wrap items-center justify-between gap-ds-base border-b border-ds-border bg-ds-bg-container px-ds-base py-ds-sm sm:-mx-ds-lg sm:px-ds-lg xl:-mx-ds-xl xl:px-ds-xl";

type ShellContextValue = { openNavigation: () => void; registerHeader: () => () => void };
const ShellContext = createContext<ShellContextValue | null>(null);

/**
 * Search, notifications, account menu (and the menu button on small screens), shown at the right end
 * of each page's title row, as in the one-row page header layout. Put it last in the page's <header>.
 */
export function HeaderUtilities({ standalone = false }: { standalone?: boolean }) {
  const shell = useContext(ShellContext);
  const resetMutation = useResetAppState();
  const { notify } = useToast();
  const [demoOpen, setDemoOpen] = useState(false);

  useLayoutEffect(() => {
    if (standalone || !shell) return;
    return shell.registerHeader();
  }, [shell, standalone]);

  const handleReset = async () => {
    await resetMutation.mutateAsync();
    setDemoOpen(false);
    notify("Demo data reset to initial state.");
  };

  return (
    <div className="flex shrink-0 items-center gap-ds-xs">
      <HrNotifications />
      <Popover.Root open={demoOpen} onOpenChange={setDemoOpen}>
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label="Account menu"
            className="grid size-ds-control shrink-0 place-items-center rounded-ds-full outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DEMO_USER.avatar} alt={DEMO_USER.name} width={32} height={32} className="size-ds-control rounded-ds-full" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            aria-label="Account menu"
            align="end"
            sideOffset={8}
            collisionPadding={12}
            className="z-50 grid w-ds-list-content gap-ds-sm rounded-ds-xl border border-ds-border bg-ds-bg-container p-ds-sm shadow-ds-secondary"
          >
            <Field label="View as role">
              <RoleSelect />
            </Field>
            <Button type="button" variant="ghost" size="sm" onClick={handleReset} disabled={resetMutation.isPending} className="justify-start">
              <RotateCcw className="size-ds-sm" aria-hidden="true" />
              Reset sample data
            </Button>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {shell ? (
        <Button type="button" size="icon" variant="ghost" aria-label="Open navigation" className="lg:hidden" onClick={shell.openNavigation}>
          <Menu className="size-ds-base" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

/** "Quick search ⌘K": a filled search field for a page's title row. ⌘K / Ctrl+K focuses it. */
export function QuickSearch() {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <form role="search" className="relative w-ds-list-content" onSubmit={(event) => event.preventDefault()}>
      <Search className="pointer-events-none absolute left-ds-sm top-1/2 size-ds-base -translate-y-1/2 text-ds-text-secondary" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        aria-label="Quick search"
        aria-keyshortcuts="Meta+K Control+K"
        placeholder="Quick search"
        className="h-ds-control w-full rounded-ds-lg border border-transparent bg-ds-fill-tertiary pl-ds-xl pr-ds-xxl text-ds-base text-ds-text outline-none placeholder:text-ds-text-secondary focus-visible:border-ds-primary focus-visible:bg-ds-bg-container focus-visible:ring-2 focus-visible:ring-ds-primary"
      />
      <kbd aria-hidden="true" className="pointer-events-none absolute right-ds-sm top-1/2 -translate-y-1/2 font-sans text-ds-sm font-ds-strong text-ds-text-secondary">⌘K</kbd>
    </form>
  );
}

/** Every page a role can open, as one flat list, for the menu search. */
function visibleModules(role: Role) {
  return NAV_MODULES.map((module) => ({
    ...module,
    items: module.items?.filter((item) => canAccess(role, item.area) && !item.hide?.(role)),
  })).filter((module) => (module.items ? module.items.length > 0 : module.area ? canAccess(role, module.area) : false));
}

function moduleLeaves(module: NavModule): NavLeaf[] {
  return module.items ?? [{ href: module.href!, label: module.label, area: module.area! }];
}

function matchMenuTabs(role: Role, query: string) {
  const needle = query.trim().toLowerCase();
  return visibleModules(role).flatMap((module) =>
    moduleLeaves(module)
      .filter((leaf) => leaf.label.toLowerCase().includes(needle) || module.label.toLowerCase().includes(needle))
      .map((leaf) => ({ ...leaf, moduleLabel: module.label })),
  );
}

/** "Search menu": finds a menu tab by its name or its module's name. */
function MenuSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <form role="search" className="relative" onSubmit={(event) => event.preventDefault()}>
      <Search className="pointer-events-none absolute left-ds-sm top-1/2 size-ds-sm -translate-y-1/2 text-ds-text-secondary" aria-hidden="true" />
      <input
        type="search"
        aria-label="Search menu"
        placeholder="Search menu"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onChange("");
        }}
        className="h-ds-control w-full rounded-ds-lg border border-ds-border bg-ds-bg-container pl-ds-xl pr-ds-sm text-ds-base text-ds-text outline-none placeholder:text-ds-text-placeholder focus-visible:border-ds-primary focus-visible:ring-2 focus-visible:ring-ds-primary"
      />
    </form>
  );
}

/** Menu tabs whose name matches the search, each with its module underneath. */
function MenuSearchResults({
  role,
  query,
  activeHref,
  search,
  onNavigate,
}: {
  role: Role;
  query: string;
  activeHref: string;
  search: URLSearchParams;
  onNavigate?: () => void;
}) {
  const results = matchMenuTabs(role, query);
  if (results.length === 0) {
    return (
      <p role="status" className="px-ds-xs py-ds-sm text-ds-base text-ds-text-secondary">
        No menu tabs match &ldquo;{query.trim()}&rdquo;.
      </p>
    );
  }
  return (
    <ul className="grid gap-ds-xxs" aria-label="Menu search results">
      {results.map((leaf) => {
        const active = isHrefActive(leaf.href, activeHref, search);
        return (
          <li key={leaf.href}>
            <Link href={leaf.href} aria-current={active ? "page" : undefined} onNavigate={onNavigate} className={cn(itemClass(active), "flex-col items-start gap-0")}>
              <span>{leaf.label}</span>
              <span className="text-ds-sm font-normal text-ds-text-secondary">{leaf.moduleLabel}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** The people's company, pinned to the bottom of the sidebar. */
function WorkspaceFooter({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn("flex items-center gap-ds-sm", compact && "justify-center")} title={compact ? `${DEMO_COMPANY.name} workspace` : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={DEMO_COMPANY.logo} alt={compact ? `${DEMO_COMPANY.name} workspace` : ""} width={32} height={32} className="size-ds-control shrink-0 rounded-ds-lg" />
      {compact ? null : (
        <span className="min-w-0">
          <span className="block truncate text-ds-base font-ds-strong text-ds-text">{DEMO_COMPANY.name}</span>
          <span className="block text-ds-sm text-ds-text-secondary">Workspace</span>
        </span>
      )}
    </div>
  );
}

/* Collapsed state of the desktop sidebar, kept across pages and visits. */
const SIDEBAR_COLLAPSED_KEY = "peopledesk-sidebar-collapsed";
const sidebarListeners = new Set<() => void>();
function subscribeSidebar(listener: () => void) {
  sidebarListeners.add(listener);
  return () => {
    sidebarListeners.delete(listener);
  };
}
const readSidebarCollapsed = () => window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
function setSidebarCollapsed(collapsed: boolean) {
  window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
  sidebarListeners.forEach((listener) => listener());
}

/**
 * Desktop sidebar as a 2-level menu: a rail of modules (icon + name side by side) on the left, and the
 * active module's tabs in a panel beside it. A module with a single page (Overview) has no panel.
 * Collapsing narrows the rail to icons and hides the panel.
 */
function DesktopSidebar({ role, activeHref, search }: { role: Role; activeHref: string; search: URLSearchParams }) {
  const collapsed = useSyncExternalStore(subscribeSidebar, readSidebarCollapsed, () => false);
  const [query, setQuery] = useState("");
  const modules = visibleModules(role);
  const activeModule =
    modules.find((module) => moduleLeaves(module).some((leaf) => isHrefActive(leaf.href, activeHref, search))) ?? modules[0];
  const showPanel = !collapsed && Boolean(activeModule?.items);

  return (
    <aside aria-label="Sidebar" className="sticky top-0 hidden h-dvh shrink-0 border-r border-ds-border bg-ds-bg-container lg:flex">
      <div className={cn("flex flex-col", collapsed ? "w-ds-menu-collapsed" : "w-ds-dropdown")}>
        <div
          className={cn(
            "flex h-ds-layout-header shrink-0 items-center",
            collapsed ? "justify-center" : "justify-between gap-ds-xs pl-ds-sm pr-ds-xs",
          )}
        >
          <Link href="/" aria-label="People Desk home" className="rounded-ds-lg outline-none focus-visible:ring-2 focus-visible:ring-ds-primary">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/peopledesk-mark.svg" alt="" width={40} height={40} className="size-ds-control-lg" />
          </Link>
          {collapsed ? null : (
            <Button type="button" size="icon" variant="ghost" aria-label="Collapse sidebar" title="Collapse sidebar" onClick={() => setSidebarCollapsed(true)}>
              <PanelLeftClose className="size-ds-base" aria-hidden="true" />
            </Button>
          )}
        </div>
        {collapsed ? (
          <div className="flex justify-center pb-ds-xs">
            <Button type="button" size="icon" variant="ghost" aria-label="Expand sidebar" title="Expand sidebar" onClick={() => setSidebarCollapsed(false)}>
              <PanelLeftOpen className="size-ds-base" aria-hidden="true" />
            </Button>
          </div>
        ) : null}
        <nav aria-label="Modules" className="grid flex-1 content-start gap-ds-xxs overflow-y-auto px-ds-xs py-ds-xxs">
          {modules.map((module) => {
            const Icon = module.icon;
            const active = module.key === activeModule?.key;
            const firstHref = moduleLeaves(module)[0].href;
            return (
              <Link
                key={module.key}
                href={firstHref}
                aria-current={active ? "true" : undefined}
                aria-label={module.label}
                title={module.label}
                onNavigate={() => setQuery("")}
                className={cn(
                  "flex min-h-ds-control-lg items-center gap-ds-xs rounded-ds-lg text-ds-base outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ds-primary",
                  collapsed ? "justify-center" : "px-ds-sm",
                  active
                    ? "bg-ds-primary-bg font-ds-strong text-ds-primary-text-active"
                    : "text-ds-text-secondary hover:bg-ds-bg-text-hover hover:text-ds-text",
                )}
              >
                <Icon className="size-ds-base shrink-0" strokeWidth={1.75} aria-hidden="true" />
                {collapsed ? null : <span className="truncate">{module.short}</span>}
              </Link>
            );
          })}
        </nav>
        <div className={cn("flex h-ds-layout-header shrink-0 items-center", collapsed ? "justify-center" : "px-ds-sm")}>
          <WorkspaceFooter compact={collapsed} />
        </div>
      </div>

      {showPanel && activeModule ? (
        <div className="flex w-ds-list-content flex-col border-l border-ds-border-secondary">
          <div className="flex h-ds-layout-header shrink-0 items-center pl-ds-base pr-ds-xs">
            <p className="truncate text-ds-lg font-ds-strong text-ds-text">{activeModule.label}</p>
          </div>
          <div className="px-ds-sm pb-ds-sm">
            <MenuSearch value={query} onChange={setQuery} />
          </div>
          <div className="flex-1 overflow-y-auto px-ds-sm pb-ds-sm">
            {query.trim() ? (
              <MenuSearchResults role={role} query={query} activeHref={activeHref} search={search} onNavigate={() => setQuery("")} />
            ) : (
              <nav aria-label={activeModule.label}>
                <ul className="grid gap-ds-xxs">
                  {moduleLeaves(activeModule).map((leaf) => {
                    const active = isHrefActive(leaf.href, activeHref, search);
                    return (
                      <li key={leaf.href}>
                        <Link href={leaf.href} aria-current={active ? "page" : undefined} className={itemClass(active)}>
                          {leaf.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            )}
          </div>
        </div>
      ) : null}
    </aside>
  );
}

function DesktopSidebarWithSearch(props: { role: Role; activeHref: string }) {
  const searchParams = useSearchParams();
  return <DesktopSidebar {...props} search={new URLSearchParams(searchParams.toString())} />;
}

function MobileNavigationWithSearch(props: { role: Role; activeHref: string; query: string; onNavigate: () => void }) {
  const searchParams = useSearchParams();
  const search = new URLSearchParams(searchParams.toString());
  return props.query.trim() ? (
    <MenuSearchResults {...props} search={search} />
  ) : (
    <WorkspaceNavigationLinks role={props.role} activeHref={props.activeHref} onNavigate={props.onNavigate} search={search} />
  );
}

export function AppShell({ children, activeNavHref, pageTitle }: { children: ReactNode; activeNavHref?: string; pageTitle?: string }) {
  const pathname = usePathname();
  const isTimesheet = pathname === "/time";
  const { data: state } = useAppState();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [mobileQuery, setMobileQuery] = useState("");
  const [pageHeaders, setPageHeaders] = useState(0);
  const [shell] = useState<ShellContextValue>(() => ({
    openNavigation: () => setNavigationOpen(true),
    registerHeader: () => {
      setPageHeaders((count) => count + 1);
      return () => setPageHeaders((count) => count - 1);
    },
  }));

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeMobileNavigation = (event: MediaQueryListEvent) => {
      if (event.matches) setNavigationOpen(false);
    };
    desktop.addEventListener("change", closeMobileNavigation);
    return () => desktop.removeEventListener("change", closeMobileNavigation);
  }, []);

  if (!isWorkspaceRole(state.role)) return <ExternalRoleGate role={state.role} />;

  return (
    <ShellContext.Provider value={shell}>
      <div className={cn("flex min-h-screen bg-ds-bg-layout text-ds-text", isTimesheet && "lg:h-dvh lg:min-h-0")}>
        <Suspense fallback={<DesktopSidebar role={state.role} activeHref={activeNavHref ?? pathname} search={new URLSearchParams()} />}>
          <DesktopSidebarWithSearch role={state.role} activeHref={activeNavHref ?? pathname} />
        </Suspense>

        <Dialog open={navigationOpen} onOpenChange={setNavigationOpen}>
          <DialogContent className="inset-y-0 left-0 flex h-dvh max-h-none w-[min(19rem,calc(100vw-2rem))] translate-x-0 translate-y-0 flex-col gap-ds-md rounded-none border-0 border-r border-ds-border p-ds-base">
            <DialogTitle className="sr-only">{DEMO_COMPANY.name} workspace</DialogTitle>
            <DialogDescription className="sr-only">Navigate to another section of People Desk.</DialogDescription>
            <div className="grid gap-ds-base pr-ds-xxl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/peopledesk-logo.svg" alt="People Desk" height={32} className="h-ds-control w-auto self-start" />
              <MenuSearch value={mobileQuery} onChange={setMobileQuery} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <Suspense fallback={null}>
                <MobileNavigationWithSearch
                  role={state.role}
                  activeHref={activeNavHref ?? pathname}
                  query={mobileQuery}
                  onNavigate={() => {
                    setMobileQuery("");
                    setNavigationOpen(false);
                  }}
                />
              </Suspense>
            </div>
            <div className="border-t border-ds-border-secondary pt-ds-sm">
              <WorkspaceFooter />
            </div>
          </DialogContent>
        </Dialog>

        <main
          className={cn(
            "flex w-full min-w-0 flex-1 flex-col gap-ds-lg px-ds-base pb-ds-lg sm:px-ds-lg xl:px-ds-xl",
            isTimesheet && "lg:min-h-0 lg:overflow-y-auto",
          )}
        >
          {pageHeaders === 0 ? (
            <header className={PAGE_HEADER_CLASS}>
              <Suspense fallback={<HeaderTitle pageTitle={pageTitle} activeHref={activeNavHref ?? pathname} search={new URLSearchParams()} />}>
                <HeaderTitleWithSearch pageTitle={pageTitle} activeHref={activeNavHref ?? pathname} />
              </Suspense>
              <HeaderUtilities standalone />
            </header>
          ) : null}
          <div className={cn("min-w-0", isTimesheet && "lg:flex lg:min-h-0 lg:flex-1 lg:flex-col")}>{children}</div>
        </main>
      </div>
    </ShellContext.Provider>
  );
}
