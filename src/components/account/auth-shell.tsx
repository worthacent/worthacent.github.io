import type { ReactNode } from "react";
import { Container } from "@/components/ui/container";
import { Card } from "@/components/ui/card";

/** Centered single-column layout for sign-in, registration and recovery pages. */
export function AuthShell({ title, intro, children, footer }: { title: string; intro?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <Container className="py-10 sm:py-14">
      <div className="mx-auto w-full max-w-md">
        <h1 className="text-h1">{title}</h1>
        {intro ? <div className="mt-2 text-body">{intro}</div> : null}
        <Card className="mt-6">{children}</Card>
        {footer ? <div className="mt-6 text-sm text-muted-strong">{footer}</div> : null}
      </div>
    </Container>
  );
}

export function AuthLoading() {
  return (
    <Container className="py-10 sm:py-14">
      <div className="mx-auto w-full max-w-md">
        <div className="h-9 w-48 animate-pulse rounded bg-bg-alt" />
        <div className="mt-6 h-72 animate-pulse rounded-card bg-bg-alt" />
      </div>
    </Container>
  );
}
