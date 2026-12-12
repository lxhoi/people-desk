import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { CandidateWorkflow } from "@/components/hiring/candidate-workflow";

export default function PipelinePage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-6 text-sm text-[#625878]">Loading workflow...</div>}>
        <CandidateWorkflow />
      </Suspense>
    </AppShell>
  );
}
