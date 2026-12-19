"use client";

import * as Popover from "@radix-ui/react-popover";
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  ChevronDown,
  Clock,
  FolderClock,
  FolderKanban,
  ClipboardCheck,
  LayoutDashboard,
  Mail,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  UserRound,
  UserRoundSearch,
  Users,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { AssistantPanel, AssistantSheet } from "@/components/assistant-panel";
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
import { setAssistantOpen, useAssistantLayout } from "@/lib/assistant";
import { useAppState, useIsHydrated, useResetAppState } from "@/lib/queries";
import type { Role } from "@/lib/types";
import { canAccess, isWorkspaceRole, roleLabel, type AppArea } from "@/lib/permissions";
import { ExternalRoleGate, RoleSelect } from "@/components/demo-role";
import { cn } from "@/lib/utils";
import { DEMO_USER } from "@/lib/demo-identity";

type NavLeaf = { href: string; label: string; area: AppArea; icon?: typeof LayoutDashboard; hide?: (role: Role) => boolean };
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
    icon: FolderClock,
    items: [
      { href: "/projects", label: "Projects", icon: FolderKanban, area: "projects" },
      { href: "/time", label: "Time tracking", icon: Clock, area: "time" },
    ],
  },
  {
    key: "reports",
    label: "Reports & invoices",
    icon: BarChart3,
    items: [
      { href: "/reports?scope=personal", label: "Personal report", icon: UserRound, area: "reports" },
      { href: "/reports?scope=team", label: "Team report", icon: Users, area: "reports", hide: (role) => role === "employee" },
      { href: "/invoices", label: "Invoices", icon: Receipt, area: "invoices" },
    ],
  },
  {
    key: "leave",
    label: "Calendar & leave",
    icon: CalendarDays,
    items: [{ href: "/leave", label: "Leave requests", icon: CalendarDays, area: "leave" }],
  },
  {
    key: "hiring",
    label: "Hiring & candidates",
    icon: UserRoundSearch,
    items: [
      { href: "/hiring", label: "Job postings", icon: Briefcase, area: "hiring" },
      { href: "/hiring?tab=workflows", label: "Hiring workflows", icon: Workflow, area: "hiringSetup" },
      { href: "/hiring?tab=templates", label: "Email templates", icon: Mail, area: "hiringSetup" },
      { href: "/hiring?tab=assessments", label: "Assessments", icon: ClipboardCheck, area: "hiringSetup" },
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
  const modules = navEntries(role);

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
          const active = isHrefActive(href!, activeHref, search);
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
              <ul id={listId} className="ml-ds-md grid gap-ds-xxs border-l border-ds-border pl-ds-xs">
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
                        {item.icon ? <item.icon className="size-ds-base shrink-0" strokeWidth={1.75} aria-hidden="true" /> : null}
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
  if (activeHref === "/settings") return "Settings";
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

/** The page's title row: a white bar across the top of the main column, title on the left, actions and HeaderUtilities on the right. */
export const PAGE_HEADER_CLASS =
  "sticky top-0 z-30 -mx-ds-base flex flex-wrap items-center justify-between gap-ds-base border-b border-ds-border-secondary bg-ds-bg-container px-ds-base py-ds-sm sm:-mx-ds-lg sm:px-ds-lg lg:pl-[var(--shell-inset,var(--spacing-ds-lg))] xl:-mx-ds-xl xl:px-ds-xl xl:pl-[var(--shell-inset,var(--spacing-ds-xl))]";

type ShellContextValue = { openNavigation: () => void; registerHeader: () => () => void };
const ShellContext = createContext<ShellContextValue | null>(null);

function AccountMenu() {
  // The stored role is only known in the browser, so the label waits for hydration.
  const hydrated = useIsHydrated();
  const { data: state } = useAppState();
  const resetMutation = useResetAppState();
  const { notify } = useToast();
  const [open, setOpen] = useState(false);

  const handleReset = async () => {
    await resetMutation.mutateAsync();
    setOpen(false);
    notify("Demo data reset to initial state.");
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Account menu, ${DEMO_USER.name}`}
          className="flex w-full shrink-0 items-center gap-ds-sm rounded-ds-lg p-ds-xs text-left outline-none transition-colors hover:bg-ds-bg-text-hover focus-visible:ring-2 focus-visible:ring-ds-primary"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={DEMO_USER.avatar} alt="" width={32} height={32} className="size-ds-control shrink-0 rounded-ds-full" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-ds-base font-ds-strong text-ds-text">{DEMO_USER.name}</span>
            <span className="block truncate text-ds-sm text-ds-text-secondary">{hydrated ? roleLabel(state.role) : "\u00a0"}</span>
          </span>
          <ChevronDown aria-hidden className="size-ds-base text-ds-text-secondary" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="Account menu"
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 grid w-ds-list-content gap-ds-sm rounded-ds-xl bg-ds-bg-container p-ds-sm shadow-ds-secondary"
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
  );
}

/** The AI assistant button, and the navigation button on small screens. Search, notifications and the account live in the sidebar only, also while it is collapsed. */
export function HeaderUtilities({ standalone = false }: { standalone?: boolean }) {
  const shell = useContext(ShellContext);

  useLayoutEffect(() => {
    if (standalone || !shell) return;
    return shell.registerHeader();
  }, [shell, standalone]);

  const { docked } = useAssistantLayout();

  return (
    <div className={cn("ml-auto flex shrink-0 items-center gap-ds-xs", docked && "hidden")}>
      <Button type="button" size="icon" variant="ghost" aria-label="Open AI assistant" title="AI assistant" data-assistant-trigger onClick={() => setAssistantOpen(true)}>
        <Sparkles className="size-ds-base" aria-hidden="true" />
      </Button>
      {shell ? (
        <Button type="button" size="icon" variant="ghost" aria-label="Open navigation" className="lg:hidden" onClick={shell.openNavigation}>
          <Menu className="size-ds-base" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

function SidebarSearch({ onNavigate }: { onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const { data: state } = useAppState();
  const pathname = usePathname();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && trigger.current?.getClientRects().length) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Popover.Root open={open} onOpenChange={(next) => { setOpen(next); if (!next) setQuery(""); }}>
      <Popover.Trigger asChild>
        <Button ref={trigger} type="button" variant="ghost" size="icon" aria-label="Quick search" title="Quick search (⌘K / Ctrl+K)" aria-keyshortcuts="Meta+K Control+K">
          <Search aria-hidden className="size-ds-base" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8} collisionPadding={12} aria-label="Quick search" className="z-50 grid w-ds-list-content gap-ds-xs rounded-ds-xl bg-ds-bg-container p-ds-sm shadow-ds-secondary">
          <MenuSearch value={query} onChange={setQuery} />
          {query.trim() && <div className="max-h-ds-notification overflow-y-auto">
            <MenuSearchResults role={state.role} query={query} activeHref={pathname} search={new URLSearchParams(window.location.search)} onNavigate={() => { setOpen(false); setQuery(""); onNavigate?.(); }} />
          </div>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Every page a role can open, as one flat list, for the menu search. */
function visibleModules(role: Role) {
  return NAV_MODULES.map((module) => ({
    ...module,
    items: module.items?.filter((item) => canAccess(role, item.area) && !item.hide?.(role)),
  })).filter((module) => (module.items ? module.items.length > 0 : module.area ? canAccess(role, module.area) : false));
}

/** Sidebar entries for a role: a module with a single page becomes that page's own tab, the others stay as dropdowns. */
function navEntries(role: Role): NavModule[] {
  return visibleModules(role).map((module) => {
    if (module.items?.length !== 1) return module;
    const [leaf] = module.items;
    return { key: module.key, label: leaf.label, icon: leaf.icon ?? module.icon, href: leaf.href, area: leaf.area };
  });
}

function moduleLeaves(module: NavModule): NavLeaf[] {
  return module.items ?? [{ href: module.href!, label: module.label, area: module.area!, icon: module.icon }];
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
        className="h-ds-control w-full rounded-ds-lg border border-ds-border bg-ds-bg-container pl-ds-xl pr-ds-sm text-ds-base text-ds-text outline-none placeholder:text-ds-text-placeholder focus-visible:ring-2 focus-visible:ring-ds-primary"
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

function ProductLogo({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link href="/" onNavigate={onNavigate} aria-label="peopleDesk home" className="shrink-0 rounded-ds-base focus-visible:outline-2 focus-visible:outline-ds-primary">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/peopledesk-mark.svg" alt="peopleDesk" width={32} height={32} className="size-ds-control" />
    </Link>
  );
}

function SidebarTools({ showSettings, settingsActive, onNavigate }: { showSettings: boolean; settingsActive: boolean; onNavigate?: () => void }) {
  return (
    <div className="ml-auto flex items-center gap-ds-xxs">
      <SidebarSearch onNavigate={onNavigate} />
      <HrNotifications />
      {showSettings ? (
        <Button asChild size="icon" variant="ghost" className={cn("shrink-0", settingsActive && "bg-ds-fill-secondary text-ds-text")}>
          <Link href="/settings" aria-label="Settings" title="Settings" aria-current={settingsActive ? "page" : undefined} onNavigate={onNavigate}>
            <Settings className="size-ds-base" strokeWidth={2} aria-hidden="true" />
          </Link>
        </Button>
      ) : null}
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

/** Collapsed by the person, or tucked away while the AI assistant needs its room. */
function useSidebarHidden() {
  const collapsed = useSyncExternalStore(subscribeSidebar, readSidebarCollapsed, () => false);
  const { tight } = useAssistantLayout();
  return collapsed || tight;
}

/* Dropdowns people closed in the desktop sidebar (comma-separated module keys), kept across pages and visits. */
const SIDEBAR_CLOSED_MODULES_KEY = "peopledesk-sidebar-closed-modules";
const readClosedModules = () => window.localStorage.getItem(SIDEBAR_CLOSED_MODULES_KEY) ?? "";
function toggleSidebarModule(key: string) {
  const closed = new Set(readClosedModules().split(",").filter(Boolean));
  if (!closed.delete(key)) closed.add(key);
  window.localStorage.setItem(SIDEBAR_CLOSED_MODULES_KEY, [...closed].join(","));
  sidebarListeners.forEach((listener) => listener());
}

/** One clickable page in the desktop sidebar: icon and name. */
function SidebarTab({ leaf, active }: { leaf: NavLeaf; active: boolean }) {
  const Icon = leaf.icon;
  return (
    <li className={cn("flex items-center gap-ds-xxs rounded-ds-xl pr-ds-xs transition-colors", active ? "bg-ds-fill-tertiary" : "hover:bg-ds-bg-text-hover")}>
      <Link
        href={leaf.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-ds-control-lg min-w-0 flex-1 items-center gap-ds-xs rounded-ds-xl px-ds-sm text-ds-base outline-none focus-visible:ring-2 focus-visible:ring-ds-primary",
          active ? "font-ds-strong text-ds-text" : "font-medium text-ds-text",
        )}
      >
        {Icon ? <Icon className="size-ds-base shrink-0" strokeWidth={2} aria-hidden="true" /> : null}
        <span className="truncate">{leaf.label}</span>
      </Link>
    </li>
  );
}

/** A module with several pages: a button that opens and closes the list of its pages, indented along a guide line. */
function SidebarDropdown({ module, open, activeHref, search }: { module: NavModule; open: boolean; activeHref: string; search: URLSearchParams }) {
  const Icon = module.icon;
  const items = module.items ?? [];
  const listId = `sidebar-module-${module.key}`;
  // Closed, the module carries the highlight of the current page it hides.
  const highlighted = !open && items.some((leaf) => isHrefActive(leaf.href, activeHref, search));
  return (
    <li className="grid gap-ds-xxs">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => toggleSidebarModule(module.key)}
        className={cn(
          "flex min-h-ds-control-lg w-full items-center gap-ds-xs rounded-ds-xl px-ds-sm text-left text-ds-base text-ds-text outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ds-primary",
          highlighted ? "bg-ds-fill-tertiary font-ds-strong" : "font-medium hover:bg-ds-bg-text-hover",
        )}
      >
        <Icon className="size-ds-base shrink-0" strokeWidth={2} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{module.label}</span>
        <ChevronDown className={cn("size-ds-base shrink-0 text-ds-text-secondary transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open ? (
        <ul id={listId} aria-label={module.label} className="ml-ds-md grid gap-ds-xxs border-l border-ds-border pl-ds-xs">
          {items.map((leaf) => (
            <SidebarTab key={leaf.href} leaf={leaf} active={isHrefActive(leaf.href, activeHref, search)} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Reserve room for the logo and expand button in the page header when collapsed. */
const COLLAPSED_BAR_CLASS = "hidden items-center gap-ds-xs py-ds-sm pl-ds-base pr-ds-xs lg:flex";

function expandSidebar() {
  setSidebarCollapsed(false);
  // Without room for both, the sidebar takes the assistant's place.
  if (window.matchMedia("(max-width: 1599.98px)").matches) setAssistantOpen(false);
}

function CollapsedSidebarContent() {
  return (
    <>
      <ProductLogo />
      <Button type="button" size="icon" variant="ghost" aria-label="Expand sidebar" title="Expand sidebar" onClick={expandSidebar}>
        <PanelLeftOpen className="size-ds-base" aria-hidden="true" />
      </Button>
    </>
  );
}

function CollapsedSidebarOverlay({ onWidth }: { onWidth: (width: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => onWidth(element.offsetWidth));
    observer.observe(element);
    return () => {
      observer.disconnect();
      onWidth(0);
    };
  }, [onWidth]);
  return (
    <div ref={ref} className={cn(COLLAPSED_BAR_CLASS, "absolute left-0 top-0 z-40")}>
      <CollapsedSidebarContent />
    </div>
  );
}

function DesktopSidebar({ role, activeHref, search }: { role: Role; activeHref: string; search: URLSearchParams }) {
  const collapsed = useSidebarHidden();
  const closedModules = useSyncExternalStore(subscribeSidebar, readClosedModules, () => "").split(",");
  const modules = navEntries(role);

  // Collapsed, the sidebar leaves the layout so the page uses the full width; AppShell shows the logo and toggle instead.
  if (collapsed) return null;

  return (
    <aside aria-label="Sidebar" className="sticky top-0 hidden h-dvh w-ds-sidebar shrink-0 flex-col border-r border-ds-border-secondary bg-ds-fill-quaternary lg:flex">
      <div className="flex shrink-0 items-center justify-between gap-ds-xs py-ds-sm pl-ds-base pr-ds-xs">
        <ProductLogo />
        <SidebarTools showSettings={canAccess(role, "settings")} settingsActive={isHrefActive("/settings", activeHref, search)} />
        <Button type="button" size="icon" variant="ghost" aria-label="Collapse sidebar" title="Collapse sidebar" onClick={() => setSidebarCollapsed(true)}>
          <PanelLeftClose className="size-ds-base" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-ds-lg overflow-y-auto px-ds-sm pb-ds-sm pt-ds-xs">
        <nav aria-label="Main navigation">
          <ul className="grid gap-ds-xxs">
            {modules.map((module) =>
              module.items ? (
                <SidebarDropdown key={module.key} module={module} open={!closedModules.includes(module.key)} activeHref={activeHref} search={search} />
              ) : (
                moduleLeaves(module).map((leaf) => (
                  <SidebarTab key={leaf.href} leaf={leaf} active={isHrefActive(leaf.href, activeHref, search)} />
                ))
              ),
            )}
          </ul>
        </nav>
      </div>

      <div className="shrink-0 border-t border-ds-border-secondary p-ds-xs">
        <AccountMenu />
      </div>
    </aside>
  );
}

function DesktopSidebarWithSearch(props: { role: Role; activeHref: string }) {
  const searchParams = useSearchParams();
  return <DesktopSidebar {...props} search={new URLSearchParams(searchParams.toString())} />;
}

function MobileNavigationWithSearch(props: { role: Role; activeHref: string; onNavigate: () => void }) {
  const searchParams = useSearchParams();
  return <WorkspaceNavigationLinks {...props} search={new URLSearchParams(searchParams.toString())} />;
}

export function AppShell({ children, activeNavHref, pageTitle, fitWindow = false }: { children: ReactNode; activeNavHref?: string; pageTitle?: string; fitWindow?: boolean }) {
  const pathname = usePathname();
  const isTimesheet = pathname === "/time";
  const { data: state } = useAppState();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const sidebarCollapsed = useSidebarHidden();
  const assistant = useAssistantLayout();
  const [overlayWidth, setOverlayWidth] = useState(0);
  const closeNavigation = () => setNavigationOpen(false);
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
      <div className="min-h-screen bg-ds-bg-container lg:h-dvh lg:min-h-0">
      <div className="relative flex min-h-screen text-ds-text lg:h-full lg:min-h-0">
        {sidebarCollapsed ? <CollapsedSidebarOverlay onWidth={setOverlayWidth} /> : null}
        <Suspense fallback={<DesktopSidebar role={state.role} activeHref={activeNavHref ?? pathname} search={new URLSearchParams()} />}>
          <DesktopSidebarWithSearch role={state.role} activeHref={activeNavHref ?? pathname} />
        </Suspense>

        <Dialog open={navigationOpen} onOpenChange={setNavigationOpen}>
          <DialogContent className="inset-y-0 left-0 flex h-dvh max-h-none w-[min(19rem,calc(100vw-2rem))] translate-x-0 translate-y-0 flex-col gap-ds-md rounded-none border-0 p-ds-base">
            <DialogTitle className="sr-only">peopleDesk navigation</DialogTitle>
            <DialogDescription className="sr-only">Navigate to another section of People Desk.</DialogDescription>
            <div className="flex items-center gap-ds-xs pr-ds-xxl">
              <ProductLogo onNavigate={closeNavigation} />
              <SidebarTools showSettings={canAccess(state.role, "settings")} settingsActive={pathname === "/settings"} onNavigate={closeNavigation} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <Suspense fallback={null}>
                <MobileNavigationWithSearch role={state.role} activeHref={activeNavHref ?? pathname} onNavigate={closeNavigation} />
              </Suspense>
            </div>
            <AccountMenu />
          </DialogContent>
        </Dialog>

        <main
          // Room in the white title row for the collapsed sidebar's logo and toggle, plus a gap before the title.
          style={sidebarCollapsed && overlayWidth ? ({ "--shell-inset": `calc(${overlayWidth}px + var(--spacing-ds-xs))` } as CSSProperties) : undefined}
          className={cn(
            "flex w-full min-w-0 flex-1 flex-col gap-ds-lg px-ds-base pb-ds-lg",
            !fitWindow && "sm:px-ds-lg xl:px-ds-xl",
            "bg-ds-bg-container",
            "lg:min-h-0 lg:overflow-y-auto",
            fitWindow && "fit:gap-0 fit:overflow-hidden fit:pb-0",
          )}
        >
          {pageHeaders === 0 && pathname !== "/" ? (
            <header className={PAGE_HEADER_CLASS}>
              <Suspense fallback={<HeaderTitle pageTitle={pageTitle} activeHref={activeNavHref ?? pathname} search={new URLSearchParams()} />}>
                <HeaderTitleWithSearch pageTitle={pageTitle} activeHref={activeNavHref ?? pathname} />
              </Suspense>
              <HeaderUtilities standalone />
            </header>
          ) : null}
          <div className={cn("min-w-0", isTimesheet && "lg:flex lg:min-h-0 lg:flex-1 lg:flex-col", fitWindow && "fit:min-h-0 fit:flex-1")}>{children}</div>
        </main>
        {assistant.docked ? <AssistantPanel /> : null}
        <AssistantSheet open={assistant.sheet} />
      </div>
      </div>
    </ShellContext.Provider>
  );
}
