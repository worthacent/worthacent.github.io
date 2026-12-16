import type { ReactNode } from "react";

export function AccountHeading({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-h1">{title}</h1>
        {description ? <p className="mt-1 text-body">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function AccountLoading() {
  return (
    <div aria-busy="true">
      <div className="h-9 w-56 animate-pulse rounded bg-bg-alt" />
      <div className="mt-6 h-48 animate-pulse rounded-card bg-bg-alt" />
    </div>
  );
}

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
export const shortDate = (d: Date) => dateFmt.format(d);
