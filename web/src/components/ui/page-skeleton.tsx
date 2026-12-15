import { Card, CardContent } from "@/components/ui/card";

export function PageLoadingSkeleton({ label }: { label: string }) {
  return (
    <Card>
      <CardContent className="grid gap-4 p-8">
        <p className="text-lg font-semibold text-ds-text-secondary">{label}</p>
        <div className="h-6 w-2/5 animate-pulse rounded-lg bg-ds-primary-bg" />
        <div className="h-6 w-4/5 animate-pulse rounded-lg bg-ds-primary-bg" />
        <div className="h-6 w-3/4 animate-pulse rounded-lg bg-ds-primary-bg" />
        <div className="h-6 w-3/5 animate-pulse rounded-lg bg-ds-primary-bg" />
      </CardContent>
    </Card>
  );
}
