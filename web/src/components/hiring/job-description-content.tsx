import { ArrowRight, BriefcaseBusiness, Coins } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CardContent } from "@/components/ui/card";
import { getJobDescription } from "@/lib/seed";
import type { Job } from "@/lib/types";
import { DEMO_COMPANY } from "@/lib/demo-identity";

export function JobDescriptionContent({ job }: { job: Job }) {
  const details = getJobDescription(job);

  return (
    <CardContent className="grid gap-5 pt-5 text-sm leading-relaxed text-muted">
      <dl className="flex flex-wrap gap-x-6 gap-y-3">
        <div className="grid justify-items-start gap-1">
          <dt className="text-xs font-semibold">Employment type</dt>
          <dd>
            <Badge className="gap-1.5 rounded-full px-3 py-1.5">
              <BriefcaseBusiness aria-hidden="true" className="size-3.5" />
              {details.employment}
            </Badge>
          </dd>
        </div>
        <div className="grid justify-items-start gap-1">
          <dt className="text-xs font-semibold">Compensation</dt>
          <dd>
            <Badge variant="success" className="gap-1.5 rounded-full px-3 py-1.5">
              <Coins aria-hidden="true" className="size-3.5 shrink-0" />
              {details.salary}
            </Badge>
          </dd>
        </div>
      </dl>

      <section className="max-w-[65ch]">
        <h3 className="text-base font-semibold text-foreground">About the role</h3>
        <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{job.description}</p>

        {([
          ["What you’ll do", details.duties],
          ["What you bring", details.requirements],
        ] as const).map(([title, items]) => (
          <div key={title} className="mt-3.5">
            <h4 className="font-semibold text-foreground">{title}</h4>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        ))}
      </section>

      <div className="grid gap-4 rounded-xl bg-background p-4 md:grid-cols-2 sm:p-5">
        <section>
          <h3 className="text-base font-semibold text-foreground">Nice to have</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-accent">
            {details.nice.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
        <section>
          <h3 className="text-base font-semibold text-foreground">What we offer</h3>
          <ul role="list" className="mt-2 flex flex-wrap gap-1.5">
            {details.benefits.map((benefit) => (
              <li key={benefit}>
                <Badge variant="muted" className="rounded-full border border-line bg-surface px-2.5 py-1 text-foreground">
                  <span className="block first-letter:uppercase">{benefit}</span>
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {job.stages.length > 0 ? (
        <section>
          <h3 className="text-base font-semibold text-foreground">Hiring process</h3>
          <ol role="list" className="mt-2.5 flex flex-wrap items-center gap-2.5">
            {job.stages.map((stage, index) => (
              <li key={stage.id} className="flex min-w-0 items-center gap-2.5">
                {index > 0 ? <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-muted" /> : null}
                <span className="inline-flex min-w-0 items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3 pl-1 text-xs font-medium text-foreground">
                  <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent-hover">{index + 1}</span>
                  <span className="wrap-anywhere">{stage.name}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="border-t border-line pt-4">
        <h3 className="font-semibold text-foreground">About {DEMO_COMPANY.name}</h3>
        <p className="mt-1 max-w-prose">{details.company}</p>
      </section>
    </CardContent>
  );
}
