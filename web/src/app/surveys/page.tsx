import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { WorkspaceLink } from "@/components/demo-role";
import { DEMO_COMPANY } from "@/lib/demo-identity";

export const metadata: Metadata = {
  title: `Surveys & feedback · ${DEMO_COMPANY.name}`,
  description: "Surveys and feedback forms you were invited to.",
};

/**
 * Landing page for the Survey respondent role. Surveys and feedback forms are not built yet,
 * so this is a placeholder: a respondent sees only this page.
 */
export default function SurveysPage() {
  return (
    <div className="min-h-screen bg-ds-fill-quaternary">
      <header className="border-b border-ds-border bg-ds-bg-container">
        <div className="mx-auto flex max-w-ds-screen-lg items-center justify-between px-ds-lg py-ds-base">
          <div className="flex items-center gap-ds-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DEMO_COMPANY.logo} alt="" width={36} height={36} className="size-ds-control-lg rounded-ds-xl" />
            <p className="text-ds-base font-ds-strong text-ds-text">{DEMO_COMPANY.name} Surveys</p>
          </div>
          <WorkspaceLink className="rounded-ds-lg px-ds-sm py-ds-xs text-ds-base font-normal text-ds-text-secondary hover:bg-ds-bg-text-hover hover:text-ds-text focus-visible:outline-2 focus-visible:outline-ds-primary" />
        </div>
      </header>

      <main className="mx-auto max-w-ds-screen-lg px-ds-lg py-ds-xxl">
        <header className="mb-ds-lg">
          <h1 className="text-ds-h2 font-ds-strong text-ds-text">My surveys</h1>
          <p className="mt-ds-xs text-ds-base text-ds-text-secondary">Surveys and feedback forms you were invited to answer.</p>
        </header>
        <Card>
          <CardContent className="grid justify-items-center gap-ds-xs p-ds-xl text-center">
            <ClipboardList className="size-ds-xl text-ds-text-tertiary" aria-hidden="true" />
            <h2 className="text-ds-lg font-ds-strong text-ds-text">No surveys yet</h2>
            <p className="max-w-ds-screen-xs text-ds-base text-ds-text-secondary">
              When {DEMO_COMPANY.name} sends you a survey or a feedback form, it will appear here.
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
