import { Container } from "@/components/ui/container";
import { Skeleton } from "@/components/ui/skeleton";

/** Directory, category and search placeholder while records stream in (reserves the layout). */
export function DirectoryLoading({ label = "Loading stores" }: { label?: string }) {
  return (
    <Container className="min-h-[90vh] py-6 lg:py-8" role="status" data-directory-loading="">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-5 h-10 w-2/3 max-w-md" />
      <Skeleton className="mt-3 h-5 w-full max-w-xl" />
      <Skeleton className="mt-6 h-11 w-full" />
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-32 w-full rounded-card" />
        ))}
      </div>
    </Container>
  );
}
