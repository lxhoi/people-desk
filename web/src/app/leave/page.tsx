"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { PageLoadingSkeleton } from "@/components/ui/page-skeleton";
import { matchesFilters, SavedFilterBar, type FilterClause, type FilterField } from "@/components/ui/saved-filter-bar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAppMutation, useAppState } from "@/lib/queries";
import { leaveRequestSchema } from "@/lib/schemas";
import { PEOPLE } from "@/lib/seed";
import { localDayKey } from "@/lib/timesheet";
import { formatDateDMY, uid } from "@/lib/utils";

const LEAVE_FILTER_FIELDS: FilterField[] = [
  { id: "person", label: "Employee", type: "text", operators: ["contains", "does not contain", "equals", "is not"] },
  { id: "status", label: "Request status", type: "select", options: ["Pending", "Approved", "Rejected"] },
  { id: "type", label: "Leave type", type: "select", options: ["Annual leave", "Sick leave", "Personal leave"] },
  { id: "from", label: "Start date", type: "date", operators: ["equals", "is after", "is before"] },
];

function LeaveContent() {
  const searchParams = useSearchParams();
  const requestedDay = searchParams.get("day");
  const dayParam = requestedDay && localDayKey(new Date(`${requestedDay}T12:00:00`)) === requestedDay
    ? requestedDay : null;
  return <LeaveInner key={dayParam ?? "default"} dayParam={dayParam} />;
}

function LeaveInner({ dayParam }: { dayParam: string | null }) {
  const requestedDay = dayParam ?? localDayKey();
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();
  const [open, setOpen] = useState(Boolean(dayParam));
  const [leaveFilters, setLeaveFilters] = useState<FilterClause[]>([]);

  const form = useForm<z.infer<typeof leaveRequestSchema>>({
    resolver: zodResolver(leaveRequestSchema),
    defaultValues: {
      from: requestedDay,
      to: requestedDay,
      type: "Annual leave",
      notes: "",
    },
  });

  const onSubmit = async (values: z.infer<typeof leaveRequestSchema>) => {
    await mutation.mutateAsync((draft) => {
      draft.leave.unshift({
        id: `leave-${uid().slice(0, 8)}`,
        person: "linh",
        from: values.from,
        to: values.to,
        type: values.type,
        status: "Pending",
        notes: values.notes,
      });
    });
    notify("Leave request submitted.");
    setOpen(false);
    form.reset({
      from: requestedDay,
      to: requestedDay,
      type: "Annual leave",
      notes: "",
    });
  };

  const handleDecision = async (id: string, status: "Approved" | "Rejected") => {
    await mutation.mutateAsync((draft) => {
      const item = draft.leave.find((l) => l.id === id);
      if (item) item.status = status;
    });
    notify(`Leave request ${status.toLowerCase()}.`);
  };

  const canApprove = state.role === "admin" || state.role === "manager";
  const visibleRequests = canApprove
    ? state.leave
    : state.leave.filter((l) => l.person === "linh");
  const filteredRequests = visibleRequests
    .map((item) => ({ ...item, person: PEOPLE[item.person] ?? item.person }))
    .filter((item) => matchesFilters(item, leaveFilters, LEAVE_FILTER_FIELDS));

  const pendingCount = filteredRequests.filter((request) => request.status === "Pending").length;

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Leave requests</h1>
        </div>
        <Button onClick={() => setOpen(true)}>Request time off</Button>
      </header>

      <SavedFilterBar scope="leave" fields={LEAVE_FILTER_FIELDS} clauses={leaveFilters} onClausesChange={setLeaveFilters} onUndoClear={setLeaveFilters} canSeeShared={canApprove} compact />
      <Card>
        <CardHeader>
          <CardTitle>{canApprove ? "Team requests" : "My requests"}</CardTitle>
          {pendingCount > 0 && <span className="text-sm font-medium tabular-nums text-amber-800">{pendingCount} pending</span>}
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Dates</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Notes</TableHead>
              <TableHead>Status</TableHead>
              {canApprove ? <TableHead className="text-right">Action</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRequests.length ? filteredRequests.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-semibold">
                  {PEOPLE[item.person] ?? item.person}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {item.from === item.to
                    ? formatDateDMY(item.from)
                    : `${formatDateDMY(item.from)} – ${formatDateDMY(item.to)}`}
                </TableCell>
                <TableCell>{item.type}</TableCell>
                <TableCell className="text-xs text-[#625878]">{item.notes}</TableCell>
                <TableCell>
                  <Badge
                    variant={
                      item.status === "Approved"
                        ? "success"
                        : item.status === "Rejected"
                        ? "danger"
                        : "warning"
                    }
                  >
                    {item.status}
                  </Badge>
                </TableCell>
                {canApprove ? (
                  <TableCell className="text-right">
                    {item.status === "Pending" ? (
                      <div className="inline-flex gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleDecision(item.id, "Approved")}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleDecision(item.id, "Rejected")}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-[#8b81a3]">—</span>
                    )}
                  </TableCell>
                ) : null}
              </TableRow>
            )) : (
              <TableRow>
                <TableCell colSpan={canApprove ? 6 : 5} className="py-10 text-center">
                  <p className="text-sm text-muted">
                    {leaveFilters.length ? "No leave requests match these filters." : "No leave requests yet."}
                  </p>
                  {leaveFilters.length > 0 && (
                    <Button variant="secondary" size="sm" className="mt-3" onClick={() => setLeaveFilters([])}>Clear filters</Button>
                  )}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-3.5" noValidate>
            <DialogHeader>
              <DialogTitle>Request time off</DialogTitle>
              <DialogDescription>
                {dayParam ? "The dates are prefilled from Time tracking." : "Choose the dates and leave type for your request."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="From date" error={form.formState.errors.from?.message}>
                <Input
                  type="date"
                  invalid={Boolean(form.formState.errors.from)}
                  {...form.register("from")}
                />
              </Field>
              <Field label="To date" error={form.formState.errors.to?.message}>
                <Input
                  type="date"
                  invalid={Boolean(form.formState.errors.to)}
                  {...form.register("to")}
                />
              </Field>
            </div>
            <Field label="Leave type">
              <Select {...form.register("type")}>
                <option value="Annual leave">Annual leave</option>
                <option value="Sick leave">Sick leave</option>
                <option value="Personal leave">Personal leave</option>
              </Select>
            </Field>
            <Field label="Reason / notes" error={form.formState.errors.notes?.message}>
              <Textarea
                rows={3}
                invalid={Boolean(form.formState.errors.notes)}
                {...form.register("notes")}
              />
            </Field>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Submit request</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function LeavePage() {
  return (
    <AppShell>
      <Suspense fallback={<PageLoadingSkeleton label="Loading leave requests..." />}>
        <LeaveContent />
      </Suspense>
    </AppShell>
  );
}
