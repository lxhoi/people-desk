"use client";

import { RotateCcw } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { RoleSelect } from "@/components/demo-role";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/input";
import { DEMO_COMPANY, DEMO_USER } from "@/lib/demo-identity";
import { useResetAppState } from "@/lib/queries";

/** One read-only line of a settings card: label on the left, value on the right. */
function SettingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-ds-xs border-t border-ds-border-secondary py-ds-sm first:border-t-0">
      <span className="text-ds-base text-ds-text-secondary">{label}</span>
      <span className="text-ds-base font-ds-strong text-ds-text">{value}</span>
    </div>
  );
}

function SettingsContent() {
  const resetMutation = useResetAppState();
  const { notify } = useToast();

  const handleReset = async () => {
    await resetMutation.mutateAsync();
    notify("Demo data reset to initial state.");
  };

  return (
    <div className="grid gap-ds-lg lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
        </CardHeader>
        <CardContent className="grid">
          <div className="flex items-center gap-ds-sm pb-ds-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DEMO_USER.avatar} alt="" width={48} height={48} className="size-ds-control-lg rounded-ds-full" />
            <div className="min-w-0">
              <p className="truncate text-ds-lg font-ds-strong text-ds-text">{DEMO_USER.fullName}</p>
              <p className="text-ds-base text-ds-text-secondary">{DEMO_USER.title}</p>
            </div>
          </div>
          <SettingRow label="Display name" value={DEMO_USER.name} />
          <SettingRow label="Job title" value={DEMO_USER.title} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Workspace</CardTitle>
        </CardHeader>
        <CardContent className="grid">
          <SettingRow label="Workspace name" value={DEMO_COMPANY.name} />
          <SettingRow label="Legal name" value={DEMO_COMPANY.legalName} />
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Demo</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-ds-base">
          <div className="max-w-ds-list-content">
            <Field label="View as role">
              <RoleSelect />
            </Field>
          </div>
          <div>
            <Button type="button" variant="secondary" onClick={handleReset} disabled={resetMutation.isPending}>
              <RotateCcw className="size-ds-base" aria-hidden="true" />
              Reset sample data
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AppShell>
      <SettingsContent />
    </AppShell>
  );
}
