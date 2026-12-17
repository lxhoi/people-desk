"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { useAppMutation, useAppState } from "@/lib/queries";
import { homeFor, isWorkspaceRole, ROLE_OPTIONS, roleLabel } from "@/lib/permissions";
import type { Role } from "@/lib/types";

/** Switches the demo role. Moving into or out of an external role (Candidate, Survey respondent) also opens that role's landing page. */
export function useSwitchRole() {
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const router = useRouter();
  const { notify } = useToast();
  return (role: Role) => {
    const previous = state.role;
    mutation.mutate((draft) => {
      draft.role = role;
    });
    notify(`Switched demo role to ${roleLabel(role)}`);
    if (!isWorkspaceRole(role) || !isWorkspaceRole(previous)) router.push(homeFor(role));
  };
}

/** The "View as role" select, listing every role in the role table. */
export function RoleSelect({ id, className }: { id?: string; className?: string }) {
  const { data: state } = useAppState();
  const switchRole = useSwitchRole();
  return (
    <Select id={id} aria-label="View as role" className={className} value={state.role} onChange={(event) => switchRole(event.target.value as Role)}>
      {ROLE_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </Select>
  );
}

/** Demo-only bar on pages outside the workspace, so an external role can switch back. Hidden for workspace roles. */
export function ExternalRoleBar() {
  const { data: state } = useAppState();
  if (isWorkspaceRole(state.role)) return null;
  return (
    <div className="fixed bottom-ds-base right-ds-base z-40 flex items-center gap-ds-sm rounded-ds-xl border border-ds-border bg-ds-bg-container py-ds-xs pl-ds-base pr-ds-xs shadow-ds-secondary">
      <span className="text-ds-sm text-ds-text-secondary">Demo · viewing as</span>
      <RoleSelect className="w-auto" />
    </div>
  );
}

/** "Back to Workspace" for workspace roles only; external roles have no workspace to go back to. */
export function WorkspaceLink({ className }: { className?: string }) {
  const { data: state } = useAppState();
  if (!isWorkspaceRole(state.role)) return null;
  return (
    <Link href="/" className={className}>
      Back to Workspace
    </Link>
  );
}

/** Shown instead of the workspace when an external role opens a workspace page. */
export function ExternalRoleGate({ role }: { role: Role }) {
  const candidate = role === "candidate";
  return (
    <div className="grid min-h-screen place-items-center bg-ds-bg-layout px-ds-lg">
      <Card className="w-full max-w-ds-screen-sm">
        <CardContent className="grid justify-items-center gap-ds-xs p-ds-xl text-center">
          <h1 className="text-ds-xl font-ds-strong text-ds-text">The workspace is for employees</h1>
          <p className="text-ds-base text-ds-text-secondary">
            {candidate
              ? "As a candidate you can browse open roles and follow your applications in the Candidate Portal."
              : "As a survey respondent you only see the surveys and feedback forms you were invited to."}
          </p>
          <Button asChild className="mt-ds-sm">
            <Link href={homeFor(role)}>{candidate ? "Go to Careers" : "Go to my surveys"}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
