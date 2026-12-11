"use client";

import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAppState } from "@/lib/queries";
import { OUTCOME_LABELS } from "@/lib/seed";
import { formatDecimalHours } from "@/lib/utils";

export default function OverviewPage() {
  const { data: state } = useAppState();
  const activeProjects = state.projects.filter((p) => !p.deleted);
  const openTasks = state.tasks.filter((t) => !t.deleted && t.status === "open");
  const publishedJobs = state.hiring.jobs.filter((j) => j.status === "published");
  const totalLoggedSeconds = state.entries.reduce((sum, e) => sum + e.seconds, 0);

  const metrics = [
    { label: "Published jobs", value: publishedJobs.length, href: "/hiring" },
    { label: "Active candidates", value: state.hiring.applications.filter((candidate) => candidate.outcome === "active").length, href: "/hiring/pipeline" },
    { label: "Open tasks", value: openTasks.length, href: "/projects", detail: `${activeProjects.length} active projects` },
    { label: "Logged hours", value: formatDecimalHours(totalLoggedSeconds), href: "/reports", detail: "All time" },
  ];
  const recentCandidates = [...state.hiring.applications]
    .sort((left, right) => right.created.localeCompare(left.created))
    .slice(0, 5);

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Overview</h1>
          <Button asChild><Link href="/time">Track time</Link></Button>
        </header>

        <Card>
          <dl aria-label="Workspace metrics" className="grid gap-px overflow-hidden rounded-xl bg-line sm:grid-cols-2 lg:grid-cols-4">
            {metrics.map(({ label, value, href, detail }) => (
              <div key={label} className="bg-surface p-4">
                <dt>
                  <Link href={href} className="text-sm text-muted hover:text-accent-hover hover:underline">{label}</Link>
                </dt>
                <dd className="mt-1 text-[28px] font-semibold tabular-nums text-foreground">{value}</dd>
                {detail && <dd className="mt-1 text-xs text-muted">{detail}</dd>}
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent candidates</CardTitle>
            <Button asChild variant="secondary" size="sm">
              <Link href="/hiring/pipeline">All candidates</Link>
            </Button>
          </CardHeader>
          <CardContent className="divide-y divide-line border-t border-line p-0">
            {recentCandidates.map((item) => {
              const job = state.hiring.jobs.find((j) => j.id === item.job);
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                >
                  <div>
                    <Link
                      href={{ pathname: "/hiring/pipeline", query: { job: item.job, candidate: item.id } }}
                      className="font-medium text-foreground hover:text-accent-hover hover:underline"
                    >
                      {item.name}
                    </Link>
                    <p className="text-xs text-muted">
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
            {!recentCandidates.length && <p className="px-5 py-4 text-sm text-muted">No candidates yet.</p>}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
