"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck, CircleX, Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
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
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { PageLoadingSkeleton } from "@/components/ui/page-skeleton";
import { matchesFilters, SavedFilterBar, type FilterClause, type FilterField } from "@/components/ui/saved-filter-bar";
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
import { leaveRequestSchema } from "@/lib/schemas";
import { PEOPLE, personAvatar } from "@/lib/seed";
import { Avatar } from "@/components/ui/avatar";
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
    .map((item) => ({ ...item, personId: item.person, person: PEOPLE[item.person] ?? item.person }))
    .filter((item) => matchesFilters(item, leaveFilters, LEAVE_FILTER_FIELDS));

  const pendingCount = filteredRequests.filter((request) => request.status === "Pending").length;

  return (
    <div className="grid gap-ds-base">
      <header className={PAGE_HEADER_CLASS}>
        <div>
          <h1 className="text-ds-h3 font-ds-strong text-ds-text">Leave requests</h1>
        </div>
        <div className="flex flex-wrap items-center gap-ds-sm">
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-ds-base" aria-hidden="true" />
            Request time off
          </Button>
          <HeaderUtilities />
        </div>
      </header>

      <SavedFilterBar scope="leave" fields={LEAVE_FILTER_FIELDS} clauses={leaveFilters} onClausesChange={setLeaveFilters} onUndoClear={setLeaveFilters} canSeeShared={canApprove} compact />
      <Card>
        <CardHeader>
          <CardTitle>{canApprove ? "Team requests" : "My requests"}</CardTitle>
          {pendingCount > 0 && <span className="text-ds-base font-medium tabular-nums text-amber-800">{pendingCount} pending</span>}
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Dates</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Notes</TableHead>
              <TableHead>Status</TableHead>
              {canApprove ? <TableActionsHead /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRequests.length ? filteredRequests.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-semibold">
                  <span className="flex items-center gap-ds-xs">
                    <Avatar name={PEOPLE[item.person] ?? item.person} src={personAvatar(item.personId)} size="sm" decorative />
                    {PEOPLE[item.person] ?? item.person}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {item.from === item.to
                    ? formatDateDMY(item.from)
                    : `${formatDateDMY(item.from)} – ${formatDateDMY(item.to)}`}
                </TableCell>
                <TableCell>{item.type}</TableCell>
                <TableCell className="text-ds-sm text-ds-text-secondary">{item.notes}</TableCell>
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
                      <RowActionsMenu label={`More actions for ${PEOPLE[item.person] ?? item.person} on ${formatDateDMY(item.from)}`}>
                        <DropdownMenuItem icon={CircleCheck} onSelect={() => handleDecision(item.id, "Approved")}>Approve</DropdownMenuItem>
                        <DropdownMenuItem icon={CircleX} destructive onSelect={() => handleDecision(item.id, "Rejected")}>Reject</DropdownMenuItem>
                      </RowActionsMenu>
                    ) : null}
                  </TableCell>
                ) : null}
              </TableRow>
            )) : (
              <TableRow>
                <TableCell colSpan={canApprove ? 6 : 5} className="py-ds-xxl text-center">
                  <p className="text-ds-base text-muted">
                    {leaveFilters.length ? "No leave requests match these filters." : "No leave requests yet."}
                  </p>
                  {leaveFilters.length > 0 && (
                    <Button variant="secondary" size="sm" className="mt-ds-sm" onClick={() => setLeaveFilters([])}>Clear filters</Button>
                  )}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-ds-base" noValidate>
            <DialogHeader>
              <DialogTitle>Request time off</DialogTitle>
              <DialogDescription>
                {dayParam ? "The dates are prefilled from Time tracking." : "Choose the dates and leave type for your request."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-ds-sm sm:grid-cols-2">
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
                maxLength={500}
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
