import type { Metadata } from "next";
import Link from "next/link";
import { CareerDetailClient } from "@/components/careers/career-detail-client";
import { SEED_JOBS } from "@/lib/seed";
import { DEMO_COMPANY } from "@/lib/demo-identity";

export function generateStaticParams() {
  return SEED_JOBS.filter((j) => j.status === "published").map((job) => ({
    id: job.id,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const job = SEED_JOBS.find((j) => j.id === id && j.status === "published");
  if (!job) {
    return { title: `Open Role · ${DEMO_COMPANY.name} Careers` };
  }
  return {
    title: `${job.title} (${job.department}) · ${DEMO_COMPANY.name} Careers`,
    description: job.description,
  };
}

export default async function CareerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const seedJob = SEED_JOBS.find((j) => j.id === id) ?? null;

  return (
    <div className="min-h-screen bg-ds-fill-alter">
      <header className="border-b border-ds-border bg-ds-bg-container">
        <div className="mx-auto flex max-w-ds-screen-lg items-center justify-between px-ds-lg py-ds-base">
          <Link href="/careers" className="text-ds-base font-ds-strong text-ds-primary-text-active hover:underline">
            ← All open roles
          </Link>
          <Link
            href="/"
            className="rounded-ds-lg border border-ds-border px-ds-sm py-ds-xs text-ds-base font-ds-strong text-ds-text hover:bg-ds-primary-bg"
          >
            Back to Workspace
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-ds-screen-lg px-ds-lg py-ds-xxl">
        <CareerDetailClient jobId={id} initialJob={seedJob} />
      </main>
    </div>
  );
}
