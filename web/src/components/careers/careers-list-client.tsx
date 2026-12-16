"use client";

import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { useAppState } from "@/lib/queries";
import type { Job } from "@/lib/types";

export function CareersListClient({ initialJobs }: { initialJobs: Job[] }) {
  const { data: state } = useAppState();
  const jobs = (state?.hiring.jobs ?? initialJobs).filter((j) => j.status === "published");

  return (
    <div className="grid gap-ds-base sm:grid-cols-2">
      {jobs.length ? (
        jobs.map((job) => (
          <Card key={job.id} className="transition-colors hover:border-ds-primary-border">
            <CardContent className="flex h-full flex-col justify-between p-ds-lg">
              <div>
                <h2 className="text-ds-lg font-ds-strong text-ds-text">{job.title}</h2>
                <p className="mt-ds-xxs text-ds-sm font-normal text-ds-text-secondary">
                  {[job.department, job.location, job.employmentType].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-ds-sm line-clamp-3 text-ds-base text-ds-text-secondary">{job.description}</p>
              </div>
              <div className="mt-ds-md flex items-center justify-between border-t border-ds-border pt-ds-base">
                <span className="text-ds-sm font-normal text-ds-text-secondary">
                  {job.stages.length} hiring stages
                </span>
                <Link
                  href={`/careers/${job.id}`}
                  className="text-ds-base font-ds-strong text-ds-primary-text-active hover:underline"
                >
                  View job & apply →
                </Link>
              </div>
            </CardContent>
          </Card>
        ))
      ) : (
        <Card className="sm:col-span-2">
          <CardContent className="p-ds-xl text-center text-ds-base text-ds-text-secondary">
            No published roles at the moment.
          </CardContent>
        </Card>
      )}
    </div>
  );
}
