import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/** Fallback for a page opened by direct link that the current role cannot use. Navigation hides these pages. */
export function AccessDenied({ message = "Your role does not have access to this page." }: { message?: string }) {
  return (
    <Card>
      <CardContent className="p-ds-xl text-center">
        <h1 className="text-ds-xl font-ds-strong text-ds-text">Not available for your role</h1>
        <p className="mt-ds-xs text-ds-base text-ds-text-secondary">{message}</p>
        <Button asChild className="mt-ds-base" variant="secondary">
          <Link href="/">Go to Overview</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
