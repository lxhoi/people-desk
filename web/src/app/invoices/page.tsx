"use client";

import { CircleCheck, Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useState } from "react";
import { AppShell, HeaderUtilities, PAGE_HEADER_CLASS } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, RowActionsMenu } from "@/components/ui/dropdown-menu";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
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
import { AccessDenied } from "@/components/access-denied";
import { canAccess, isProjectInScope } from "@/lib/permissions";
import { useAppMutation, useAppState } from "@/lib/queries";
import type { Invoice } from "@/lib/types";
import { formatDateDMY, formatDecimalHours, uid } from "@/lib/utils";
import { DEMO_COMPANY } from "@/lib/demo-identity";

function formatInvoiceAmount(invoice: Pick<Invoice, "amount" | "currency">) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: invoice.currency,
    currencyDisplay: "code",
  }).format(invoice.amount);
}

function InvoicesContent() {
  const searchParams = useSearchParams();
  const { data: state } = useAppState();
  if (!canAccess(state.role, "invoices")) {
    return <AccessDenied message="Invoices are available to Managers and Admin / HR." />;
  }
  const initialProj = searchParams.get("project") || "";
  const initialFrom = searchParams.get("from") || "2026-11-01";
  const initialTo = searchParams.get("to") || "2026-12-31";
  return (
    <InvoicesInner
      key={`${initialProj}-${initialFrom}-${initialTo}`}
      initialProj={initialProj}
      initialFrom={initialFrom}
      initialTo={initialTo}
    />
  );
}

function InvoicesInner({
  initialProj,
  initialFrom,
  initialTo,
}: {
  initialProj: string;
  initialFrom: string;
  initialTo: string;
}) {
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();

  const [createOpen, setCreateOpen] = useState(Boolean(initialProj));
  const [projectId, setProject] = useState(initialProj);
  const availableProjects = state.projects.filter((item) => !item.deleted && isProjectInScope(state.role, item));
  const scopedProjectIds = new Set(availableProjects.map((item) => item.id));
  const visibleInvoices = state.invoices.filter((inv) => scopedProjectIds.has(inv.project));
  const selectedProject = availableProjects.find((item) => item.id === projectId) ?? availableProjects[0];
  const project = selectedProject?.id ?? "";
  const [fromDate, setFromDate] = useState(initialFrom);
  const [toDate, setToDate] = useState(initialTo);
  const [recipient, setRecipient] = useState("Northstar Labs");
  const [rate, setRate] = useState(65);
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [invoiceFeedback, setInvoiceFeedback] = useState<{
    message: string;
    badge: string;
  } | null>(null);

  const matchingEntries = state.entries.filter(
    (entry) => entry.project === project && entry.day >= fromDate && entry.day <= toDate,
  );

  const previewSeconds = matchingEntries.reduce((s, e) => s + e.seconds, 0);
  const previewAmount = Math.round((previewSeconds / 3600) * rate * 100) / 100;

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    const num = `INV-2026-${String(105 + state.invoices.length)}`;
    const newInv: Invoice = {
      id: `inv-${uid().slice(0, 8)}`,
      number: num,
      date: toDate,
      project,
      sender: DEMO_COMPANY.legalName,
      recipient,
      service: `${selectedProject.name} delivery (${formatDateDMY(fromDate)} to ${formatDateDMY(
        toDate
      )})`,
      seconds: previewSeconds,
      status: "Sent",
      currency: "USD",
      rate,
      amount: previewAmount,
    };
    await mutation.mutateAsync((draft) => {
      draft.invoices.unshift(newInv);
    });
    setCreateOpen(false);
    setViewingInvoice(newInv);
    notify(`Invoice ${num} generated.`);
  };

  const markPaid = async (inv: Invoice) => {
    await mutation.mutateAsync((draft) => {
      const target = draft.invoices.find((i) => i.id === inv.id);
      if (target) target.status = "Paid";
    });
    setInvoiceFeedback({
      message: `${inv.number} marked as paid (${formatInvoiceAmount(inv)}).`,
      badge: "STATUS: PAID",
    });
    notify("Invoice marked as Paid.");
  };

  const getWorkDetailLines = (inv: Invoice) => {
    const projectEntries = state.entries.filter((e) => e.project === inv.project).slice(0, 10);
    const lines = projectEntries.map((e) => {
      const t = state.tasks.find((x) => x.id === e.task)?.name ?? e.task;
      return `- ${formatDateDMY(e.day)} | ${t} | ${formatDecimalHours(e.seconds)}`;
    });
    const loggedSum = projectEntries.reduce((sum, e) => sum + e.seconds, 0);
    const remainder = inv.seconds - loggedSum;
    if (remainder > 0) {
      lines.push(`- Fixed retainer / logged delivery hours | ${formatDecimalHours(remainder)}`);
    } else if (!lines.length) {
      lines.push(`- Fixed retainer / logged delivery hours | ${formatDecimalHours(inv.seconds)}`);
    }
    return lines;
  };

  const buildInvoiceText = (inv: Invoice) => {
    const proj = state.projects.find((p) => p.id === inv.project);
    const taskLines = getWorkDetailLines(inv);
    return [
      `INVOICE ${inv.number}`,
      `Date: ${formatDateDMY(inv.date)}`,
      `From: ${inv.sender}`,
      `To: ${inv.recipient}`,
      `Project: ${proj?.name ?? inv.project}`,
      `Service: ${inv.service}`,
      "",
      "WORK DETAILS",
      ...taskLines,
      "",
      `Total hours: ${formatDecimalHours(inv.seconds)}`,
      `Rate: $${inv.rate}/hr`,
      `TOTAL AMOUNT DUE: $${inv.amount.toLocaleString()} ${inv.currency}`,
    ].join("\n");
  };

  return (
    <div className="grid gap-ds-lg">
      <header className={PAGE_HEADER_CLASS}>
        <div>
          <h1 className="text-ds-h3 font-ds-strong text-ds-text">Invoices</h1>
        </div>
        <div className="flex flex-wrap items-center gap-ds-sm">
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="size-ds-base" aria-hidden="true" />
          Create invoice
        </Button>
        <HeaderUtilities />
        </div>
      </header>

      {invoiceFeedback ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-ds-sm rounded-ds-xl border border-ds-success-border bg-ds-success-bg px-ds-base py-ds-sm text-ds-base text-ds-success-text-active"
        >
          <span className="font-semibold">{invoiceFeedback.message}</span>
          <div className="flex items-center gap-ds-xs">
            <Badge variant="success">{invoiceFeedback.badge}</Badge>
            <Button size="sm" variant="ghost" onClick={() => setInvoiceFeedback(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Client invoices</CardTitle>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Invoice</TableHead>
              <TableHead>Recipient</TableHead>
              <TableHead className="text-right">Hours</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableActionsHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleInvoices.map((inv) => (
              <TableRow key={inv.id}>
                <TableCell>
                  <button
                    type="button"
                    onClick={() => setViewingInvoice(inv)}
                    className="cursor-pointer font-semibold text-accent-hover hover:underline"
                  >
                    {inv.number}
                  </button>
                  <p className="text-ds-sm text-ds-text-secondary">{formatDateDMY(inv.date)}</p>
                </TableCell>
                <TableCell>{inv.recipient}</TableCell>
                <TableCell className="text-right tabular-nums whitespace-nowrap">{formatDecimalHours(inv.seconds)}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">
                  {formatInvoiceAmount(inv)}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={
                      inv.status === "Paid"
                        ? "success"
                        : inv.status === "Overdue"
                        ? "danger"
                        : "default"
                    }
                  >
                    {inv.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  {inv.status !== "Paid" && (
                    <RowActionsMenu label={`More actions for ${inv.number}`}>
                      <DropdownMenuItem icon={CircleCheck} onSelect={() => markPaid(inv)}>Mark paid</DropdownMenuItem>
                    </RowActionsMenu>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {/* Generate Invoice from Project & Date Range */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <form onSubmit={handleCreateInvoice} className="grid gap-ds-base">
            <DialogHeader>
              <DialogTitle>Prepare client invoice</DialogTitle>
              <DialogDescription>
                Select project and date range to calculate billable hours and amount due.
              </DialogDescription>
            </DialogHeader>
            <Field label="Project">
              <Select value={project} disabled={!selectedProject} onChange={(e) => setProject(e.target.value)}>
                {!selectedProject ? <option value="">No projects available</option> : null}
                {availableProjects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-ds-sm sm:grid-cols-2">
              <Field label="From date">
                <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
              </Field>
              <Field label="To date">
                <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
              </Field>
            </div>
            <div className="grid gap-ds-sm sm:grid-cols-2">
              <Field label="Client / Recipient">
                <Input
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  required
                />
              </Field>
              <Field label="Hourly rate (USD)">
                <Input
                  type="number"
                  value={rate}
                  onChange={(e) => setRate(Number(e.target.value) || 0)}
                  required
                />
              </Field>
            </div>
            <div className="rounded-ds-xl border border-ds-border-secondary bg-ds-fill-alter p-ds-base text-ds-base">
              <p>
                Matched entries: <strong>{matchingEntries.length}</strong> · Hours:{" "}
                <strong className="font-mono">{formatDecimalHours(previewSeconds)}</strong>
              </p>
              <p className="mt-ds-xxs font-bold text-ds-primary-text-active">
                Estimated total: ${previewAmount.toLocaleString()} USD
              </p>
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!selectedProject}>View invoice</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Fixed Invoice Template View */}
      <Dialog open={Boolean(viewingInvoice)} onOpenChange={(o) => !o && setViewingInvoice(null)}>
        <DialogContent className="w-[min(720px,calc(100vw-28px))]">
          {viewingInvoice ? (
            <>
              <DialogHeader>
                <DialogTitle>Invoice {viewingInvoice.number}</DialogTitle>
                <DialogDescription>
                  {viewingInvoice.sender} → {viewingInvoice.recipient} ·{" "}
                  {formatDateDMY(viewingInvoice.date)}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-ds-base rounded-ds-xl border border-ds-border-secondary bg-ds-fill-alter p-ds-base text-ds-base">
                <div className="flex flex-wrap justify-between gap-ds-xs">
                  <div>
                    <p className="text-ds-sm font-bold uppercase text-ds-text-secondary">Service</p>
                    <p className="font-semibold text-ds-text">{viewingInvoice.service}</p>
                    <p className="mt-ds-xxs text-ds-sm text-ds-text-secondary">
                      Hours: {formatDecimalHours(viewingInvoice.seconds)} · Rate: $
                      {viewingInvoice.rate}/hr · Status: {viewingInvoice.status}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-ds-sm font-bold uppercase text-ds-text-secondary">Total amount due</p>
                    <p className="text-ds-xl font-bold text-ds-primary-text-active">
                      {formatInvoiceAmount(viewingInvoice)}
                    </p>
                  </div>
                </div>
              </div>
              <div className="grid gap-ds-xs rounded-ds-xl border border-ds-border bg-white p-ds-base">
                <p className="text-ds-sm font-bold uppercase text-ds-text-secondary">WORK DETAILS</p>
                {getWorkDetailLines(viewingInvoice).map((line) => (
                  <p key={line} className="font-mono text-ds-sm text-ds-text">
                    {line}
                  </p>
                ))}
              </div>
              <DialogFooter>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setInvoiceFeedback({
                      message: `Invoice ${viewingInvoice.number} sent by email to ${viewingInvoice.recipient}.`,
                      badge: "EMAIL SENT",
                    });
                    notify(`Invoice ${viewingInvoice.number} sent by email.`);
                  }}
                >
                  Send by email
                </Button>
                <Button variant="secondary" onClick={() => window.print()}>
                  Print
                </Button>
                <Button asChild variant="secondary">
                  <a
                    download={`${viewingInvoice.number}.txt`}
                    href={`data:text/plain;charset=utf-8,${encodeURIComponent(
                      buildInvoiceText(viewingInvoice)
                    )}`}
                  >
                    Download
                  </a>
                </Button>
                <Button onClick={() => setViewingInvoice(null)}>Close</Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <AppShell>
      <Suspense fallback={<PageLoadingSkeleton label="Loading invoices..." />}>
        <InvoicesContent />
      </Suspense>
    </AppShell>
  );
}
