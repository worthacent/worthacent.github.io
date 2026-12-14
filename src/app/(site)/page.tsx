import { SITE } from "@/config/site";
import { Container } from "@/components/ui/container";

/**
 * Temporary home page for Phase 2: brand only, no offers, stores or numbers.
 * The real homepage (MASTER_PROMPT §10) is built in a later phase from real data.
 */
export default function HomePage() {
  return (
    <Container className="py-16 sm:py-24">
      <div className="max-w-2xl">
        <h1 className="text-h1-mobile text-heading sm:text-h1">{SITE.tagline}</h1>
        <p className="mt-4 text-lg text-muted-strong">{SITE.description}</p>
      </div>
    </Container>
  );
}
