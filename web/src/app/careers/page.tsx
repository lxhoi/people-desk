import type { Metadata } from "next";
import Link from "next/link";
import { CareersListClient } from "@/components/careers/careers-list-client";
import { SEED_JOBS } from "@/lib/seed";
import { DEMO_COMPANY } from "@/lib/demo-identity";

export const metadata: Metadata = {
  title: `Careers at ${DEMO_COMPANY.name} · peopleDesk`,
  description:
    `Explore open roles across Design, Engineering, People Operations, and Marketing at ${DEMO_COMPANY.name}.`,
};

export default function CareersPage() {
  const publishedJobs = SEED_JOBS.filter((job) => job.status === "published");

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DEMO_COMPANY.logo} alt="" width={36} height={36} className="size-9 rounded-xl" />
            <p className="text-sm font-semibold text-foreground">{DEMO_COMPANY.name} Careers</p>
          </div>
          <Link
            href="/"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            Back to Workspace
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <header className="mb-6">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Open roles at {DEMO_COMPANY.name}</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Join us in Ho Chi Minh City or work remotely in Vietnam.
          </p>
        </header>

        <CareersListClient initialJobs={publishedJobs} />
      </main>
    </div>
  );
}
