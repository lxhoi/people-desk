"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { hashPassword, setCandidateSession, useCandidateSession } from "@/lib/candidate-session";
import { useAppMutation, useAppState } from "@/lib/queries";
import { applicationSchema, candidateRegisterSchema, candidateSignInSchema } from "@/lib/schemas";
import { scoreCandidateFit } from "@/lib/top-fits";
import type { CandidateApplication, Job } from "@/lib/types";
import { cn, uid } from "@/lib/utils";
import Link from "next/link";

type ApplicationForm = z.input<typeof applicationSchema>;
type ApplicationFormOutput = z.output<typeof applicationSchema>;
type AccountMode = "signin" | "register";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const DOC_ACCEPT =
  ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(file);
  });
}

/** Returns an error message, or "" when the file is a PDF/Word document under 2 MB. */
function validateDocument(file: File) {
  if (!/\.(pdf|doc|docx)$/i.test(file.name)) return "Upload a PDF or Word document.";
  if (file.size > MAX_FILE_BYTES) return "Choose a file smaller than 2 MB.";
  return "";
}

function AccountStep({
  onSignedIn,
  onGuest,
}: {
  onSignedIn: (email: string, name: string) => void;
  onGuest: () => void;
}) {
  const { data: state } = useAppState();
  const mutation = useAppMutation();
  const { notify } = useToast();
  const [mode, setMode] = useState<AccountMode>("signin");
  const signIn = useForm<z.infer<typeof candidateSignInSchema>>({
    resolver: zodResolver(candidateSignInSchema),
    defaultValues: { email: "", password: "" },
  });
  const registerForm = useForm<z.infer<typeof candidateRegisterSchema>>({
    resolver: zodResolver(candidateRegisterSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const handleSignIn = async (values: z.infer<typeof candidateSignInSchema>) => {
    const email = values.email.toLowerCase();
    const account = state.hiring.candidateAccounts?.find((item) => item.email === email);
    if (!account || account.passwordHash !== (await hashPassword(values.password))) {
      signIn.setError("password", { message: "Email or password is incorrect." });
      return;
    }
    setCandidateSession(email);
    notify(`Signed in as ${account.name}.`);
    onSignedIn(email, account.name);
  };

  const handleRegister = async (values: z.infer<typeof candidateRegisterSchema>) => {
    const email = values.email.toLowerCase();
    if (state.hiring.candidateAccounts?.some((item) => item.email === email)) {
      registerForm.setError("email", { message: "An account already uses this email. Sign in instead." });
      return;
    }
    const passwordHash = await hashPassword(values.password);
    await mutation.mutateAsync((draft) => {
      draft.hiring.candidateAccounts ??= [];
      draft.hiring.candidateAccounts.push({ email, name: values.name, passwordHash, created: new Date().toISOString() });
    });
    setCandidateSession(email);
    notify("Account created.");
    onSignedIn(email, values.name);
  };

  return (
    <div className="grid gap-ds-base">
      <div role="tablist" aria-label="Candidate account" className="grid grid-cols-2 gap-ds-xxs rounded-ds-xl border border-ds-border bg-ds-bg-container p-ds-xxs">
        {([["signin", "Sign in"], ["register", "Register"]] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={mode === key}
            onClick={() => setMode(key)}
            className={cn(
              "min-h-ds-control rounded-ds-lg text-ds-base font-ds-strong transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary",
              mode === key ? "bg-ds-primary text-ds-text-light-solid" : "text-ds-text-secondary hover:bg-ds-primary-bg"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "signin" ? (
        <form onSubmit={signIn.handleSubmit(handleSignIn)} className="grid gap-ds-sm" noValidate>
          <Field label="Email address" error={signIn.formState.errors.email?.message}>
            <Input type="email" autoComplete="email" {...signIn.register("email")} />
          </Field>
          <Field label="Password" error={signIn.formState.errors.password?.message}>
            <Input type="password" autoComplete="current-password" {...signIn.register("password")} />
          </Field>
          <Button type="submit" disabled={signIn.formState.isSubmitting}>Sign in and continue</Button>
        </form>
      ) : (
        <form onSubmit={registerForm.handleSubmit(handleRegister)} className="grid gap-ds-sm" noValidate>
          <Field label="Full name" error={registerForm.formState.errors.name?.message}>
            <Input autoComplete="name" {...registerForm.register("name")} />
          </Field>
          <Field label="Email address" error={registerForm.formState.errors.email?.message}>
            <Input type="email" autoComplete="email" {...registerForm.register("email")} />
          </Field>
          <Field label="Password (at least 8 characters)" error={registerForm.formState.errors.password?.message}>
            <Input type="password" autoComplete="new-password" {...registerForm.register("password")} />
          </Field>
          <Button type="submit" disabled={registerForm.formState.isSubmitting || mutation.isPending}>Create account and continue</Button>
        </form>
      )}

      <div className="flex items-center gap-ds-sm text-ds-sm text-ds-text-secondary">
        <span className="h-px flex-1 bg-ds-primary-bg-hover" />or<span className="h-px flex-1 bg-ds-primary-bg-hover" />
      </div>
      <Button type="button" variant="secondary" onClick={onGuest}>Continue as guest</Button>
      <p className="text-ds-sm text-ds-text-secondary">
        With an account you can see all your applications in one place. Guests get a private link to follow one application.
      </p>
    </div>
  );
}

export function ApplyDialog({ job }: { job: Job }) {
  const { data: state } = useAppState();
  const sessionEmail = useCandidateSession();
  const account = state.hiring.candidateAccounts?.find((item) => item.email === sessionEmail) ?? null;
  const [open, setOpen] = useState(false);
  const [guest, setGuest] = useState(false);
  const [portalToken, setPortalToken] = useState<string | null>(null);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeError, setResumeError] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverError, setCoverError] = useState("");
  const mutation = useAppMutation();
  const { notify } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ApplicationForm, unknown, ApplicationFormOutput>({
    resolver: zodResolver(applicationSchema),
    defaultValues: { name: "", email: "", cv: "", answer: "", coverLetter: "" },
  });

  const step = portalToken ? "done" : account || guest ? "form" : "account";

  const startForm = (email: string, name: string) => {
    reset({ name, email, cv: "", answer: "", coverLetter: "" });
  };

  const onSubmit = async (values: ApplicationFormOutput) => {
    if (!resumeFile) {
      setResumeError("Upload your resume to apply.");
      return;
    }
    let resumeData: string;
    let coverData: string | undefined;
    try {
      resumeData = await readFileAsDataUrl(resumeFile);
    } catch {
      setResumeError("Could not read that file. Please choose it again.");
      return;
    }
    if (coverFile) {
      try {
        coverData = await readFileAsDataUrl(coverFile);
      } catch {
        setCoverError("Could not read that file. Please choose it again.");
        return;
      }
    }
    const id = `candidate-${uid().slice(0, 8)}`;
    const token = `demo-${id}-candidate-link`;
    const now = new Date().toISOString();
    await mutation.mutateAsync((draft) => {
      const application: CandidateApplication = {
        id,
        job: job.id,
        name: account?.name ?? values.name,
        email: account?.email ?? values.email,
        accountEmail: account?.email,
        cv: values.cv || "",
        cvFileName: resumeFile.name,
        cvFileType: resumeFile.type,
        cvFileData: resumeData,
        coverLetter: values.coverLetter || undefined,
        coverLetterFileName: coverFile?.name,
        coverLetterFileData: coverData,
        answer: values.answer,
        token,
        stages: job.stages.map((s, idx) => ({ ...s, id: `stage-${idx}` })),
        stage: Math.max(0, job.stages.findIndex((stage) => stage.phase === "applied")),
        outcome: "active",
        created: now,
        reviews: {},
        tests: {},
        interviews: {},
        events: [
          { date: now, message: `Application submitted via Public Careers${account ? "" : " as a guest"}.` },
        ],
        messages: [],
      };
      const fit = scoreCandidateFit(application, job);
      application.fitScore = fit.score;
      application.events.unshift({ date: now, message: `Added to the pipeline. Top-fits score: ${fit.score}/100.` });
      draft.hiring.applications.unshift(application);
    });
    setPortalToken(token);
    reset();
    setResumeFile(null);
    setResumeError("");
    setCoverFile(null);
    setCoverError("");
    notify("Application submitted!");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next && account) startForm(account.email, account.name);
        if (!next) {
          setPortalToken(null);
          setGuest(false);
          setResumeFile(null);
          setResumeError("");
          setCoverFile(null);
          setCoverError("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="lg">Apply for this role</Button>
      </DialogTrigger>
      <DialogContent>
        {step === "done" && portalToken ? (
          <>
            <DialogHeader>
              <DialogTitle>Application received</DialogTitle>
              <DialogDescription>
                Thank you for applying to {job.title}. Your candidate portal link is ready below.
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-ds-xl border border-ds-border bg-ds-fill-alter p-ds-base text-ds-base">
              <p className="font-ds-strong text-ds-text">Candidate Portal link</p>
              <p className="mt-ds-xxs text-ds-text-secondary">
                Track your application status, complete assessments, and book interviews here:
              </p>
              <Link
                href={`/candidate-portal?token=${encodeURIComponent(portalToken)}`}
                className="mt-ds-xs inline-block font-ds-strong text-ds-primary-text-active underline"
              >
                Open Candidate Portal →
              </Link>
              {account ? (
                <p className="mt-ds-xs text-ds-sm text-ds-text-secondary">
                  You can also find it under{" "}
                  <Link href="/candidate-portal" className="font-ds-strong text-ds-primary-text-active underline">My applications</Link>.
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : step === "account" ? (
          <>
            <DialogHeader>
              <DialogTitle>Apply for {job.title}</DialogTitle>
              <DialogDescription>Sign in, register, or continue as a guest.</DialogDescription>
            </DialogHeader>
            <AccountStep
              onSignedIn={startForm}
              onGuest={() => {
                reset({ name: "", email: "", cv: "", answer: "", coverLetter: "" });
                setGuest(true);
              }}
            />
          </>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="grid gap-ds-base" noValidate>
            <DialogHeader>
              <DialogTitle>Apply for {job.title}</DialogTitle>
              <DialogDescription>
                {job.department} · {job.location}
                {account ? ` · Signed in as ${account.email}` : " · Applying as a guest"}
              </DialogDescription>
            </DialogHeader>
            <Field label="Full name" error={errors.name?.message}>
              <Input placeholder="e.g. Minh Anh Nguyen" readOnly={Boolean(account)} {...register("name")} />
            </Field>
            <Field label="Email address" error={errors.email?.message}>
              <Input type="email" placeholder="you@example.com" readOnly={Boolean(account)} {...register("email")} />
            </Field>
            <Field label="Resume (PDF or Word, up to 2 MB)" error={resumeError}>
              <Input
                type="file"
                accept={DOC_ACCEPT}
                aria-label="Upload resume"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  const error = file ? validateDocument(file) : "";
                  if (error) {
                    setResumeFile(null);
                    setResumeError(error);
                    event.target.value = "";
                    return;
                  }
                  setResumeFile(file);
                  setResumeError(file ? "" : "Upload your resume to apply.");
                }}
              />
              {resumeFile ? <span className="text-ds-sm font-normal text-ds-text-secondary">{resumeFile.name}</span> : null}
            </Field>
            <Field label="Experience summary / CV highlights (optional)" error={errors.cv?.message}>
              <Textarea
                rows={3}
                placeholder="Summarize your relevant experience, key projects, and skills..."
                {...register("cv")}
              />
            </Field>
            <Field label="Why are you interested in this role? (optional)" error={errors.answer?.message}>
              <Textarea
                rows={3}
                placeholder="Share what excites you about this team and role..."
                {...register("answer")}
              />
            </Field>
            <Field label="Cover letter (optional)" error={errors.coverLetter?.message || coverError}>
              <Textarea rows={3} placeholder="Write your cover letter here, or upload it below..." {...register("coverLetter")} />
              <Input
                type="file"
                accept={DOC_ACCEPT}
                aria-label="Upload cover letter"
                className="mt-ds-xs"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  const error = file ? validateDocument(file) : "";
                  if (error) {
                    setCoverFile(null);
                    setCoverError(error);
                    event.target.value = "";
                    return;
                  }
                  setCoverFile(file);
                  setCoverError("");
                }}
              />
              {coverFile ? <span className="text-ds-sm font-normal text-ds-text-secondary">{coverFile.name}</span> : null}
            </Field>
            <DialogFooter>
              {account ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="mr-auto"
                  onClick={() => {
                    setCandidateSession("");
                    setGuest(false);
                  }}
                >
                  Sign out
                </Button>
              ) : null}
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                Submit application
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
