import { Card, CardContent } from "@/components/ui/card";

export function PageLoadingSkeleton({ label }: { label: string }) {
  return (
    <Card>
      <CardContent className="grid gap-ds-base p-ds-xl">
        <p className="text-ds-lg font-ds-strong text-ds-text-secondary">{label}</p>
        <div className="h-ds-lg w-2/5 animate-pulse rounded-ds-lg bg-ds-primary-bg" />
        <div className="h-ds-lg w-4/5 animate-pulse rounded-ds-lg bg-ds-primary-bg" />
        <div className="h-ds-lg w-3/4 animate-pulse rounded-ds-lg bg-ds-primary-bg" />
        <div className="h-ds-lg w-3/5 animate-pulse rounded-ds-lg bg-ds-primary-bg" />
      </CardContent>
    </Card>
  );
}
