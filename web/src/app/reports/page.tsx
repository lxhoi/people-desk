"use client";

import { useSearchParams } from "next/navigation";
import React, { Suspense, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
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
import { Input } from "@/components/ui/input";
import { PageLoadingSkeleton } from "@/components/ui/page-skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAppState } from "@/lib/queries";
import { PEOPLE } from "@/lib/seed";
import { formatDateDMY, formatDecimalHours } from "@/lib/utils";

type ReportPeriod = "week" | "semimonth" | "month" | "quarter" | "year" | "all" | "custom";
type ReportTab = "Clients" | "Projects" | "Tasks" | "Teammates";
type ReportKind = "custom" | "time" | "expense";

const PERIOD_LABELS: Record<ReportPeriod, string> = {
  week: "Week",
  semimonth: "Semimonth",
  month: "Month",
  quarter: "Quarter",
  year: "Year",
  all: "All time",
  custom: "Custom",
};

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
    return [dateKey(new Date(year, month, first ? 1 : 16)), dateKey(new Date(year, first ? month : month + 1, first ? 15 : 0))];
  }
  if (period === "month") return [dateKey(new Date(year, month, 1)), dateKey(new Date(year, month + 1, 0))];
  if (period === "quarter") {
    const firstMonth = Math.floor(month / 3) * 3;
    return [dateKey(new Date(year, firstMonth, 1)), dateKey(new Date(year, firstMonth + 3, 0))];
  }
  if (period === "year") return [dateKey(new Date(year, 0, 1)), dateKey(new Date(year, 11, 31))];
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
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(atNoon(value));
}

function ReportsContent() {
  const searchParams = useSearchParams();
  const { data: state } = useAppState();
  const { notify } = useToast();
  const initialFrom = searchParams.get("from");
  const initialTo = searchParams.get("to");
  const initialPeriod: ReportPeriod = initialFrom && initialTo ? "custom" : "week";
  const initialAnchor = initialFrom ? atNoon(initialFrom) : new Date();
  const [period, setPeriod] = useState<ReportPeriod>(initialPeriod);
  const [anchor, setAnchor] = useState(initialAnchor);
  const [range, setRange] = useState<[string, string]>(() =>
    initialFrom && initialTo ? [initialFrom, initialTo] : getPeriodRange("week", initialAnchor)
  );
  const [reportTab, setReportTab] = useState<ReportTab>("Projects");
  const [reportKind, setReportKind] = useState<ReportKind>("custom");
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<{ id: string; name: string } | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [reportName, setReportName] = useState("Weekly report");
  const [projectFilter] = useState(searchParams.get("project") || "all");
  const effectiveScope = state.role === "employee" || searchParams.get("scope") === "personal" ? "personal" : "team";
  const [fromDate, toDate] = range;

  const filteredEntries = useMemo(
    () => state.entries.filter((entry) => {
      if (effectiveScope === "personal" && entry.person !== "linh") return false;
      if (projectFilter !== "all" && entry.project !== projectFilter) return false;
      if (fromDate && entry.day < fromDate) return false;
      if (toDate && entry.day > toDate) return false;
      return true;
    }),
    [state.entries, effectiveScope, projectFilter, fromDate, toDate]
  );

  const breakdown = useMemo(() => {
    const groups = new Map<string, { name: string; seconds: number }>();
    for (const entry of filteredEntries) {
      const project = state.projects.find((item) => item.id === entry.project);
      const task = state.tasks.find((item) => item.id === entry.task);
      const invoice = state.invoices.find((item) => item.project === entry.project);
      let id = entry.project;
      let name = project?.name ?? entry.project;
      if (reportTab === "Clients") {
        id = invoice?.recipient ?? "unassigned-client";
        name = invoice?.recipient ?? "No client assigned";
      } else if (reportTab === "Tasks") {
        id = entry.task;
        name = task?.name ?? entry.task;
      } else if (reportTab === "Teammates") {
        id = entry.person;
        name = PEOPLE[entry.person] ?? entry.person;
      }
      const group = groups.get(id) ?? { name, seconds: 0 };
      group.seconds += entry.seconds;
      groups.set(id, group);
    }
    return [...groups.entries()]
      .map(([id, item]) => ({ id, ...item }))
      .sort((a, b) => b.seconds - a.seconds);
  }, [filteredEntries, reportTab, state.projects, state.tasks, state.invoices]);

  const maxSeconds = Math.max(1, ...breakdown.map((item) => item.seconds));
  const totalSeconds = filteredEntries.reduce((sum, entry) => sum + entry.seconds, 0);
  const csvData = useMemo(() => {
    const header = ["Date", "Person", "Project", "Task", "Time", "Duration(h)", "Source"];
    const rows = filteredEntries.map((entry) => {
      const project = state.projects.find((item) => item.id === entry.project)?.name ?? entry.project;
      const task = state.tasks.find((item) => item.id === entry.task)?.name ?? entry.task;
      return [formatDateDMY(entry.day), PEOPLE[entry.person] ?? entry.person, project, task, `${entry.startTime}-${entry.endTime}`, (entry.seconds / 3600).toFixed(2), entry.source]
        .map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",");
    });
    return `data:text/csv;charset=utf-8,${encodeURIComponent([header.join(","), ...rows].join("\n"))}`;
  }, [filteredEntries, state.projects, state.tasks]);

  const setPeriodRange = (nextPeriod: ReportPeriod, nextAnchor = anchor) => {
    setPeriod(nextPeriod);
    setAnchor(nextAnchor);
    if (nextPeriod !== "all" && nextPeriod !== "custom") setRange(getPeriodRange(nextPeriod, nextAnchor));
    if (nextPeriod === "all") {
      const days = state.entries.map((entry) => entry.day).sort();
      setRange(days.length ? [days[0], days[days.length - 1]] : [dateKey(new Date()), dateKey(new Date())]);
    }
  };

  const shiftPeriod = (direction: -1 | 1) => {
    if (period === "all" || period === "custom") return;
    const nextAnchor = movePeriodAnchor(period, anchor, direction);
    setPeriodRange(period, nextAnchor);
  };

  const periodHeading = period === "all"
    ? "All time"
    : period === "custom"
      ? "Custom range"
      : `${period === "week" && dateKey(anchor) === dateKey(new Date()) ? "This week" : PERIOD_LABELS[period]} ${dateLabel(fromDate)} – ${dateLabel(toDate)}`;

  const copyFilteredLink = async () => {
    const url = `${window.location.origin}/reports?scope=${effectiveScope}&project=${encodeURIComponent(projectFilter)}&from=${fromDate}&to=${toDate}`;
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
    const saved = JSON.parse(window.localStorage.getItem("peopledesk-saved-reports") || "[]") as Array<Record<string, string>>;
    saved.push({ id: crypto.randomUUID(), name: reportName.trim() || "Untitled report", period, from: fromDate, to: toDate, tab: reportTab, kind: reportKind, savedAt: new Date().toISOString() });
    window.localStorage.setItem("peopledesk-saved-reports", JSON.stringify(saved));
    setSaveOpen(false);
    notify("Report saved.");
  };

  const detailEntries = detailItem ? filteredEntries.filter((entry) => {
    if (reportTab === "Projects") return entry.project === detailItem.id;
    if (reportTab === "Tasks") return entry.task === detailItem.id;
    if (reportTab === "Teammates") return entry.person === detailItem.id;
    const invoice = state.invoices.find((item) => item.project === entry.project);
    return (invoice?.recipient ?? "unassigned-client") === detailItem.id;
  }) : [];

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#29213d]">Reports</h1>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="report-period">Report period</label>
            <select
              id="report-period"
              aria-label="Report period"
              value={period}
              onChange={(event) => setPeriodRange(event.target.value as ReportPeriod)}
              className="h-10 rounded-xl border border-[#cfc7e8] bg-white px-4 text-sm font-semibold text-[#29213d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"
            >
              {Object.entries(PERIOD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <div className="flex h-10 items-center gap-1 rounded-xl border border-[#cfc7e8] bg-white px-1.5">
              <Button aria-label="Previous period" variant="ghost" size="icon" onClick={() => shiftPeriod(-1)} disabled={period === "all" || period === "custom"}>‹</Button>
              <span className="min-w-52 px-2 text-center text-sm font-semibold text-[#29213d]">{periodHeading}</span>
              <Button aria-label="Next period" variant="ghost" size="icon" onClick={() => shiftPeriod(1)} disabled={period === "all" || period === "custom"}>›</Button>
            </div>
          </div>
          {period === "custom" ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Input type="date" aria-label="From date" value={fromDate} onChange={(event) => setRange([event.target.value, toDate])} className="w-40" />
              <span className="text-sm text-[#625878]">to</span>
              <Input type="date" aria-label="To date" value={toDate} onChange={(event) => setRange([fromDate, event.target.value])} className="w-40" />
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="secondary" onClick={() => setExportNotice(`CSV exported (${filteredEntries.length} rows).`)}>
            <a download={`report-${fromDate}-to-${toDate}.csv`} href={csvData}>Export CSV</a>
          </Button>
          <Button variant="secondary" onClick={copyFilteredLink}>Copy filtered link</Button>
          <Button variant="secondary" onClick={() => setSaveOpen(true)}>Save report</Button>
          <div className="relative">
            <Button aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>＋ New report <span aria-hidden="true">⌄</span></Button>
            {menuOpen ? (
              <div className="absolute right-0 z-20 mt-2 w-52 rounded-xl border border-[#dfd8f7] bg-white p-1.5 shadow-xl">
                {([
                  ["custom", "Custom report"],
                  ["time", "Detailed time"],
                  ["expense", "Detailed expense"],
                ] as const).map(([kind, label]) => (
                  <button
                    key={kind}
                    type="button"
                    className={`block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-[#f4f0ff] ${reportKind === kind ? "bg-[#f4f0ff] text-[#4c2cc7]" : "text-[#29213d]"}`}
                    onClick={() => { setReportKind(kind); setMenuOpen(false); }}
                  >{label}</button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {exportNotice ? (
        <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-[#b5e4c9] bg-[#e7f8ef] px-4 py-3 text-sm text-[#176b41]">
          <span className="font-semibold">{exportNotice}</span>
          <Button size="sm" variant="ghost" onClick={() => setExportNotice(null)}>Dismiss</Button>
        </div>
      ) : null}

      {reportKind === "expense" ? (
        <Card><CardContent className="grid justify-items-center gap-2 px-8 py-14 text-center">
          <Badge variant="muted">DETAILED EXPENSE</Badge>
          <h2 className="text-lg font-bold text-[#29213d]">No expense data available</h2>
          <p className="max-w-md text-sm text-[#625878]">Expense reports will appear here when expense tracking is available in PeopleDesk.</p>
        </CardContent></Card>
      ) : (
        <>
          {reportKind === "custom" ? (
            <Card>
              <CardHeader className="flex-wrap border-b border-[#eee9fa] pb-0">
                <div className="flex flex-wrap gap-6" role="tablist" aria-label="Report breakdown">
                  {(["Clients", "Projects", "Tasks", "Teammates"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={reportTab === tab}
                      onClick={() => setReportTab(tab)}
                      className={`border-b-2 px-1 pb-3 text-sm font-semibold transition-colors ${reportTab === tab ? "border-[#613ae5] text-[#29213d]" : "border-transparent text-[#716985] hover:text-[#29213d]"}`}
                    >{tab}</button>
                  ))}
                </div>
              </CardHeader>
            </Card>
          ) : null}

          {filteredEntries.length === 0 ? (
            <Card><CardContent className="grid justify-items-center gap-3 px-8 py-12 text-center">
              <Badge variant="muted">0 MATCHING ENTRIES</Badge>
              <h2 className="text-lg font-bold text-[#29213d]">No logged hours in this period.</h2>
              <p className="text-sm text-[#625878]">Choose another period to view report data.</p>
            </CardContent></Card>
          ) : (
            <>
              {reportKind === "custom" ? (
                <Card>
                  <CardHeader><CardTitle>Hours by {reportTab.toLowerCase()}</CardTitle></CardHeader>
                  <CardContent className="grid gap-3">
                    {breakdown.map((item) => (
                      <div key={item.id} className="grid gap-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-semibold text-[#29213d]">{item.name}</span>
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-semibold text-[#4c2cc7]">{formatDecimalHours(item.seconds)}</span>
                            <Button size="sm" variant="link" onClick={() => setDetailItem({ id: item.id, name: item.name })}>View details</Button>
                          </div>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#efeaff]">
                          <div className="h-full rounded-full bg-[#613ae5]" style={{ width: `${(item.seconds / maxSeconds) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ) : null}

              <Card>
                <CardHeader><CardTitle>Time entries {reportKind === "time" ? `· ${formatDecimalHours(totalSeconds)}` : ""}</CardTitle></CardHeader>
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>Date</TableHead><TableHead>Person</TableHead><TableHead>Task</TableHead><TableHead>Time</TableHead><TableHead>Source</TableHead><TableHead className="text-right">Duration</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>{filteredEntries.map((entry) => {
                    const project = state.projects.find((item) => item.id === entry.project);
                    const task = state.tasks.find((item) => item.id === entry.task);
                    return <TableRow key={entry.id}>
                      <TableCell className="whitespace-nowrap">{formatDateDMY(entry.day)}</TableCell>
                      <TableCell className="font-semibold">{PEOPLE[entry.person] ?? entry.person}</TableCell>
                      <TableCell><p className="font-medium">{task?.name ?? entry.task}</p><p className="text-xs text-[#625878]">{project?.name ?? entry.project}</p></TableCell>
                      <TableCell className="font-mono text-xs">{entry.startTime}–{entry.endTime}</TableCell>
                      <TableCell><Badge variant={entry.source === "Manual" ? "warning" : "default"}>{entry.source}</Badge></TableCell>
                      <TableCell className="text-right font-mono font-semibold">{formatDecimalHours(entry.seconds)}</TableCell>
                    </TableRow>;
                  })}</TableBody>
                </Table>
              </Card>
            </>
          )}
        </>
      )}

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="w-[min(480px,calc(100vw-28px))]">
          <DialogHeader><DialogTitle>Save report</DialogTitle><DialogDescription>Save this report setup in this browser for quick access later.</DialogDescription></DialogHeader>
          <Input aria-label="Report name" autoFocus value={reportName} onChange={(event) => setReportName(event.target.value)} placeholder="Report name" />
          <DialogFooter><Button variant="secondary" onClick={() => setSaveOpen(false)}>Cancel</Button><Button onClick={saveReport}>Save report</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(detailItem)} onOpenChange={(open) => !open && setDetailItem(null)}>
        <DialogContent className="w-[min(720px,calc(100vw-28px))]">
          <DialogHeader>
            <DialogTitle>{reportTab} · {detailItem?.name}</DialogTitle>
            <DialogDescription>{formatDateDMY(fromDate)} to {formatDateDMY(toDate)} · {detailEntries.length} time {detailEntries.length === 1 ? "entry" : "entries"}</DialogDescription>
          </DialogHeader>
          <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Person</TableHead><TableHead>Task</TableHead><TableHead className="text-right">Duration</TableHead></TableRow></TableHeader>
            <TableBody>{detailEntries.map((entry) => <TableRow key={entry.id}>
              <TableCell>{formatDateDMY(entry.day)}</TableCell><TableCell>{PEOPLE[entry.person] ?? entry.person}</TableCell><TableCell>{state.tasks.find((task) => task.id === entry.task)?.name ?? entry.task}</TableCell><TableCell className="text-right font-mono font-semibold text-[#4c2cc7]">{formatDecimalHours(entry.seconds)}</TableCell>
            </TableRow>)}</TableBody>
          </Table>
          <DialogFooter><Button variant="secondary" onClick={() => setDetailItem(null)}>Close</Button></DialogFooter>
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
