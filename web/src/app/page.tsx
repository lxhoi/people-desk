"use client";

import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAppState } from "@/lib/queries";
import { OUTCOME_LABELS } from "@/lib/seed";
import { CURRENT_USER_ID, isInterviewer, isProjectInScope } from "@/lib/permissions";
import { formatDecimalHours } from "@/lib/utils";

export default function OverviewPage() {
  const { data: state } = useAppState();
  const role = state.role;
  const activeProjects = state.projects.filter((p) => !p.deleted && isProjectInScope(role, p));
  const projectIds = new Set(activeProjects.map((p) => p.id));
  const openTasks = state.tasks.filter(
    (t) => !t.deleted && t.status === "open" && projectIds.has(t.project) && (role !== "employee" || t.owner === CURRENT_USER_ID)
  );
  const publishedJobs = state.hiring.jobs.filter((j) => j.status === "published");
  const loggedEntries = state.entries.filter((e) =>
    role === "employee" ? e.person === CURRENT_USER_ID : role === "manager" ? projectIds.has(e.project) : true
  );
  const totalLoggedSeconds = loggedEntries.reduce((sum, e) => sum + e.seconds, 0);
  const myInterviews = state.hiring.applications.filter(
    (candidate) => candidate.outcome === "active" && isInterviewer(candidate.interviews[candidate.stage]?.interviewer)
  );

  const metrics = [
    ...(role === "admin"
      ? [
          { label: "Published jobs", value: publishedJobs.length, href: "/hiring" },
          { label: "Active candidates", value: state.hiring.applications.filter((candidate) => candidate.outcome === "active").length, href: "/hiring/pipeline" },
        ]
      : role === "manager"
        ? [{ label: "My interviews", value: myInterviews.length, href: "/hiring" }]
        : []),
    { label: role === "employee" ? "My open tasks" : "Open tasks", value: openTasks.length, href: "/projects", detail: `${activeProjects.length} ${role === "admin" ? "active" : "assigned"} projects` },
    { label: role === "employee" ? "My logged hours" : role === "manager" ? "Team logged hours" : "Logged hours", value: formatDecimalHours(totalLoggedSeconds), href: "/reports", detail: "All time" },
  ];
  const recentCandidates = role === "admin"
    ? [...state.hiring.applications].sort((left, right) => right.created.localeCompare(left.created)).slice(0, 5)
    : role === "manager" ? myInterviews.slice(0, 5) : [];
  const candidateHref = (item: (typeof recentCandidates)[number]) =>
    role === "admin"
      ? { pathname: "/hiring/pipeline", query: { job: item.job, candidate: item.id } }
      : { pathname: "/hiring", query: { candidate: item.id } };

  return (
    <AppShell>
      <div className="grid gap-ds-lg">
        <header className="flex flex-wrap items-center justify-between gap-ds-sm">
          <h1 className="text-ds-h2 font-semibold tracking-tight text-foreground">Overview</h1>
          <Button asChild><Link href="/time">Track time</Link></Button>
        </header>

        <Card>
          <dl aria-label="Workspace metrics" className={`grid gap-px overflow-hidden rounded-ds-xl bg-line sm:grid-cols-2 ${metrics.length === 4 ? "lg:grid-cols-4" : metrics.length === 3 ? "lg:grid-cols-3" : ""}`}>
            {metrics.map(({ label, value, href, detail }) => (
              <div key={label} className="bg-surface p-ds-base">
                <dt>
                  <Link href={href} className="text-ds-base text-muted hover:text-accent-hover hover:underline">{label}</Link>
                </dt>
                <dd className="mt-ds-xxs text-ds-h2 font-semibold tabular-nums text-foreground">{value}</dd>
                {detail && <dd className="mt-ds-xxs text-ds-sm text-muted">{detail}</dd>}
              </div>
            ))}
          </dl>
        </Card>

        {role !== "employee" ? (
        <Card>
          <CardHeader>
            <CardTitle>{role === "admin" ? "Recent candidates" : "My interviews"}</CardTitle>
            <Button asChild variant="secondary" size="sm">
              <Link href={role === "admin" ? "/hiring/pipeline" : "/hiring"}>{role === "admin" ? "All candidates" : "Open Hiring"}</Link>
            </Button>
          </CardHeader>
          <CardContent className="divide-y divide-line border-t border-line p-0">
            {recentCandidates.map((item) => {
              const job = state.hiring.jobs.find((j) => j.id === item.job);
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-ds-sm px-ds-md py-ds-sm"
                >
                  <div>
                    <Link
                      href={candidateHref(item)}
                      className="font-medium text-foreground hover:text-accent-hover hover:underline"
                    >
                      {item.name}
                    </Link>
                    <p className="text-ds-sm text-muted">
                      {job?.title ?? item.job} · {item.stages[item.stage]?.name}
                    </p>
                  </div>
                  <Badge
                    variant={
                      item.outcome === "hired"
                        ? "success"
                        : item.outcome === "rejected"
                        ? "danger"
                        : "default"
                    }
                  >
                    {OUTCOME_LABELS[item.outcome]}
                  </Badge>
                </div>
              );
            })}
            {!recentCandidates.length && <p className="px-ds-md py-ds-base text-ds-base text-muted">{role === "admin" ? "No candidates yet." : "No interviews assigned to you."}</p>}
          </CardContent>
        </Card>
        ) : null}
      </div>
    </AppShell>
  );
}
