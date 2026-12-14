import { CircleAlert, Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

function StateBlock({
  icon,
  title,
  description,
  action,
  className,
  headingLevel = 2,
}: {
  icon: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className={cn("flex flex-col items-center gap-3 px-4 py-10 text-center", className)}>
      <span className="flex size-12 items-center justify-center rounded-full bg-bg-alt text-muted-strong">{icon}</span>
      <Heading className="text-h3">{title}</Heading>
      {description ? <p className="max-w-md text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/** "Nothing here yet" — shown instead of padding a list with invented items. */
export function EmptyState(props: Omit<Parameters<typeof StateBlock>[0], "icon"> & { icon?: ReactNode }) {
  return <StateBlock icon={props.icon ?? <Inbox aria-hidden="true" className="size-6" />} {...props} />;
}

export function ErrorState(props: Omit<Parameters<typeof StateBlock>[0], "icon"> & { icon?: ReactNode }) {
  return (
    <StateBlock icon={props.icon ?? <CircleAlert aria-hidden="true" className="size-6 text-danger" />} {...props} />
  );
}
