import { ArrowRight, BriefcaseBusiness, Coins } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CardContent } from "@/components/ui/card";
import { getJobDescription } from "@/lib/seed";
import type { Job } from "@/lib/types";
import { DEMO_COMPANY } from "@/lib/demo-identity";

export function JobDescriptionContent({ job }: { job: Job }) {
  const details = getJobDescription(job);

  return (
    <CardContent className="grid gap-ds-md pt-ds-md text-ds-base text-ds-text-secondary">
      <dl className="flex flex-wrap gap-x-ds-lg gap-y-ds-sm">
        <div className="grid justify-items-start gap-ds-xxs">
          <dt className="text-ds-sm font-ds-strong">Employment type</dt>
          <dd>
            <Badge className="gap-ds-xs rounded-ds-full px-ds-sm py-ds-xs">
              <BriefcaseBusiness aria-hidden="true" className="size-ds-base" />
              {details.employment}
            </Badge>
          </dd>
        </div>
        <div className="grid justify-items-start gap-ds-xxs">
          <dt className="text-ds-sm font-ds-strong">Compensation</dt>
          <dd>
            <Badge variant="success" className="gap-ds-xs rounded-ds-full px-ds-sm py-ds-xs">
              <Coins aria-hidden="true" className="size-ds-base shrink-0" />
              {details.salary}
            </Badge>
          </dd>
        </div>
      </dl>

      <section className="max-w-ds-screen-sm">
        <h3 className="text-ds-lg font-ds-strong text-ds-text">About the role</h3>
        <p className="mt-ds-xxs whitespace-pre-wrap wrap-anywhere">{job.description}</p>

        {([
          ["What you’ll do", details.duties],
          ["What you bring", details.requirements],
        ] as const).map(([title, items]) => (
          <div key={title} className="mt-ds-base">
            <h4 className="font-ds-strong text-ds-text">{title}</h4>
            <ul className="mt-ds-xxs list-disc space-y-ds-xxs pl-ds-md">
              {items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        ))}
      </section>

      <div className="grid gap-ds-base rounded-ds-xl bg-ds-bg-layout p-ds-base md:grid-cols-2 sm:p-ds-md">
        <section>
          <h3 className="text-ds-lg font-ds-strong text-ds-text">Nice to have</h3>
          <ul className="mt-ds-xs list-disc space-y-ds-xxs pl-ds-md marker:text-ds-primary-text-active">
            {details.nice.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
        <section>
          <h3 className="text-ds-lg font-ds-strong text-ds-text">What we offer</h3>
          <ul role="list" className="mt-ds-xs flex flex-wrap gap-ds-xs">
            {details.benefits.map((benefit) => (
              <li key={benefit}>
                <Badge variant="muted" className="rounded-ds-full border border-ds-border bg-ds-bg-container px-ds-sm py-ds-xxs text-ds-text">
                  <span className="block first-letter:uppercase">{benefit}</span>
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {job.stages.length > 0 ? (
        <section>
          <h3 className="text-ds-lg font-ds-strong text-ds-text">Hiring process</h3>
          <ol role="list" className="mt-ds-sm flex flex-wrap items-center gap-ds-sm">
            {job.stages.map((stage, index) => (
              <li key={stage.id} className="flex min-w-0 items-center gap-ds-sm">
                {index > 0 ? <ArrowRight aria-hidden="true" className="size-ds-base shrink-0 text-ds-text-secondary" /> : null}
                <span className="inline-flex min-w-0 items-center gap-ds-xs rounded-ds-full border border-ds-border bg-ds-bg-container py-ds-xxs pr-ds-sm pl-ds-xxs text-ds-sm font-normal text-ds-text">
                  <span aria-hidden="true" className="grid size-ds-md shrink-0 place-items-center rounded-ds-full bg-ds-primary-bg font-ds-strong text-ds-primary-text-active">{index + 1}</span>
                  <span className="wrap-anywhere">{stage.name}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="border-t border-ds-border pt-ds-base">
        <h3 className="font-ds-strong text-ds-text">About {DEMO_COMPANY.name}</h3>
        <p className="mt-ds-xxs max-w-ds-screen-sm">{details.company}</p>
      </section>
    </CardContent>
  );
}
