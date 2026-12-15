import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { CandidateWorkflow } from "@/components/hiring/candidate-workflow";

export default function PipelinePage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-ds-lg text-ds-base text-ds-text-secondary">Loading workflow...</div>}>
        <CandidateWorkflow />
      </Suspense>
    </AppShell>
  );
}
