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
        <CardContent className="p-8 text-center">
          <h1 className="text-xl font-bold text-ds-text">Role unavailable</h1>
          <p className="mt-2 text-sm text-ds-text-secondary">
            This job description is not currently published.
          </p>
          <Link
            href="/careers"
            className="mt-4 inline-block text-sm font-semibold text-ds-primary hover:underline"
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
      <CardContent className="p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ds-border-secondary pb-6">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Badge>{job.department}</Badge>
              <span className="text-sm text-ds-text-secondary">{job.location} · Full-time</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-ds-text">{job.title}</h1>
            <p className="mt-2 text-sm font-semibold text-ds-primary-text-active">
              Compensation: {details.salary}
            </p>
          </div>
          <ApplyDialog job={job} />
        </div>

        <div className="mt-6 grid gap-6 text-sm leading-relaxed text-ds-text">
          <section>
            <h2 className="mb-2 text-base font-bold">About the role</h2>
            <p className="text-ds-text-secondary">{job.description}</p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold">What you’ll do</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-ds-text-secondary">
              {details.duties.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold">What you bring</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-ds-text-secondary">
              {details.requirements.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold">Nice to have</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-ds-text-secondary">
              {details.nice.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold">Hiring process</h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-ds-text-secondary">
              {job.stages.map((stage) => (
                <li key={stage.id}>
                  <span className="font-semibold text-ds-text">{stage.name}</span> —{" "}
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
