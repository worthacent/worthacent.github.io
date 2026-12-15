import { Container } from "@/components/ui/container";
import { Skeleton } from "@/components/ui/skeleton";

/** Store page placeholder while the records stream in: reserves the layout so nothing shifts (D-061). */
export function StorePageLoading() {
  return (
    <Container className="min-h-[90vh] py-6 lg:py-8" role="status" data-store-loading="">
      <span className="sr-only">Loading store offers</span>
      <Skeleton className="h-8 w-full rounded-control" />
      <Skeleton className="mt-4 h-4 w-48" />
      <div className="mt-5 grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
        <Skeleton className="h-44 w-full rounded-card" />
        <div className="space-y-4">
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-5/6" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-36 w-full rounded-card" />
          <Skeleton className="h-36 w-full rounded-card" />
        </div>
      </div>
    </Container>
  );
}
