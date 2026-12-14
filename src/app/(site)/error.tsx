"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { ErrorState } from "@/components/ui/states";

export default function SiteError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    // Only the digest: the message may contain server details.
    if (error.digest) console.error("Page error", error.digest);
  }, [error]);
  return (
    <Container className="py-16">
      <ErrorState
        title="Something went wrong"
        description="This page could not be loaded. Please try again."
        action={<Button onClick={() => retry()}>Try again</Button>}
      />
    </Container>
  );
}
