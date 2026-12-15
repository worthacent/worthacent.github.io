import { Container } from "@/components/ui/container";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Loading state for the homepage data sections, which stream in after the
 * prerendered hero. It reserves space (at least 75% of the viewport height),
 * so the footer starts below the fold and does not jump when the sections
 * arrive. Measured: without it, CLS was 0.327 on a throttled mobile load
 * once real records were published. Decorative except for the status text.
 */
export function HomeSectionsLoading() {
  return (
    <div role="status" className="min-h-[75vh]" data-home-loading="">
      <span className="sr-only">Loading stores</span>
      <Container className="py-12">
        <Skeleton className="h-8 w-56" />
        <div className="mt-6 flex gap-2 overflow-hidden">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-11 w-32 shrink-0 rounded-full" />
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-52" />
          ))}
        </div>
      </Container>
    </div>
  );
}
