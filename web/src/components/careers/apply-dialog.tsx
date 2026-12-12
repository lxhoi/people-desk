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
import { useAppMutation } from "@/lib/queries";
import { applicationSchema } from "@/lib/schemas";
import type { Job } from "@/lib/types";
import { uid } from "@/lib/utils";
import Link from "next/link";

type ApplicationForm = z.input<typeof applicationSchema>;
type ApplicationFormOutput = z.output<typeof applicationSchema>;

export function ApplyDialog({ job }: { job: Job }) {
  const [open, setOpen] = useState(false);
  const [portalToken, setPortalToken] = useState<string | null>(null);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeError, setResumeError] = useState("");
  const mutation = useAppMutation();
  const { notify } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ApplicationForm, unknown, ApplicationFormOutput>({
    resolver: zodResolver(applicationSchema),
    defaultValues: { name: "", email: "", cv: "", answer: "" },
  });

  const onSubmit = async (values: ApplicationFormOutput) => {
    if (!resumeFile) {
      setResumeError("Upload your resume to apply.");
      return;
    }
    let resumeData: string;
    try {
      resumeData = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read the resume file."));
        reader.readAsDataURL(resumeFile);
      });
    } catch {
      setResumeError("Could not read that file. Please choose it again.");
      return;
    }
    const id = `candidate-${uid().slice(0, 8)}`;
    const token = `demo-${id}-candidate-link`;
    const now = new Date().toISOString();
    await mutation.mutateAsync((draft) => {
      draft.hiring.applications.unshift({
        id,
        job: job.id,
        name: values.name,
        email: values.email,
        cv: values.cv || "",
        cvFileName: resumeFile.name,
        cvFileType: resumeFile.type,
        cvFileData: resumeData,
        answer: values.answer,
        token,
        stages: job.stages.map((s, idx) => ({ ...s, id: `stage-${idx}` })),
        stage: Math.max(0, job.stages.findIndex((stage) => stage.phase === "applied")),
        outcome: "active",
        created: now,
        reviews: {},
        tests: {},
        interviews: {},
        events: [{ date: now, message: "Application submitted via Public Careers" }],
        messages: [],
      });
    });
    setPortalToken(token);
    reset();
    setResumeFile(null);
    setResumeError("");
    notify("Application submitted!");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setPortalToken(null);
          setResumeFile(null);
          setResumeError("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="lg">Apply for this role</Button>
      </DialogTrigger>
      <DialogContent>
        {portalToken ? (
          <>
            <DialogHeader>
              <DialogTitle>Application received</DialogTitle>
              <DialogDescription>
                Thank you for applying to {job.title}. Your candidate portal link is ready below.
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-xl border border-[#e7e1f7] bg-[#f8f6fd] p-4 text-sm">
              <p className="font-semibold text-[#29213d]">Candidate Portal link</p>
              <p className="mt-1 text-[#625878]">
                Track your application status, complete assessments, and book interviews here:
              </p>
              <Link
                href={`/candidate-portal?token=${encodeURIComponent(portalToken)}`}
                className="mt-2 inline-block font-semibold text-[#613ae5] underline"
              >
                Open Candidate Portal →
              </Link>
            </div>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
            <DialogHeader>
              <DialogTitle>Apply for {job.title}</DialogTitle>
              <DialogDescription>
                {job.department} · {job.location}
              </DialogDescription>
            </DialogHeader>
            <Field label="Full name" error={errors.name?.message}>
              <Input placeholder="e.g. Minh Anh Nguyen" {...register("name")} />
            </Field>
            <Field label="Email address" error={errors.email?.message}>
              <Input type="email" placeholder="you@example.com" {...register("email")} />
            </Field>
            <Field label="Resume (PDF or Word, up to 2 MB)" error={resumeError}>
              <Input
                type="file"
                accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                aria-label="Upload resume"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  if (file && !/\.(pdf|doc|docx)$/i.test(file.name)) {
                    setResumeFile(null);
                    setResumeError("Upload a PDF or Word document.");
                    event.target.value = "";
                    return;
                  }
                  if (file && file.size > 2 * 1024 * 1024) {
                    setResumeFile(null);
                    setResumeError("Choose a file smaller than 2 MB.");
                    event.target.value = "";
                    return;
                  }
                  setResumeFile(file);
                  setResumeError(file ? "" : "Upload your resume to apply.");
                }}
              />
              {resumeFile ? <span className="text-xs font-normal text-[#625878]">{resumeFile.name}</span> : null}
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
            <DialogFooter>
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
