"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";

/** Errors inside the admin area keep the admin frame and never show server details. */
export default function AdminError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    if (error.digest) console.error("Admin page error", error.digest);
  }, [error]);
  return (
    <ErrorState
      className="rounded-card border border-border bg-white"
      title="This admin page could not be loaded"
      description="Nothing was changed. Please try again. If it keeps happening, check the server log for the error reference."
      action={<Button onClick={() => retry()}>Try again</Button>}
    />
  );
}
