"use client";

import Link from "next/link";
import { ApplyDialog } from "@/components/careers/apply-dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useAppState } from "@/lib/queries";
import { getJobDetails } from "@/lib/seed";
import type { Job } from "@/lib/types";

export function CareerDetailClient({
  jobId,
  initialJob,
}: {
  jobId: string;
  initialJob: Job | null;
}) {
  const { data: state } = useAppState();
  const job = state?.hiring.jobs.find((j) => j.id === jobId) ?? initialJob;

  if (!job || job.status !== "published") {
    return (
      <Card>
        <CardContent className="p-ds-xl text-center">
          <h1 className="text-ds-xl font-ds-strong text-ds-text">Role unavailable</h1>
          <p className="mt-ds-xs text-ds-base text-ds-text-secondary">
            This job description is not currently published.
          </p>
          <Link
            href="/careers"
            className="mt-ds-base inline-block text-ds-base font-ds-strong text-ds-primary-text-active hover:underline"
          >
            ← Back to all open roles
          </Link>
        </CardContent>
      </Card>
    );
  }

  const details = getJobDetails(job);

  return (
    <Card>
      <CardContent className="p-ds-xl">
        <div className="flex flex-wrap items-start justify-between gap-ds-base border-b border-ds-border-secondary pb-ds-lg">
          <div>
            <div className="mb-ds-xs flex items-center gap-ds-xs">
              <Badge>{job.department}</Badge>
              <span className="text-ds-base text-ds-text-secondary">{job.location} · Full-time</span>
            </div>
            <h1 className="text-ds-h2 font-ds-strong text-ds-text">{job.title}</h1>
            <p className="mt-ds-xs text-ds-base font-ds-strong text-ds-primary-text-active">
              Compensation: {details.salary}
            </p>
          </div>
          <ApplyDialog job={job} />
        </div>

        <div className="mt-ds-lg grid gap-ds-lg text-ds-base text-ds-text">
          <section>
            <h2 className="mb-ds-xs text-ds-lg font-ds-strong">About the role</h2>
            <p className="text-ds-text-secondary">{job.description}</p>
          </section>

          <section>
            <h2 className="mb-ds-xs text-ds-lg font-ds-strong">What you’ll do</h2>
            <ul className="list-disc space-y-ds-xs pl-ds-md text-ds-text-secondary">
              {details.duties.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="mb-ds-xs text-ds-lg font-ds-strong">What you bring</h2>
            <ul className="list-disc space-y-ds-xs pl-ds-md text-ds-text-secondary">
              {details.requirements.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="mb-ds-xs text-ds-lg font-ds-strong">Nice to have</h2>
            <ul className="list-disc space-y-ds-xs pl-ds-md text-ds-text-secondary">
              {details.nice.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="mb-ds-xs text-ds-lg font-ds-strong">Hiring process</h2>
            <ol className="list-decimal space-y-ds-xs pl-ds-md text-ds-text-secondary">
              {job.stages.map((stage) => (
                <li key={stage.id}>
                  <span className="font-ds-strong text-ds-text">{stage.name}</span> —{" "}
                  {stage.criteria}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </CardContent>
    </Card>
  );
}
