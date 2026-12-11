"use client";

import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { useAppState } from "@/lib/queries";
import type { Job } from "@/lib/types";

export function CareersListClient({ initialJobs }: { initialJobs: Job[] }) {
  const { data: state } = useAppState();
  const jobs = (state?.hiring.jobs ?? initialJobs).filter((j) => j.status === "published");

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {jobs.length ? (
        jobs.map((job) => (
          <Card key={job.id} className="transition-colors hover:border-accent/40">
            <CardContent className="flex h-full flex-col justify-between p-6">
              <div>
                <h2 className="text-lg font-semibold text-foreground">{job.title}</h2>
                <p className="mt-1 text-xs font-medium text-muted">
                  {[job.department, job.location, job.employmentType].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-3 line-clamp-3 text-sm text-muted">{job.description}</p>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
                <span className="text-xs font-medium text-muted">
                  {job.stages.length} hiring stages
                </span>
                <Link
                  href={`/careers/${job.id}`}
                  className="text-sm font-semibold text-accent-hover hover:underline"
                >
                  View job & apply →
                </Link>
              </div>
            </CardContent>
          </Card>
        ))
      ) : (
        <Card className="sm:col-span-2">
          <CardContent className="p-8 text-center text-sm text-muted">
            No published roles at the moment.
          </CardContent>
        </Card>
      )}
    </div>
  );
}
