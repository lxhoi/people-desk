import { ArrowRight, BriefcaseBusiness, Coins } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CardContent } from "@/components/ui/card";
import { getJobDescription } from "@/lib/seed";
import type { Job } from "@/lib/types";
import { DEMO_COMPANY } from "@/lib/demo-identity";

export function JobDescriptionContent({ job }: { job: Job }) {
  const details = getJobDescription(job);

  return (
    <CardContent className="grid gap-ds-md pt-ds-md text-ds-base leading-relaxed text-muted">
      <dl className="flex flex-wrap gap-x-ds-lg gap-y-ds-sm">
        <div className="grid justify-items-start gap-ds-xxs">
          <dt className="text-ds-sm font-semibold">Employment type</dt>
          <dd>
            <Badge className="gap-ds-xs rounded-ds-full px-ds-sm py-ds-xs">
              <BriefcaseBusiness aria-hidden="true" className="size-3.5" />
              {details.employment}
            </Badge>
          </dd>
        </div>
        <div className="grid justify-items-start gap-ds-xxs">
          <dt className="text-ds-sm font-semibold">Compensation</dt>
          <dd>
            <Badge variant="success" className="gap-ds-xs rounded-ds-full px-ds-sm py-ds-xs">
              <Coins aria-hidden="true" className="size-3.5 shrink-0" />
              {details.salary}
            </Badge>
          </dd>
        </div>
      </dl>

      <section className="max-w-[65ch]">
        <h3 className="text-ds-lg font-semibold text-foreground">About the role</h3>
        <p className="mt-ds-xxs whitespace-pre-wrap wrap-anywhere">{job.description}</p>

        {([
          ["What you’ll do", details.duties],
          ["What you bring", details.requirements],
        ] as const).map(([title, items]) => (
          <div key={title} className="mt-ds-base">
            <h4 className="font-semibold text-foreground">{title}</h4>
            <ul className="mt-ds-xxs list-disc space-y-ds-xxs pl-ds-md">
              {items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        ))}
      </section>

      <div className="grid gap-ds-base rounded-ds-xl bg-background p-ds-base md:grid-cols-2 sm:p-ds-md">
        <section>
          <h3 className="text-ds-lg font-semibold text-foreground">Nice to have</h3>
          <ul className="mt-ds-xs list-disc space-y-ds-xxs pl-ds-md marker:text-accent">
            {details.nice.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
        <section>
          <h3 className="text-ds-lg font-semibold text-foreground">What we offer</h3>
          <ul role="list" className="mt-ds-xs flex flex-wrap gap-ds-xs">
            {details.benefits.map((benefit) => (
              <li key={benefit}>
                <Badge variant="muted" className="rounded-ds-full border border-line bg-surface px-ds-sm py-ds-xxs text-foreground">
                  <span className="block first-letter:uppercase">{benefit}</span>
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {job.stages.length > 0 ? (
        <section>
          <h3 className="text-ds-lg font-semibold text-foreground">Hiring process</h3>
          <ol role="list" className="mt-ds-sm flex flex-wrap items-center gap-ds-sm">
            {job.stages.map((stage, index) => (
              <li key={stage.id} className="flex min-w-0 items-center gap-ds-sm">
                {index > 0 ? <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-muted" /> : null}
                <span className="inline-flex min-w-0 items-center gap-ds-xs rounded-ds-full border border-line bg-surface py-ds-xxs pr-ds-sm pl-ds-xxs text-ds-sm font-medium text-foreground">
                  <span aria-hidden="true" className="grid size-ds-md shrink-0 place-items-center rounded-ds-full bg-accent-soft font-semibold text-accent-hover">{index + 1}</span>
                  <span className="wrap-anywhere">{stage.name}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="border-t border-line pt-ds-base">
        <h3 className="font-semibold text-foreground">About {DEMO_COMPANY.name}</h3>
        <p className="mt-ds-xxs max-w-prose">{details.company}</p>
      </section>
    </CardContent>
  );
}
