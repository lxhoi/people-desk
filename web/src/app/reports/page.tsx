"use client";

import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FolderOpen,
  Link2,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { AppShell, HeaderUtilities, PAGE_HEADER_CLASS } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  RowActionsMenu,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { PageLoadingSkeleton } from "@/components/ui/page-skeleton";
import {
  Table,
  TableActionsHead,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAppMutation, useAppState } from "@/lib/queries";
import { PEOPLE, personAvatar } from "@/lib/seed";
import { Avatar } from "@/components/ui/avatar";
import type { Invoice } from "@/lib/types";
import { canSeeMoney, isProjectInScope } from "@/lib/permissions";
import { formatDateDMY, formatDecimalHours } from "@/lib/utils";

type ReportPeriod = "week" | "semimonth" | "month" | "quarter" | "year" | "all" | "custom";
type TopReportSection =
  | "Time"
  | "Profitability"
  | "Activity log"
  | "Contractor"
  | "Invoicing"
  | "Saved reports";
type ReportTab = "Clients" | "Projects" | "Tasks" | "Teammates";
type ProjectDetailTab = "Tasks" | "Teammates";
type ReportKind = "custom" | "time" | "expense";

const SEGMENT_COLORS = [
  "var(--color-ds-primary)",
  "var(--color-ds-success)",
  "var(--color-ds-warning)",
  "var(--color-ds-info)",
  "var(--color-ds-error)",
  "var(--color-ds-primary-hover)",
];

interface SavedReportRecord {
  id: string;
  name: string;
  period: ReportPeriod;
  from: string;
  to: string;
  tab: ReportTab;
  kind: ReportKind;
  savedAt: string;
}

const TOP_SECTIONS: TopReportSection[] = [
  "Time",
  "Profitability",
  "Activity log",
  "Contractor",
  "Invoicing",
  "Saved reports",
];

const BREAKDOWN_TABS: ReportTab[] = ["Clients", "Projects", "Tasks", "Teammates"];

const PERIOD_LABELS: Record<ReportPeriod, string> = {
  week: "Week",
  semimonth: "Semimonth",
  month: "Month",
  quarter: "Quarter",
  year: "Year",
  all: "All time",
  custom: "Custom",
};

const DEFAULT_HOURLY_RATE = 65;
const CURRENT_USER = "linh";

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function atNoon(value: string) {
  return new Date(`${value}T12:00:00`);
}

function getPeriodRange(period: ReportPeriod, anchor: Date): [string, string] {
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  if (period === "week") {
    const start = new Date(year, month, anchor.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return [dateKey(start), dateKey(end)];
  }
  if (period === "semimonth") {
    const first = anchor.getDate() <= 15;
    return [
      dateKey(new Date(year, month, first ? 1 : 16)),
      dateKey(new Date(year, first ? month : month + 1, first ? 15 : 0)),
    ];
  }
  if (period === "month") {
    return [dateKey(new Date(year, month, 1)), dateKey(new Date(year, month + 1, 0))];
  }
  if (period === "quarter") {
    const firstMonth = Math.floor(month / 3) * 3;
    return [
      dateKey(new Date(year, firstMonth, 1)),
      dateKey(new Date(year, firstMonth + 3, 0)),
    ];
  }
  if (period === "year") {
    return [dateKey(new Date(year, 0, 1)), dateKey(new Date(year, 11, 31))];
  }
  return ["", ""];
}

function movePeriodAnchor(period: ReportPeriod, anchor: Date, direction: -1 | 1) {
  const next = new Date(anchor);
  if (period === "week") next.setDate(next.getDate() + direction * 7);
  else if (period === "semimonth") next.setDate(next.getDate() + direction * 15);
  else if (period === "month") next.setMonth(next.getMonth() + direction);
  else if (period === "quarter") next.setMonth(next.getMonth() + direction * 3);
  else if (period === "year") next.setFullYear(next.getFullYear() + direction);
  return next;
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(atNoon(value));
}

function shortDayMonth(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
  }).format(atNoon(value));
}

function formatHoursPlain(seconds: number) {
  return (Math.max(0, seconds) / 3600).toFixed(2);
}

function HoursBar({ percent, accent = false }: { percent: number; accent?: boolean }) {
  return (
    <span aria-hidden="true" className="block h-1.5 w-24 shrink-0">
      {percent > 0 && (
        <span
          className={`block h-full rounded-ds-full ${accent ? "bg-accent" : "bg-muted/45"}`}
          style={{ width: `${percent}%` }}
        />
      )}
    </span>
  );
}

function formatUSD(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function readSavedReports(): SavedReportRecord[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(
      window.localStorage.getItem("peopledesk-saved-reports") || "[]"
    ) as SavedReportRecord[];
  } catch {
    return [];
  }
}

function ReportsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();
  const canManageProjects = state.role === "admin" || state.role === "manager";
  const showMoney = canSeeMoney(state.role);
  const visibleSections = TOP_SECTIONS.filter(
    (section) => showMoney || (section !== "Profitability" && section !== "Contractor" && section !== "Invoicing")
  );
  const [isMounted, setIsMounted] = useState(false);
  const initialFrom = searchParams.get("from");
  const initialTo = searchParams.get("to");
  const initialPeriod: ReportPeriod = initialFrom && initialTo ? "custom" : "week";
  // Keep the server render deterministic. The browser's current date is applied
  // after hydration so its week range cannot disagree with the server's range.
  const initialAnchor = initialFrom ? atNoon(initialFrom) : atNoon("2026-12-04");

  const [topSection, setTopSection] = useState<TopReportSection>("Time");
  const [period, setPeriod] = useState<ReportPeriod>(initialPeriod);
  const [anchor, setAnchor] = useState(initialAnchor);
  const [range, setRange] = useState<[string, string]>(() =>
    initialFrom && initialTo
      ? [initialFrom, initialTo]
      : getPeriodRange("week", initialAnchor)
  );
  const [reportTab, setReportTab] = useState<ReportTab>("Projects");
  const [projectDetailTab, setProjectDetailTab] = useState<ProjectDetailTab>("Tasks");
  const [expandedDetailIds, setExpandedDetailIds] = useState<Set<string>>(new Set());
  const [projectSortAsc, setProjectSortAsc] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [reportKind, setReportKind] = useState<ReportKind>("custom");
  const [activeProjectsOnly, setActiveProjectsOnly] = useState(false);
  const [sortAsc, setSortAsc] = useState(true);
  const [detailItem, setDetailItem] = useState<{ id: string; name: string } | null>(null);
  const [selectedReportTaskIds, setSelectedReportTaskIds] = useState<Set<string>>(new Set());
  const [editItem, setEditItem] = useState<{ kind: "project" | "task"; id: string; name: string } | null>(null);
  const [deleteProject, setDeleteProject] = useState<{ id: string; name: string } | null>(null);
  const [deleteTaskIds, setDeleteTaskIds] = useState<string[] | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [reportName, setReportName] = useState("Weekly report");
  const [savedReports, setSavedReports] = useState<SavedReportRecord[]>([]);
  const projectFilter = searchParams.get("project") || "all";
  const effectiveScope =
    state.role === "employee" || searchParams.get("scope") === "personal"
      ? "personal"
      : "team";
  const [fromDate, toDate] = range;

  const saveReportRowEdit = async () => {
    if (!editItem || !editItem.name.trim()) return;
    if (editItem.kind === "project" && !canManageProjects) {
      notify("Only Admin / HR and Managers can edit projects.");
      setEditItem(null);
      return;
    }
    if (editItem.kind === "task") {
      const task = state.tasks.find((item) => item.id === editItem.id);
      if (state.role === "employee" && task?.owner !== CURRENT_USER) {
        notify("You can only edit tasks you created.");
        setEditItem(null);
        return;
      }
    }
    await mutation.mutateAsync((draft) => {
      const collection = editItem.kind === "project" ? draft.projects : draft.tasks;
      const target = collection.find((item) => item.id === editItem.id);
      if (target) target.name = editItem.name.trim();
    });
    notify(`${editItem.kind === "project" ? "Project" : "Task"} updated.`);
    setEditItem(null);
  };

  const confirmReportTaskDelete = async () => {
    if (!deleteTaskIds?.length) return;
    const ownedIds = new Set(
      state.tasks.filter((task) => deleteTaskIds.includes(task.id) && task.owner === CURRENT_USER).map((task) => task.id)
    );
    await mutation.mutateAsync((draft) => {
      for (const task of draft.tasks) if (ownedIds.has(task.id)) task.deleted = true;
    });
    setSelectedReportTaskIds((previous) => {
      const next = new Set(previous);
      for (const id of ownedIds) next.delete(id);
      return next;
    });
    notify(`${ownedIds.size} task(s) deleted.`);
    setDeleteTaskIds(null);
  };

  const confirmReportProjectDelete = async () => {
    if (!deleteProject) return;
    if (!canManageProjects) {
      notify("Only Admin / HR and Managers can delete projects.");
      setDeleteProject(null);
      return;
    }
    await mutation.mutateAsync((draft) => {
      const project = draft.projects.find((item) => item.id === deleteProject.id);
      if (project) project.deleted = true;
      for (const task of draft.tasks) if (task.project === deleteProject.id) task.deleted = true;
    });
    notify(`Project “${deleteProject.name}” and its tasks deleted.`);
    setDeleteProject(null);
    if (projectFilter === deleteProject.id) selectProjectReport(null);
  };

  useEffect(() => {
    if ((initialFrom && initialTo) || period !== "week") return;
    const currentAnchor = new Date();
    setAnchor(currentAnchor);
    setRange(getPeriodRange(period, currentAnchor));
  }, [initialFrom, initialTo, period]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const accessibleProjects = useMemo(
    () =>
      state.projects.filter(
        (p) => !p.deleted && isProjectInScope(state.role, p)
      ),
    [state.projects, state.role]
  );

  const accessibleProjectIds = useMemo(
    () => new Set(accessibleProjects.map((p) => p.id)),
    [accessibleProjects]
  );
  const projectMap = useMemo(
    () => new Map(state.projects.map((p) => [p.id, p])),
    [state.projects]
  );
  const selectedProject =
    projectFilter !== "all" ? projectMap.get(projectFilter) ?? null : null;

  const selectProjectReport = (projectId: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (projectId) {
      params.set("project", projectId);
    } else {
      params.delete("project");
    }
    const query = params.toString();
    setTopSection("Time");
    setReportKind("custom");
    setExpandedDetailIds(new Set());
    router.push(query ? `${pathname}?${query}` : pathname);
  };
  const taskMap = useMemo(
    () => new Map(state.tasks.map((t) => [t.id, t])),
    [state.tasks]
  );
  const projectInvoiceMap = useMemo(() => {
    const map = new Map<string, Invoice>();
    for (const inv of state.invoices) {
      if (!map.has(inv.project)) map.set(inv.project, inv);
    }
    return map;
  }, [state.invoices]);

  const filteredEntries = useMemo(
    () =>
      state.entries.filter((entry) => {
        if (effectiveScope === "personal" && entry.person !== "linh") return false;
        if (!accessibleProjectIds.has(entry.project)) return false;
        if (projectFilter !== "all" && entry.project !== projectFilter) return false;
        if (fromDate && entry.day < fromDate) return false;
        if (toDate && entry.day > toDate) return false;
        if (activeProjectsOnly) {
          const project = projectMap.get(entry.project);
          if (!project || project.deleted) return false;
        }
        return true;
      }),
    [state.entries, effectiveScope, projectFilter, fromDate, toDate, activeProjectsOnly, projectMap, accessibleProjectIds]
  );

  const summary = useMemo(() => {
    let totalSeconds = 0;
    let billableSeconds = 0;
    let nonBillableSeconds = 0;
    let billableAmount = 0;

    for (const entry of filteredEntries) {
      const project = projectMap.get(entry.project);
      const isBillable = project?.billable !== false;
      const rate = projectInvoiceMap.get(entry.project)?.rate ?? DEFAULT_HOURLY_RATE;
      totalSeconds += entry.seconds;
      if (isBillable) {
        billableSeconds += entry.seconds;
        billableAmount += (entry.seconds / 3600) * rate;
      } else {
        nonBillableSeconds += entry.seconds;
      }
    }

    const invoicedInRange = state.invoices
      .filter((inv) => {
        if (projectFilter !== "all" && inv.project !== projectFilter) return false;
        if (fromDate && inv.date < fromDate) return false;
        if (toDate && inv.date > toDate) return false;
        if (activeProjectsOnly) {
          const project = projectMap.get(inv.project);
          if (!project || project.deleted) return false;
        }
        return true;
      })
      .reduce((sum, inv) => sum + inv.amount, 0);

    const uninvoicedAmount = Math.max(0, billableAmount - invoicedInRange);
    const billablePercent =
      totalSeconds > 0 ? Math.round((billableSeconds / totalSeconds) * 100) : 0;

    return {
      totalSeconds,
      billableSeconds,
      nonBillableSeconds,
      billableAmount,
      uninvoicedAmount,
      billablePercent,
    };
  }, [
    filteredEntries,
    projectMap,
    projectInvoiceMap,
    state.invoices,
    projectFilter,
    fromDate,
    toDate,
    activeProjectsOnly,
  ]);

  const breakdown = useMemo(() => {
    const groups = new Map<
      string,
      {
        name: string;
        secondary: string;
        seconds: number;
        billableSeconds: number;
        billableAmount: number;
      }
    >();

    if (reportTab === "Projects" && !selectedProject) {
      for (const project of accessibleProjects) {
        const invoice = projectInvoiceMap.get(project.id);
        groups.set(project.id, {
          name: project.name,
          secondary: invoice?.recipient ?? "No client assigned",
          seconds: 0,
          billableSeconds: 0,
          billableAmount: 0,
        });
      }
    }

    for (const entry of filteredEntries) {
      const project = projectMap.get(entry.project);
      const task = taskMap.get(entry.task);
      const invoice = projectInvoiceMap.get(entry.project);
      const isBillable = project?.billable !== false;
      const rate = invoice?.rate ?? DEFAULT_HOURLY_RATE;

      let id = entry.project;
      let name = project?.name ?? entry.project;
      let secondary = invoice?.recipient ?? "No client assigned";

      if (reportTab === "Clients") {
        id = invoice?.recipient ?? "unassigned-client";
        name = invoice?.recipient ?? "No client assigned";
        secondary = project?.name ?? entry.project;
      } else if (reportTab === "Tasks") {
        id = entry.task;
        name = task?.name ?? entry.task;
        secondary = project?.name ?? entry.project;
      } else if (reportTab === "Teammates") {
        id = entry.person;
        name = PEOPLE[entry.person] ?? entry.person;
        secondary = project?.name ?? entry.project;
      }

      const current = groups.get(id) ?? {
        name,
        secondary,
        seconds: 0,
        billableSeconds: 0,
        billableAmount: 0,
      };
      current.seconds += entry.seconds;
      if (isBillable) {
        current.billableSeconds += entry.seconds;
        current.billableAmount += (entry.seconds / 3600) * rate;
      }
      if (
        (reportTab === "Clients" || reportTab === "Teammates") &&
        project?.name &&
        !current.secondary.includes(project.name)
      ) {
        current.secondary = `${current.secondary}, ${project.name}`;
      }
      groups.set(id, current);
    }

    return [...groups.entries()]
      .filter(([, item]) => !(reportTab === "Projects" && activeProjectsOnly && item.seconds === 0))
      .map(([id, item]) => ({
        id,
        ...item,
        billablePct:
          item.seconds > 0 ? Math.round((item.billableSeconds / item.seconds) * 100) : 0,
      }))
      .sort((a, b) => (sortAsc ? a.name.localeCompare(b.name) : b.seconds - a.seconds));
  }, [
    filteredEntries,
    reportTab,
    selectedProject,
    accessibleProjects,
    activeProjectsOnly,
    projectMap,
    taskMap,
    projectInvoiceMap,
    sortAsc,
  ]);

  const maxSeconds = Math.max(1, ...breakdown.map((item) => item.seconds));

  const selectedProjectRate = selectedProject
    ? projectInvoiceMap.get(selectedProject.id)?.rate ?? DEFAULT_HOURLY_RATE
    : DEFAULT_HOURLY_RATE;
  const selectedProjectClient = selectedProject
    ? projectInvoiceMap.get(selectedProject.id)?.recipient ?? "No client assigned"
    : "No client assigned";

  const projectDetailRows = useMemo(() => {
    if (!selectedProject) return [];
    const isBillable = selectedProject.billable !== false;

    type DetailSubTask = {
      id: string;
      name: string;
      seconds: number;
      billableSeconds: number;
      billableAmount: number;
      billablePct: number;
    };

    type DetailGroup = {
      id: string;
      name: string;
      seconds: number;
      billableSeconds: number;
      billableAmount: number;
      entries: typeof filteredEntries;
      subTasks: DetailSubTask[];
    };

    const groups = new Map<string, DetailGroup>();

    if (projectDetailTab === "Tasks") {
      const projectTasks = state.tasks.filter(
        (task) => !task.deleted && task.project === selectedProject.id
      );
      const activeTaskIds = new Set(projectTasks.map((task) => task.id));
      const rootTasks = projectTasks.filter(
        (task) => !task.parent || !activeTaskIds.has(task.parent)
      );
      const subTasksByParent = new Map<string, typeof projectTasks>();
      const parentBySubTaskId = new Map<string, string>();

      for (const task of projectTasks) {
        if (task.parent && activeTaskIds.has(task.parent)) {
          const children = subTasksByParent.get(task.parent) ?? [];
          children.push(task);
          subTasksByParent.set(task.parent, children);
          parentBySubTaskId.set(task.id, task.parent);
        }
      }

      const taskMetrics = new Map<
        string,
        {
          seconds: number;
          billableSeconds: number;
          billableAmount: number;
          entries: typeof filteredEntries;
        }
      >();

      for (const entry of filteredEntries) {
        if (entry.project !== selectedProject.id) continue;
        const current = taskMetrics.get(entry.task) ?? {
          seconds: 0,
          billableSeconds: 0,
          billableAmount: 0,
          entries: [],
        };
        current.seconds += entry.seconds;
        if (isBillable) {
          current.billableSeconds += entry.seconds;
          current.billableAmount += (entry.seconds / 3600) * selectedProjectRate;
        }
        current.entries.push(entry);
        taskMetrics.set(entry.task, current);
      }

      for (const root of rootTasks) {
        const direct = taskMetrics.get(root.id) ?? {
          seconds: 0,
          billableSeconds: 0,
          billableAmount: 0,
          entries: [],
        };
        const childTasks = subTasksByParent.get(root.id) ?? [];
        const subTasks: DetailSubTask[] = childTasks.map((child) => {
          const m = taskMetrics.get(child.id) ?? {
            seconds: 0,
            billableSeconds: 0,
            billableAmount: 0,
            entries: [],
          };
          return {
            id: child.id,
            name: child.name,
            seconds: m.seconds,
            billableSeconds: m.billableSeconds,
            billableAmount: m.billableAmount,
            billablePct:
              m.seconds > 0 ? Math.round((m.billableSeconds / m.seconds) * 100) : 0,
          };
        });

        const totalSeconds =
          direct.seconds + subTasks.reduce((sum, st) => sum + st.seconds, 0);
        const totalBillableSeconds =
          direct.billableSeconds +
          subTasks.reduce((sum, st) => sum + st.billableSeconds, 0);
        const totalBillableAmount =
          direct.billableAmount +
          subTasks.reduce((sum, st) => sum + st.billableAmount, 0);
        const combinedEntries = [
          ...direct.entries,
          ...childTasks.flatMap((child) => taskMetrics.get(child.id)?.entries ?? []),
        ];

        groups.set(root.id, {
          id: root.id,
          name: root.name,
          seconds: totalSeconds,
          billableSeconds: totalBillableSeconds,
          billableAmount: totalBillableAmount,
          entries: combinedEntries,
          subTasks,
        });
      }

      // Preserve entries referencing a deleted or missing task so totals reconcile
      for (const [taskId, metrics] of taskMetrics.entries()) {
        const resolvedRootId = parentBySubTaskId.get(taskId) ?? taskId;
        if (!groups.has(resolvedRootId)) {
          groups.set(taskId, {
            id: taskId,
            name: taskMap.get(taskId)?.name ?? taskId,
            seconds: metrics.seconds,
            billableSeconds: metrics.billableSeconds,
            billableAmount: metrics.billableAmount,
            entries: metrics.entries,
            subTasks: [],
          });
        }
      }
    } else {
      for (const memberId of selectedProject.members) {
        groups.set(memberId, {
          id: memberId,
          name: PEOPLE[memberId] ?? memberId,
          seconds: 0,
          billableSeconds: 0,
          billableAmount: 0,
          entries: [],
          subTasks: [],
        });
      }

      for (const entry of filteredEntries) {
        if (entry.project !== selectedProject.id) continue;
        const id = entry.person;
        const name = PEOPLE[entry.person] ?? entry.person;
        const current = groups.get(id) ?? {
          id,
          name,
          seconds: 0,
          billableSeconds: 0,
          billableAmount: 0,
          entries: [],
          subTasks: [],
        };
        current.seconds += entry.seconds;
        if (isBillable) {
          current.billableSeconds += entry.seconds;
          current.billableAmount += (entry.seconds / 3600) * selectedProjectRate;
        }
        current.entries.push(entry);
        groups.set(id, current);
      }
    }

    return [...groups.values()]
      .map((item) => ({
        ...item,
        billablePct:
          item.seconds > 0 ? Math.round((item.billableSeconds / item.seconds) * 100) : 0,
      }))
      .sort((a, b) =>
        projectSortAsc
          ? a.seconds - b.seconds || a.name.localeCompare(b.name)
          : b.seconds - a.seconds || a.name.localeCompare(b.name)
      );
  }, [
    selectedProject,
    projectDetailTab,
    state.tasks,
    filteredEntries,
    taskMap,
    selectedProjectRate,
    projectSortAsc,
  ]);

  const maxProjectDetailSeconds = Math.max(
    1,
    ...projectDetailRows.map((row) => row.seconds)
  );

  const csvData = useMemo(() => {
    const header = ["Date", "Person", "Project", "Task", "Time", "Duration(h)", "Source"];
    const rows = filteredEntries.map((entry) => {
      const project = projectMap.get(entry.project)?.name ?? entry.project;
      const task = taskMap.get(entry.task)?.name ?? entry.task;
      return [
        formatDateDMY(entry.day),
        PEOPLE[entry.person] ?? entry.person,
        project,
        task,
        `${entry.startTime}-${entry.endTime}`,
        (entry.seconds / 3600).toFixed(2),
        entry.source,
      ]
        .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
        .join(",");
    });
    return `data:text/csv;charset=utf-8,${encodeURIComponent(
      [header.join(","), ...rows].join("\n")
    )}`;
  }, [filteredEntries, projectMap, taskMap]);

  const setPeriodRange = (nextPeriod: ReportPeriod, nextAnchor = anchor) => {
    setPeriod(nextPeriod);
    setAnchor(nextAnchor);
    if (nextPeriod !== "all" && nextPeriod !== "custom") {
      setRange(getPeriodRange(nextPeriod, nextAnchor));
    }
    if (nextPeriod === "all") {
      const days = state.entries.map((entry) => entry.day).sort();
      setRange(
        days.length
          ? [days[0], days[days.length - 1]]
          : [dateKey(new Date()), dateKey(new Date())]
      );
    }
  };

  const shiftPeriod = (direction: -1 | 1) => {
    if (period === "all" || period === "custom") return;
    const nextAnchor = movePeriodAnchor(period, anchor, direction);
    setPeriodRange(period, nextAnchor);
  };

  const periodHeading =
    period === "all"
      ? "All time"
      : period === "custom"
        ? fromDate && toDate
          ? `${shortDayMonth(fromDate)} – ${dateLabel(toDate)}`
          : "Custom range"
        : period === "week"
          ? `${
              dateKey(anchor) === dateKey(new Date()) ? "This week" : "Week"
            } ${shortDayMonth(fromDate)} – ${dateLabel(toDate)}`
          : `${PERIOD_LABELS[period]} ${shortDayMonth(fromDate)} – ${dateLabel(toDate)}`;

  const copyFilteredLink = async () => {
    const url = `${window.location.origin}/reports?scope=${effectiveScope}&project=${encodeURIComponent(
      projectFilter
    )}&from=${fromDate}&to=${toDate}`;
    try {
      await navigator.clipboard.writeText(url);
      setExportNotice("Report link copied to clipboard.");
      notify("Report link copied.");
    } catch {
      setExportNotice(`Report URL ready: ${url}`);
      notify("Report URL ready: " + url);
    }
  };

  const saveReport = () => {
    const saved = readSavedReports();
    const next: SavedReportRecord[] = [
      ...saved,
      {
        id: crypto.randomUUID(),
        name: reportName.trim() || "Untitled report",
        period,
        from: fromDate,
        to: toDate,
        tab: reportTab,
        kind: reportKind,
        savedAt: new Date().toISOString(),
      },
    ];
    window.localStorage.setItem("peopledesk-saved-reports", JSON.stringify(next));
    setSavedReports(next);
    setSaveOpen(false);
    notify("Report saved.");
  };

  const detailEntries = detailItem
    ? filteredEntries.filter((entry) => {
        if (reportTab === "Projects") return entry.project === detailItem.id;
        if (reportTab === "Tasks") return entry.task === detailItem.id;
        if (reportTab === "Teammates") return entry.person === detailItem.id;
        const invoice = projectInvoiceMap.get(entry.project);
        return (invoice?.recipient ?? "unassigned-client") === detailItem.id;
      })
    : [];

  const secondaryColumnLabel =
    reportTab === "Projects"
      ? "Clients"
      : reportTab === "Clients"
        ? "Projects"
        : "Projects";

  // SVG donut geometry
  const donutRadius = 25;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const billableStrokeDash = (summary.billablePercent / 100) * donutCircumference;

  const renderDetailedEntriesTable = () => (
    <Card className="shadow-ds-tertiary">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-ds-sm border-b border-ds-border-secondary py-ds-base">
        <div className="flex items-center gap-ds-sm">
          <CardTitle className="text-ds-lg">
            Time entries · {formatDecimalHours(summary.totalSeconds)}
          </CardTitle>
          {reportKind === "time" && topSection === "Time" ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setReportKind("custom")}
            >
              ← Back to summary
            </Button>
          ) : null}
        </div>
        <div className="flex items-center gap-ds-xs">
          <Button
            asChild
            size="sm"
            variant="secondary"
            onClick={() =>
              setExportNotice(`CSV exported (${filteredEntries.length} rows).`)
            }
          >
            <a download={`report-${fromDate}-to-${toDate}.csv`} href={csvData}>
              Export CSV
            </a>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            aria-label="Print detailed report"
            onClick={() => window.print()}
          >
            <Printer className="h-ds-base w-ds-base" />
          </Button>
        </div>
      </CardHeader>
      {filteredEntries.length === 0 ? (
        <CardContent className="grid justify-items-center gap-ds-xs py-ds-xxl text-center">
          <Badge variant="muted">0 MATCHING ENTRIES</Badge>
          <p className="text-ds-base font-semibold text-ds-text">
            No logged hours in this period.
          </p>
          <p className="text-ds-sm text-ds-text-secondary">
            Choose another period to view time entries.
          </p>
        </CardContent>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Person</TableHead>
              <TableHead>Task</TableHead>
              <TableHead>Time</TableHead>
              <TableHead>Source</TableHead>
              <TableHead className="text-right">Duration</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredEntries.map((entry) => {
              const project = projectMap.get(entry.project);
              const task = taskMap.get(entry.task);
              return (
                <TableRow key={entry.id}>
                  <TableCell className="whitespace-nowrap">
                    {formatDateDMY(entry.day)}
                  </TableCell>
                  <TableCell className="font-semibold">
                    {PEOPLE[entry.person] ?? entry.person}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium text-ds-text">
                      {task?.name ?? entry.task}
                    </p>
                    <p className="text-ds-sm text-ds-text-secondary">
                      {project?.name ?? entry.project}
                    </p>
                  </TableCell>
                  <TableCell className="font-mono text-ds-sm">
                    {entry.startTime}–{entry.endTime}
                  </TableCell>
                  <TableCell>
                    <Badge variant={entry.source === "Manual" ? "warning" : "default"}>
                      {entry.source}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold tabular-nums">
                    {formatHoursPlain(entry.seconds)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </Card>
  );

  if (!isMounted) return <PageLoadingSkeleton label="Loading reports..." />;

  return (
    <div className="grid gap-ds-md">
      {/* Top Page Title & + New report dropdown */}
      <header className={PAGE_HEADER_CLASS}>
        <h1 className="text-ds-h3 font-ds-strong text-ds-text">Reports</h1>
        <div className="flex flex-wrap items-center gap-ds-sm">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button>
              <Plus className="size-ds-base" aria-hidden="true" />
              New report
              <ChevronDown className="size-ds-base" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {(
              [
                ["custom", "Custom report"],
                ["time", "Detailed time"],
                ["expense", "Detailed expense"],
              ] as const
            ).map(([kind, label]) => (
              <DropdownMenuItem
                key={kind}
                onSelect={() => {
                  setTopSection("Time");
                  setReportKind(kind);
                }}
                className={reportKind === kind ? "bg-ds-primary-bg text-ds-primary-text-active" : undefined}
              >
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <HeaderUtilities />
        </div>
      </header>

      {/* Top Navigation Tabs */}
      <nav
        aria-label="Report sections"
        className="flex flex-wrap items-center gap-ds-lg border-b border-line"
      >
        {visibleSections.map((section) => {
          const active = topSection === section;
          return (
            <button
              key={section}
              type="button"
              onClick={() => {
                setTopSection(section);
                if (section === "Saved reports") {
                  setSavedReports(readSavedReports());
                }
              }}
              className={`cursor-pointer border-b-2 pb-ds-sm text-ds-base transition-colors ${
                active
                  ? "border-ds-primary font-semibold text-ds-text"
                  : "border-transparent font-medium text-ds-text-secondary hover:text-ds-text"
              }`}
            >
              {section === "Invoicing" ? "Invoices" : section}
            </button>
          );
        })}
      </nav>

      {exportNotice ? (
        <div
          role="status"
          className="flex items-center justify-between gap-ds-sm rounded-ds-xl border border-ds-success-border bg-ds-success-bg px-ds-base py-ds-sm text-ds-base text-ds-success-text-active"
        >
          <span className="font-semibold">{exportNotice}</span>
          <Button size="sm" variant="ghost" onClick={() => setExportNotice(null)}>
            Dismiss
          </Button>
        </div>
      ) : null}

      {/* Period Picker & Save Report Row */}
      {topSection !== "Saved reports" ? (
        <div className="grid gap-ds-xs">
          <div className="flex flex-wrap items-center justify-between gap-ds-sm">
            <div className="flex flex-wrap items-center gap-ds-xs">
              <label className="sr-only" htmlFor="report-period">
                Report period
              </label>
              <select
                id="report-period"
                aria-label="Report period"
                value={period}
                onChange={(event) => setPeriodRange(event.target.value as ReportPeriod)}
                className="h-9 rounded-ds-lg border border-ds-border bg-white px-ds-sm text-ds-base font-medium text-ds-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"
              >
                {Object.entries(PERIOD_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>

              <div className="inline-flex h-9 items-center overflow-hidden rounded-ds-lg border border-ds-border bg-white">
                <button
                  type="button"
                  aria-label="Previous period"
                  disabled={period === "all" || period === "custom"}
                  onClick={() => shiftPeriod(-1)}
                  className="inline-flex h-full w-ds-xl cursor-pointer items-center justify-center text-ds-text-secondary transition-colors hover:bg-ds-primary-bg disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-ds-base w-ds-base" />
                </button>
                <span className="inline-flex items-center gap-ds-xs border-x border-line px-ds-sm text-ds-sm font-medium text-ds-text">
                  <Calendar className="h-3.5 w-3.5 text-ds-text-secondary" />
                  {periodHeading}
                </span>
                <button
                  type="button"
                  aria-label="Next period"
                  disabled={period === "all" || period === "custom"}
                  onClick={() => shiftPeriod(1)}
                  className="inline-flex h-full w-ds-xl cursor-pointer items-center justify-center text-ds-text-secondary transition-colors hover:bg-ds-primary-bg disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-ds-base w-ds-base" />
                </button>
              </div>
            </div>

            <Button
              variant="secondary"
              size="sm"
              className="h-9 rounded-ds-lg px-ds-base font-medium"
              onClick={() => setSaveOpen(true)}
            >
              Save report
            </Button>
          </div>

          {period === "custom" ? (
            <div className="flex flex-wrap items-center gap-ds-xs">
              <Input
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(event) => setRange([event.target.value, toDate])}
                className="w-40"
              />
              <span className="text-ds-base text-ds-text-secondary">to</span>
              <Input
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(event) => setRange([fromDate, event.target.value])}
                className="w-40"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Main Content per Top Section */}
      {topSection === "Time" ? (
        reportKind === "expense" ? (
          <Card>
            <CardContent className="grid justify-items-center gap-ds-sm px-ds-xl py-ds-xxl text-center">
              <Badge variant="muted">DETAILED EXPENSE</Badge>
              <h2 className="text-ds-lg font-bold text-ds-text">No expense data available</h2>
              <p className="max-w-md text-ds-base text-ds-text-secondary">
                Expense reports will appear here when expense tracking is available in PeopleDesk.
              </p>
              <Button
                size="sm"
                variant="secondary"
                className="mt-ds-xxs"
                onClick={() => setReportKind("custom")}
              >
                ← Back to time summary
              </Button>
            </CardContent>
          </Card>
        ) : reportKind === "time" ? (
          renderDetailedEntriesTable()
        ) : selectedProject ? (
          <>
            {/* Project Detail Breadcrumb & Heading */}
            <div className="flex flex-wrap items-end justify-between gap-ds-sm pt-ds-xxs">
              <div>
                <div className="flex items-center gap-ds-xs text-ds-sm font-medium text-ds-text-secondary">
                  <button
                    type="button"
                    onClick={() => selectProjectReport(null)}
                    className="cursor-pointer text-ds-primary-text-active hover:text-ds-primary-text-active hover:underline"
                  >
                    Time report
                  </button>
                  <span>/</span>
                  <span className="text-ds-primary-text-active">{selectedProjectClient}</span>
                </div>
                <h2 className="mt-ds-xxs text-ds-h3 font-bold tracking-tight text-ds-text">
                  {selectedProject.name}
                </h2>
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="h-ds-xl rounded-ds-lg text-ds-sm font-medium"
                onClick={() => setNotesOpen(true)}
              >
                View project notes
              </Button>
            </div>

            {/* Project Detail 4-column KPI Summary Card */}
            <Card className="px-ds-xl py-ds-lg">
              <div className="grid gap-ds-lg md:grid-cols-[1fr_1.55fr_1fr_1fr] md:items-start">
                <div>
                  <p className="text-ds-sm font-medium text-ds-text-secondary">Total hours</p>
                  <p className="mt-ds-xxs text-ds-h2 font-bold leading-tight tracking-tight text-ds-text tabular-nums">
                    {formatHoursPlain(summary.totalSeconds)}
                  </p>
                  <button
                    type="button"
                    onClick={() => setPeriodRange("all")}
                    className="mt-ds-xxs cursor-pointer text-ds-sm font-medium text-ds-primary-text-active hover:text-ds-primary-text-active hover:underline"
                  >
                    See full project report
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-ds-md">
                  <div className="relative grid h-16 w-16 shrink-0 place-items-center">
                    <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
                      <circle
                        cx="32"
                        cy="32"
                        r={donutRadius}
                        fill="none"
                        stroke={summary.totalSeconds > 0 ? "var(--color-ds-primary-border)" : "var(--color-ds-border)"}
                        strokeWidth="10"
                      />
                      {summary.billablePercent > 0 ? (
                        <circle
                          cx="32"
                          cy="32"
                          r={donutRadius}
                          fill="none"
                          stroke="var(--color-ds-primary)"
                          strokeWidth="10"
                          strokeDasharray={`${billableStrokeDash} ${donutCircumference}`}
                        />
                      ) : null}
                    </svg>
                    <span className="absolute text-ds-sm font-bold text-ds-text tabular-nums">
                      {summary.billablePercent}%
                    </span>
                  </div>

                  <div className="grid min-w-[165px] gap-ds-xs text-ds-sm">
                    <div className="flex items-center justify-between gap-ds-base">
                      <span className="flex items-center gap-ds-xs font-medium text-ds-text">
                        <span className="h-ds-sm w-ds-sm rounded-ds-sm bg-ds-primary" />
                        Billable
                      </span>
                      <span className="font-semibold tabular-nums text-ds-text">
                        {formatHoursPlain(summary.billableSeconds)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-ds-base">
                      <span className="flex items-center gap-ds-xs font-medium text-ds-text">
                        <span className="h-ds-sm w-ds-sm rounded-ds-sm bg-ds-primary-bg-hover" />
                        Non-billable
                      </span>
                      <span className="font-semibold tabular-nums text-ds-text">
                        {formatHoursPlain(summary.nonBillableSeconds)}
                      </span>
                    </div>
                  </div>
                </div>

                <div hidden={!showMoney}>
                  <p className="text-ds-sm font-medium text-ds-text-secondary">Billable amount</p>
                  <p className="mt-ds-xxs text-ds-h2 font-bold leading-tight tracking-tight text-ds-text tabular-nums">
                    {formatUSD(summary.billableAmount)}
                  </p>
                </div>

                <div hidden={!showMoney}>
                  <p className="text-ds-sm font-medium text-ds-text-secondary">Uninvoiced amount</p>
                  <p className="mt-ds-xxs text-ds-h2 font-bold leading-tight tracking-tight text-ds-text tabular-nums">
                    {formatUSD(summary.uninvoicedAmount)}
                  </p>
                  <Link
                    href={`/invoices?project=${encodeURIComponent(
                      selectedProject.id
                    )}&from=${fromDate}&to=${toDate}`}
                    className="mt-ds-xxs inline-block text-ds-sm font-medium text-ds-primary-text-active hover:text-ds-primary-text-active hover:underline"
                  >
                    New invoice
                  </Link>
                </div>
              </div>
            </Card>

            {/* Project Detail Breakdown Card (Tasks / Teammates) */}
            <Card className="px-ds-lg pt-ds-sm pb-ds-xxs">
              <div className="flex flex-wrap items-center gap-ds-lg border-b border-line">
                {(["Tasks", "Teammates"] as const).map((tab) => {
                  const active = projectDetailTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setProjectDetailTab(tab);
                        setExpandedDetailIds(new Set());
                      }}
                      className={`cursor-pointer border-b-2 pb-ds-sm text-ds-base transition-colors ${
                        active
                          ? "border-ds-primary font-semibold text-ds-text"
                          : "border-transparent font-medium text-ds-text-secondary hover:text-ds-text"
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>

              {/* Segmented Stacked Bar + Controls */}
              <div className="flex flex-wrap items-center justify-between gap-ds-base py-ds-base">
                <div className="flex flex-wrap items-center gap-ds-sm">
                  <div className="flex h-ds-lg w-64 overflow-hidden rounded-ds-base bg-ds-primary-bg">
                    {summary.totalSeconds > 0
                      ? projectDetailRows
                          .filter((row) => row.seconds > 0)
                          .map((row, idx) => (
                            <div
                              key={row.id}
                              title={`${row.name}: ${formatHoursPlain(row.seconds)}h`}
                              style={{
                                width: `${(row.seconds / summary.totalSeconds) * 100}%`,
                                backgroundColor:
                                  SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
                              }}
                              className="h-full"
                            />
                          ))
                      : null}
                  </div>
                  <span className="text-ds-sm text-ds-text-secondary">
                    Breakdown of {projectDetailTab.toLowerCase()} sorted by hours.
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-ds-xs">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-ds-xl rounded-ds-lg text-ds-sm font-medium"
                    onClick={() => setReportKind("time")}
                  >
                    Detailed report
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-ds-xl rounded-ds-lg text-ds-sm font-medium"
                      >
                        Export
                        <ChevronDown className="h-3.5 w-3.5 text-ds-text-secondary" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem icon={Download} asChild>
                        <a
                          download={`report-${selectedProject.id}-${fromDate}-to-${toDate}.csv`}
                          href={csvData}
                          onClick={() =>
                            setExportNotice(
                              `CSV exported (${filteredEntries.length} rows).`
                            )
                          }
                        >
                          Export CSV
                        </a>
                      </DropdownMenuItem>
                      <DropdownMenuItem icon={Link2} onSelect={() => void copyFilteredLink()}>
                        Copy filtered link
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <Button
                    size="icon"
                    variant="secondary"
                    aria-label="Print project report"
                    className="h-ds-xl w-ds-xl rounded-ds-lg"
                    onClick={() => window.print()}
                  >
                    <Printer className="h-3.5 w-3.5 text-ds-text-secondary" />
                  </Button>
                </div>
              </div>

              {/* Project Detail Breakdown Table */}
              <div className="overflow-x-auto bg-white">
                <table className="w-full min-w-[680px] border-collapse text-left text-ds-base">
                  <thead>
                    <tr className="border-y border-line text-ds-sm font-medium text-ds-text-secondary">
                      <th className="py-ds-sm pr-ds-base font-medium">Name</th>
                      <th className="px-ds-base py-ds-sm text-right font-medium">
                        <button
                          type="button"
                          onClick={() => setProjectSortAsc((prev) => !prev)}
                          className="inline-flex cursor-pointer items-center gap-ds-xxs hover:text-ds-text"
                        >
                          Hours
                          {projectSortAsc ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronUp className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </th>
                      <th className="px-ds-base py-ds-sm text-right font-medium">Billable hours</th>
                      <th hidden={!showMoney} className="px-ds-base py-ds-sm text-right font-medium">Rate</th>
                      <th hidden={!showMoney} className="py-ds-sm pl-ds-base text-right font-medium">Billable amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {projectDetailRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-ds-xxl text-center">
                          <p className="text-ds-base font-semibold text-ds-text">
                            No {projectDetailTab.toLowerCase()} in this project yet.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      projectDetailRows.map((row, idx) => {
                        const isExpanded = expandedDetailIds.has(row.id);
                        const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
                        const barWidthPct =
                          row.seconds > 0
                            ? Math.max(4, Math.round((row.seconds / maxProjectDetailSeconds) * 100))
                            : 0;
                        return (
                          <React.Fragment key={row.id}>
                            <tr className="hover:bg-background">
                              <td className="py-ds-base pr-ds-base">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExpandedDetailIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(row.id)) next.delete(row.id);
                                      else next.add(row.id);
                                      return next;
                                    });
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-ds-xs font-medium text-ds-text hover:text-ds-primary-text-active"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="h-3.5 w-3.5 text-ds-text-secondary" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5 text-ds-text-secondary" />
                                  )}
                                  <span
                                    className="h-ds-sm w-ds-sm shrink-0 rounded-ds-sm"
                                    style={{ backgroundColor: color }}
                                  />
                                  <span>{row.name}</span>
                                </button>
                              </td>
                              <td className="px-ds-base py-ds-base">
                                <div className="flex items-center justify-end gap-ds-sm">
                                  <HoursBar percent={barWidthPct} accent={barWidthPct === 100} />
                                  <span className="min-w-ds-xxl text-right font-medium tabular-nums text-foreground">
                                    {formatHoursPlain(row.seconds)}
                                  </span>
                                </div>
                              </td>
                              <td className="px-ds-base py-ds-base text-right tabular-nums text-ds-text">
                                <span className="font-medium">
                                  {formatHoursPlain(row.billableSeconds)}
                                </span>
                                <span className="ml-ds-xs text-ds-sm text-ds-text-secondary">
                                  ({row.billablePct}%)
                                </span>
                              </td>
                              <td hidden={!showMoney} className="px-ds-base py-ds-base text-right tabular-nums text-ds-text-secondary">
                                {selectedProject.billable === false
                                  ? "—"
                                  : formatUSD(selectedProjectRate)}
                              </td>
                              <td hidden={!showMoney} className="py-ds-base pl-ds-base text-right font-medium tabular-nums text-ds-text">
                                {formatUSD(row.billableAmount)}
                              </td>
                            </tr>
                            {isExpanded ? (
                              projectDetailTab === "Tasks" ? (
                                row.subTasks.length === 0 ? (
                                  <tr className="bg-ds-fill-alter">
                                    <td colSpan={5} className="px-ds-xxl py-ds-sm">
                                      <p className="text-ds-sm text-ds-text-secondary">
                                        No sub-tasks in this task.
                                      </p>
                                    </td>
                                  </tr>
                                ) : (
                                  row.subTasks.map((subTask) => {
                                    const subBarWidthPct =
                                      subTask.seconds > 0
                                        ? Math.max(
                                            4,
                                            Math.round(
                                              (subTask.seconds / maxProjectDetailSeconds) * 100
                                            )
                                          )
                                        : 0;
                                    return (
                                      <tr
                                        key={subTask.id}
                                        className="bg-ds-fill-alter hover:bg-ds-primary-bg"
                                      >
                                        <td className="py-ds-sm pr-ds-base pl-ds-xxl">
                                          <div className="inline-flex items-center gap-ds-xs text-ds-sm font-medium text-ds-text">
                                            <span
                                              className="h-ds-xs w-ds-xs shrink-0 rounded-ds-full opacity-75"
                                              style={{ backgroundColor: color }}
                                            />
                                            <span>{subTask.name}</span>
                                          </div>
                                        </td>
                                        <td className="px-ds-base py-ds-sm">
                                          <div className="flex items-center justify-end gap-ds-sm">
                                            <HoursBar percent={subBarWidthPct} />
                                            <span className="min-w-ds-xxl text-right text-ds-sm font-medium tabular-nums text-muted">
                                              {formatHoursPlain(subTask.seconds)}
                                            </span>
                                          </div>
                                        </td>
                                        <td className="px-ds-base py-ds-sm text-right text-ds-sm tabular-nums text-ds-text">
                                          <span className="font-medium">
                                            {formatHoursPlain(subTask.billableSeconds)}
                                          </span>
                                          <span className="ml-ds-xs text-ds-text-secondary">
                                            ({subTask.billablePct}%)
                                          </span>
                                        </td>
                                        <td hidden={!showMoney} className="px-ds-base py-ds-sm text-right text-ds-sm tabular-nums text-ds-text-secondary">
                                          {selectedProject.billable === false
                                            ? "—"
                                            : formatUSD(selectedProjectRate)}
                                        </td>
                                        <td hidden={!showMoney} className="py-ds-sm pl-ds-base text-right text-ds-sm font-medium tabular-nums text-ds-text">
                                          {formatUSD(subTask.billableAmount)}
                                        </td>
                                      </tr>
                                    );
                                  })
                                )
                              ) : (
                                <tr className="bg-ds-fill-alter">
                                  <td colSpan={5} className="px-ds-xl py-ds-sm">
                                    {row.entries.length === 0 ? (
                                      <p className="text-ds-sm text-ds-text-secondary">
                                        No time entries logged in this period.
                                      </p>
                                    ) : (
                                      <div className="grid gap-ds-xs text-ds-sm">
                                        {row.entries.map((entry) => (
                                          <div
                                            key={entry.id}
                                            className="flex flex-wrap items-center justify-between gap-ds-xs rounded-ds-lg border border-line bg-white px-ds-sm py-ds-xs"
                                          >
                                            <div className="flex flex-wrap items-center gap-ds-sm">
                                              <span className="font-medium text-ds-text">
                                                {formatDateDMY(entry.day)}
                                              </span>
                                              <span className="text-ds-text-secondary">
                                                {taskMap.get(entry.task)?.name ?? entry.task}
                                              </span>
                                              <span className="font-mono text-ds-text-tertiary">
                                                {entry.startTime}–{entry.endTime}
                                              </span>
                                            </div>
                                            <span className="font-mono font-semibold text-ds-primary-text-active">
                                              {formatHoursPlain(entry.seconds)}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              )
                            ) : null}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                  {projectDetailRows.length > 0 ? (
                    <tfoot>
                      <tr className="border-t border-line text-ds-base font-bold text-ds-text">
                        <th scope="row" className="py-ds-base pr-ds-base">Total</th>
                        <td className="px-ds-base py-ds-base text-right tabular-nums">
                          {formatHoursPlain(summary.totalSeconds)}
                        </td>
                        <td className="px-ds-base py-ds-base text-right tabular-nums">
                          {formatHoursPlain(summary.billableSeconds)}
                        </td>
                        <td hidden={!showMoney} className="px-ds-base py-ds-base" />
                        <td hidden={!showMoney} className="py-ds-base pl-ds-base text-right tabular-nums">
                          {formatUSD(summary.billableAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  ) : null}
                </table>
              </div>
            </Card>
          </>
        ) : (
          <>
            {/* 4-column KPI Summary Card */}
            <Card className="px-ds-xl py-ds-lg">
              <div className="grid gap-ds-lg md:grid-cols-[1fr_1.55fr_1fr_1fr] md:items-center">
                <div>
                  <p className="text-ds-sm font-medium text-ds-text-secondary">Total hours</p>
                  <p className="mt-ds-xxs text-ds-h2 font-bold leading-tight tracking-tight text-ds-text tabular-nums">
                    {formatHoursPlain(summary.totalSeconds)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-ds-md">
                  <div className="relative grid h-16 w-16 shrink-0 place-items-center">
                    <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
                      <circle
                        cx="32"
                        cy="32"
                        r={donutRadius}
                        fill="none"
                        stroke={summary.totalSeconds > 0 ? "var(--color-ds-primary-border)" : "var(--color-ds-border)"}
                        strokeWidth="10"
                      />
                      {summary.billablePercent > 0 ? (
                        <circle
                          cx="32"
                          cy="32"
                          r={donutRadius}
                          fill="none"
                          stroke="var(--color-ds-primary)"
                          strokeWidth="10"
                          strokeDasharray={`${billableStrokeDash} ${donutCircumference}`}
                        />
                      ) : null}
                    </svg>
                    <span className="absolute text-ds-sm font-bold text-ds-text tabular-nums">
                      {summary.billablePercent}%
                    </span>
                  </div>

                  <div className="grid min-w-[165px] gap-ds-xs text-ds-sm">
                    <div className="flex items-center justify-between gap-ds-base">
                      <span className="flex items-center gap-ds-xs font-medium text-ds-text">
                        <span className="h-ds-sm w-ds-sm rounded-ds-sm bg-ds-primary" />
                        Billable
                      </span>
                      <span className="font-semibold tabular-nums text-ds-text">
                        {formatHoursPlain(summary.billableSeconds)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-ds-base">
                      <span className="flex items-center gap-ds-xs font-medium text-ds-text">
                        <span className="h-ds-sm w-ds-sm rounded-ds-sm bg-ds-primary-bg-hover" />
                        Non-billable
                      </span>
                      <span className="font-semibold tabular-nums text-ds-text">
                        {formatHoursPlain(summary.nonBillableSeconds)}
                      </span>
                    </div>
                  </div>
                </div>

                <div hidden={!showMoney}>
                  <p className="text-ds-sm font-medium text-ds-text-secondary">Billable amount</p>
                  <p className="mt-ds-xxs text-ds-h2 font-bold leading-tight tracking-tight text-ds-text tabular-nums">
                    {formatUSD(summary.billableAmount)}
                  </p>
                </div>

                <div hidden={!showMoney}>
                  <p className="text-ds-sm font-medium text-ds-text-secondary">Uninvoiced amount</p>
                  <p className="mt-ds-xxs text-ds-h2 font-bold leading-tight tracking-tight text-ds-text tabular-nums">
                    {formatUSD(summary.uninvoicedAmount)}
                  </p>
                </div>
              </div>
            </Card>

            {/* Breakdown Sub-tabs + Table Actions + Breakdown Table */}
            <Card className="px-ds-lg pt-ds-sm pb-ds-xxs">
              <div className="flex flex-wrap items-end justify-between gap-ds-sm border-b border-line">
                <div
                  className="flex flex-wrap items-center gap-ds-lg"
                  role="tablist"
                  aria-label="Report breakdown"
                >
                  {BREAKDOWN_TABS.map((tab) => {
                    const active = reportTab === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setReportTab(tab)}
                        className={`cursor-pointer border-b-2 pb-ds-sm text-ds-base transition-colors ${
                          active
                            ? "border-ds-primary font-semibold text-ds-text"
                            : "border-transparent font-medium text-ds-text-secondary hover:text-ds-text"
                        }`}
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-ds-sm pb-ds-xs">
                  {reportTab === "Tasks" && selectedReportTaskIds.size > 0 ? (
                    <Button size="sm" variant="danger" onClick={() => setDeleteTaskIds([...selectedReportTaskIds])}>
                      Delete selected ({selectedReportTaskIds.size})
                    </Button>
                  ) : null}
                  <label className="flex cursor-pointer items-center gap-ds-xs text-ds-sm font-medium text-ds-text">
                    <input
                      type="checkbox"
                      checked={activeProjectsOnly}
                      onChange={(event) => setActiveProjectsOnly(event.target.checked)}
                      className="h-3.5 w-3.5 rounded-ds-sm border-ds-border accent-ds-primary"
                    />
                    Active projects only
                  </label>

                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-ds-xl rounded-ds-lg text-ds-sm font-medium"
                    onClick={() => setReportKind("time")}
                  >
                    Detailed report
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-ds-xl rounded-ds-lg text-ds-sm font-medium"
                      >
                        Export
                        <ChevronDown className="h-3.5 w-3.5 text-ds-text-secondary" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem icon={Download} asChild>
                        <a
                          download={`report-${fromDate}-to-${toDate}.csv`}
                          href={csvData}
                          onClick={() =>
                            setExportNotice(
                              `CSV exported (${filteredEntries.length} rows).`
                            )
                          }
                        >
                          Export CSV
                        </a>
                      </DropdownMenuItem>
                      <DropdownMenuItem icon={Link2} onSelect={() => void copyFilteredLink()}>
                        Copy filtered link
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <Button
                    size="icon"
                    variant="secondary"
                    aria-label="Print report"
                    className="h-ds-xl w-ds-xl rounded-ds-lg"
                    onClick={() => window.print()}
                  >
                    <Printer className="h-3.5 w-3.5 text-ds-text-secondary" />
                  </Button>
                </div>
              </div>

              {/* Breakdown Table */}
              <div className="overflow-x-auto bg-white">
                <table className="w-full min-w-[680px] border-collapse text-left text-ds-base">
                  <thead>
                    <tr className="border-b border-line text-ds-sm font-medium text-ds-text-secondary">
                      {reportTab === "Tasks" ? (
                        <th className="w-ds-control-lg py-ds-sm pr-ds-xs font-medium">
                          <input type="checkbox" aria-label="Select all tasks created by you"
                            checked={breakdown.some((item) => taskMap.get(item.id)?.owner === CURRENT_USER) && breakdown.filter((item) => taskMap.get(item.id)?.owner === CURRENT_USER).every((item) => selectedReportTaskIds.has(item.id))}
                            onChange={(event) => setSelectedReportTaskIds(event.target.checked ? new Set(breakdown.filter((item) => taskMap.get(item.id)?.owner === CURRENT_USER).map((item) => item.id)) : new Set())}
                            className="h-ds-base w-ds-base accent-ds-primary" />
                        </th>
                      ) : null}
                      <th className="py-ds-sm pr-ds-base font-medium">
                        <button
                          type="button"
                          onClick={() => setSortAsc((prev) => !prev)}
                          className="inline-flex cursor-pointer items-center gap-ds-xxs hover:text-ds-text"
                        >
                          Name
                          {sortAsc ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronUp className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </th>
                      <th className="px-ds-base py-ds-sm font-medium">{secondaryColumnLabel}</th>
                      <th className="px-ds-base py-ds-sm text-right font-medium">Hours</th>
                      <th className="px-ds-base py-ds-sm text-right font-medium">Billable hours</th>
                      <th hidden={!showMoney} className="py-ds-sm pl-ds-base text-right font-medium">Billable amount</th>
                      {reportTab === "Projects" || reportTab === "Tasks" ? <TableActionsHead /> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {breakdown.length === 0 ? (
                      <tr>
                        <td colSpan={5 + (reportTab === "Tasks" ? 1 : 0) + (reportTab === "Projects" || reportTab === "Tasks" ? 1 : 0)} className="py-ds-xxl text-center">
                          <p className="text-ds-base font-semibold text-ds-text">
                            No logged hours in this period.
                          </p>
                          <p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">
                            Choose another period or log time to view breakdown data.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      breakdown.map((item) => {
                        const editKind = reportTab === "Projects" ? "project" : "task";
                        const canDeleteRow = editKind === "project"
                          ? canManageProjects : taskMap.get(item.id)?.owner === CURRENT_USER;
                        const barWidthPct =
                          item.seconds > 0
                            ? Math.max(4, Math.round((item.seconds / maxSeconds) * 100))
                            : 0;
                        const handleOpenBreakdown = () => {
                          if (reportTab === "Projects") {
                            selectProjectReport(item.id);
                          } else {
                            setDetailItem({ id: item.id, name: item.name });
                          }
                        };
                        return (
                          <tr
                            key={item.id}
                            onClick={
                              reportTab === "Projects"
                                ? () => selectProjectReport(item.id)
                                : undefined
                            }
                            className={`hover:bg-background ${
                              reportTab === "Projects" ? "cursor-pointer" : ""
                            }`}
                          >
                            {reportTab === "Tasks" ? (
                              <td className="py-ds-base pr-ds-xs" onClick={(event) => event.stopPropagation()}>
                                <input type="checkbox" aria-label={`Select ${item.name}`}
                                  disabled={taskMap.get(item.id)?.owner !== CURRENT_USER}
                                  title={taskMap.get(item.id)?.owner === CURRENT_USER ? `Select ${item.name}` : "You can only delete tasks created by you"}
                                  checked={selectedReportTaskIds.has(item.id)}
                                  onChange={() => setSelectedReportTaskIds((previous) => { const next = new Set(previous); if (next.has(item.id)) next.delete(item.id); else next.add(item.id); return next; })}
                                  className="h-ds-base w-ds-base accent-ds-primary disabled:cursor-not-allowed disabled:opacity-40" />
                              </td>
                            ) : null}
                            <td className="py-ds-base pr-ds-base">
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  handleOpenBreakdown();
                                }}
                                className="cursor-pointer font-medium text-ds-primary-text-active hover:text-ds-primary-text-active hover:underline"
                              >
                                {item.name}
                              </button>
                            </td>
                            <td className="px-ds-base py-ds-base text-ds-base">
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  if (reportTab === "Projects") {
                                    setDetailItem({ id: item.id, name: item.name });
                                  } else {
                                    handleOpenBreakdown();
                                  }
                                }}
                                className="cursor-pointer text-left text-ds-primary-text-active hover:text-ds-primary-text-active hover:underline"
                              >
                                {item.secondary}
                              </button>
                            </td>
                            <td className="px-ds-base py-ds-base">
                              <div className="flex items-center justify-end gap-ds-sm">
                                <HoursBar percent={barWidthPct} accent={barWidthPct === 100} />
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    handleOpenBreakdown();
                                  }}
                                  className={`min-w-ds-xxl cursor-pointer text-right font-medium tabular-nums hover:text-accent-hover hover:underline ${item.seconds ? "text-foreground" : "text-muted"}`}
                                >
                                  {formatHoursPlain(item.seconds)}
                                </button>
                              </div>
                            </td>
                            <td className="px-ds-base py-ds-base text-right tabular-nums text-ds-text">
                              <span className="font-medium">
                                {formatHoursPlain(item.billableSeconds)}
                              </span>
                              <span className="ml-ds-xs text-ds-sm text-ds-text-secondary">
                                ({item.billablePct}%)
                              </span>
                            </td>
                            <td hidden={!showMoney} className="py-ds-base pl-ds-base text-right font-medium tabular-nums text-ds-text">
                              {formatUSD(item.billableAmount)}
                            </td>
                            {reportTab === "Projects" || reportTab === "Tasks" ? (
                              <td className="px-ds-base py-ds-xs text-right" onClick={(event) => event.stopPropagation()}>
                                {canManageProjects || canDeleteRow ? (
                                  <RowActionsMenu label={`More actions for ${item.name}`}>
                                    <DropdownMenuItem icon={Pencil} onSelect={() => setEditItem({ kind: editKind, id: item.id, name: item.name })}>
                                      Edit
                                    </DropdownMenuItem>
                                    {canDeleteRow ? (
                                      <DropdownMenuItem icon={Trash2} destructive onSelect={() => {
                                        if (editKind === "project") setDeleteProject({ id: item.id, name: item.name });
                                        else setDeleteTaskIds([item.id]);
                                      }}>
                                        Delete
                                      </DropdownMenuItem>
                                    ) : null}
                                  </RowActionsMenu>
                                ) : null}
                              </td>
                            ) : null}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {breakdown.length > 0 ? (
                    <tfoot>
                      <tr className="border-t border-line text-ds-base font-bold text-ds-text">
                        {reportTab === "Tasks" && <td />}
                        <th scope="row" className="py-ds-base pr-ds-base">Total</th>
                        <td hidden={!showMoney} className="px-ds-base py-ds-base" />
                        <td className="px-ds-base py-ds-base text-right tabular-nums">
                          {formatHoursPlain(summary.totalSeconds)}
                        </td>
                        <td className="px-ds-base py-ds-base text-right tabular-nums">
                          {formatHoursPlain(summary.billableSeconds)}
                        </td>
                        <td hidden={!showMoney} className="py-ds-base pl-ds-base text-right tabular-nums">
                          {formatUSD(summary.billableAmount)}
                        </td>
                        {(reportTab === "Projects" || reportTab === "Tasks") && <td />}
                      </tr>
                    </tfoot>
                  ) : null}
                </table>
              </div>
            </Card>
          </>
        )
      ) : null}

      {topSection === "Profitability" ? (
        <Card>
          <CardHeader className="border-b border-ds-border-secondary py-ds-base">
            <CardTitle className="text-ds-lg">Project profitability</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Health</TableHead>
                <TableHead className="text-right">Logged hours</TableHead>
                <TableHead hidden={!showMoney} className="text-right">Billable amount</TableHead>
                <TableHead className="text-right">Invoiced</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.projects
                .filter((p) => !p.deleted)
                .map((project) => {
                  const projectEntries = filteredEntries.filter(
                    (e) => e.project === project.id
                  );
                  const secs = projectEntries.reduce((sum, e) => sum + e.seconds, 0);
                  const inv = projectInvoiceMap.get(project.id);
                  const rate = inv?.rate ?? DEFAULT_HOURLY_RATE;
                  const amount =
                    project.billable === false ? 0 : (secs / 3600) * rate;
                  const invoicedTotal = state.invoices
                    .filter((i) => i.project === project.id)
                    .reduce((sum, i) => sum + i.amount, 0);
                  return (
                    <TableRow key={project.id}>
                      <TableCell className="font-semibold">
                        <button
                          type="button"
                          onClick={() => selectProjectReport(project.id)}
                          className="cursor-pointer text-ds-primary-text-active hover:text-ds-primary-text-active hover:underline"
                        >
                          {project.name}
                        </button>
                      </TableCell>
                      <TableCell className="text-ds-text-secondary">
                        {inv?.recipient ?? "No client assigned"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            project.health === "On track"
                              ? "default"
                              : project.health === "At risk"
                                ? "warning"
                                : "muted"
                          }
                        >
                          {project.health}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {formatHoursPlain(secs)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatUSD(amount)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatUSD(invoicedTotal)}
                      </TableCell>
                    </TableRow>
                  );
                })}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      {topSection === "Activity log" ? renderDetailedEntriesTable() : null}

      {topSection === "Contractor" ? (
        <Card>
          <CardHeader className="border-b border-ds-border-secondary py-ds-base">
            <CardTitle className="text-ds-lg">Teammates & contractors</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Person</TableHead>
                <TableHead className="text-right">Entries</TableHead>
                <TableHead className="text-right">Hours</TableHead>
                <TableHead hidden={!showMoney} className="text-right">Billable amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Object.entries(PEOPLE).map(([id, fullName]) => {
                const personEntries = filteredEntries.filter((e) => e.person === id);
                const secs = personEntries.reduce((sum, e) => sum + e.seconds, 0);
                const amount = personEntries.reduce((sum, e) => {
                  const project = projectMap.get(e.project);
                  if (project?.billable === false) return sum;
                  const rate = projectInvoiceMap.get(e.project)?.rate ?? DEFAULT_HOURLY_RATE;
                  return sum + (e.seconds / 3600) * rate;
                }, 0);
                return (
                  <TableRow key={id}>
                    <TableCell className="font-semibold">
                      <span className="flex items-center gap-ds-xs">
                        <Avatar name={fullName} src={personAvatar(id)} size="sm" decorative />
                        {fullName}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {personEntries.length}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatHoursPlain(secs)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatUSD(amount)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      {topSection === "Invoicing" ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between border-b border-ds-border-secondary py-ds-base">
            <CardTitle className="text-ds-lg">Invoicing overview</CardTitle>
            <Button asChild size="sm">
              <Link href="/invoices">Manage invoices</Link>
            </Button>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Status</TableHead>
                <TableHead hidden={!showMoney} className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.invoices.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell className="font-mono text-ds-sm font-semibold">
                    {inv.number}
                  </TableCell>
                  <TableCell>{inv.recipient}</TableCell>
                  <TableCell className="text-ds-text-secondary">
                    {projectMap.get(inv.project)?.name ?? inv.project}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        inv.status === "Paid"
                          ? "default"
                          : inv.status === "Overdue"
                            ? "warning"
                            : "muted"
                      }
                    >
                      {inv.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatUSD(inv.amount)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      {topSection === "Saved reports" ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between border-b border-ds-border-secondary py-ds-base">
            <CardTitle className="text-ds-lg">Saved reports</CardTitle>
            <Button size="sm" onClick={() => setSaveOpen(true)}>
              Save current report
            </Button>
          </CardHeader>
          {savedReports.length === 0 ? (
            <CardContent className="grid justify-items-center gap-ds-xs py-ds-xxl text-center">
              <Badge variant="muted">NO SAVED REPORTS</Badge>
              <p className="text-ds-base font-semibold text-ds-text">
                Save a report configuration for quick access later.
              </p>
            </CardContent>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Report name</TableHead>
                  <TableHead>Range</TableHead>
                  <TableHead>Breakdown</TableHead>
                  <TableActionsHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {savedReports.map((saved) => (
                  <TableRow key={saved.id}>
                    <TableCell className="font-semibold">{saved.name}</TableCell>
                    <TableCell className="text-ds-sm text-ds-text-secondary">
                      {saved.from && saved.to
                        ? `${formatDateDMY(saved.from)} – ${formatDateDMY(saved.to)}`
                        : PERIOD_LABELS[saved.period]}
                    </TableCell>
                    <TableCell>
                      <Badge variant="muted">{saved.tab}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <RowActionsMenu label={`More actions for ${saved.name}`}>
                        <DropdownMenuItem
                          icon={FolderOpen}
                          onSelect={() => {
                            setPeriod(saved.period);
                            if (saved.from && saved.to) {
                              setRange([saved.from, saved.to]);
                              setAnchor(atNoon(saved.from));
                            }
                            setReportTab(saved.tab);
                            setReportKind(saved.kind);
                            setTopSection("Time");
                            notify(`Loaded "${saved.name}".`);
                          }}
                        >
                          Open
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          icon={Trash2}
                          destructive
                          onSelect={() => {
                            const next = savedReports.filter((r) => r.id !== saved.id);
                            window.localStorage.setItem(
                              "peopledesk-saved-reports",
                              JSON.stringify(next)
                            );
                            setSavedReports(next);
                          }}
                        >
                          Delete
                        </DropdownMenuItem>
                      </RowActionsMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      ) : null}

      {/* Save Report Modal */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="w-[min(480px,calc(100vw-28px))]">
          <DialogHeader>
            <DialogTitle>Save report</DialogTitle>
            <DialogDescription>
              Save this report setup in this browser for quick access later.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Report name"
            autoFocus
            value={reportName}
            onChange={(event) => setReportName(event.target.value)}
            placeholder="Report name"
          />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setSaveOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveReport}>Save report</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Project Notes Modal */}
      <Dialog open={notesOpen} onOpenChange={setNotesOpen}>
        <DialogContent className="w-[min(520px,calc(100vw-28px))]">
          <DialogHeader>
            <DialogTitle>{selectedProject?.name ?? "Project"} · Notes</DialogTitle>
            <DialogDescription>
              {selectedProject?.department} · Manager: {selectedProject?.lead}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-ds-sm text-ds-base">
            <div className="rounded-ds-xl border border-line bg-ds-fill-alter p-ds-base text-ds-text">
              <p className="text-ds-xs font-bold uppercase tracking-wide text-ds-text-secondary">
                Project notes & description
              </p>
              <p className="mt-ds-xxs whitespace-pre-wrap">
                {selectedProject?.note ||
                  selectedProject?.description ||
                  "No project notes added yet."}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-ds-sm text-ds-sm">
              <div className="rounded-ds-lg border border-line px-ds-sm py-ds-xs">
                <span className="text-ds-text-secondary">Health</span>
                <p className="mt-ds-xxs font-semibold text-ds-text">{selectedProject?.health}</p>
              </div>
              <div className="rounded-ds-lg border border-line px-ds-sm py-ds-xs">
                <span className="text-ds-text-secondary">Phase</span>
                <p className="mt-ds-xxs font-semibold text-ds-text">{selectedProject?.phase}</p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setNotesOpen(false)}>
              Close
            </Button>
            <Button asChild>
              <Link href="/projects">Open in Projects</Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Breakdown Detail Modal */}
      <Dialog
        open={Boolean(detailItem)}
        onOpenChange={(open) => !open && setDetailItem(null)}
      >
        <DialogContent className="w-[min(720px,calc(100vw-28px))]">
          <DialogHeader>
            <DialogTitle>
              {reportTab} · {detailItem?.name}
            </DialogTitle>
            <DialogDescription>
              {formatDateDMY(fromDate)} to {formatDateDMY(toDate)} · {detailEntries.length}{" "}
              time {detailEntries.length === 1 ? "entry" : "entries"}
            </DialogDescription>
          </DialogHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Person</TableHead>
                <TableHead>Task</TableHead>
                <TableHead className="text-right">Duration</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detailEntries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>{formatDateDMY(entry.day)}</TableCell>
                  <TableCell>{PEOPLE[entry.person] ?? entry.person}</TableCell>
                  <TableCell>{taskMap.get(entry.task)?.name ?? entry.task}</TableCell>
                  <TableCell className="text-right font-mono font-semibold text-ds-primary-text-active">
                    {formatHoursPlain(entry.seconds)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDetailItem(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editItem)} onOpenChange={(open) => !open && setEditItem(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {editItem?.kind}</DialogTitle>
            <DialogDescription>Update the name shown in reports.</DialogDescription>
          </DialogHeader>
          <Input aria-label={`${editItem?.kind ?? "Item"} name`} value={editItem?.name ?? ""}
            onChange={(event) => setEditItem((current) => current ? { ...current, name: event.target.value } : current)} />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setEditItem(null)}>Cancel</Button>
            <Button onClick={() => void saveReportRowEdit()} disabled={!editItem?.name.trim()}>Save changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteProject)} onOpenChange={(open) => !open && setDeleteProject(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm project deletion?</DialogTitle>
            <DialogDescription>
              {(() => {
                const count = deleteProject ? state.tasks.filter((task) => !task.deleted && task.project === deleteProject.id).length : 0;
                return count > 0
                  ? `Warning: ${count} task(s)/sub-task(s) are inside “${deleteProject?.name}”. Deleting this project will also delete all tasks and sub-tasks under it.`
                  : `Are you sure you want to delete ${deleteProject?.name}?`;
              })()}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDeleteProject(null)}>Cancel and return to Project List</Button>
            <Button variant="danger" onClick={() => void confirmReportProjectDelete()}>Delete single project</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTaskIds?.length)} onOpenChange={(open) => !open && setDeleteTaskIds(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleteTaskIds?.length === 1 ? "task" : "selected tasks"}?</DialogTitle>
            <DialogDescription>
              Only tasks you created can be deleted. Selected tasks created by others will remain unchanged.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDeleteTaskIds(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => void confirmReportTaskDelete()}>Delete task(s)</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <AppShell>
      <Suspense fallback={<PageLoadingSkeleton label="Loading reports..." />}>
        <ReportsContent />
      </Suspense>
    </AppShell>
  );
}
