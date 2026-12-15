import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Container } from "@/components/ui/container";

/**
 * DEVELOPMENT-ONLY stand-in for the outbound redirect (/out/…/) of the store
 * page preview. Production redirects to the merchant's stored destination and
 * records one click; the preview's merchant is fictional, so this page only
 * explains what would happen. Nothing is recorded.
 */
export const metadata: Metadata = { title: "Merchant redirect preview (development)", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function OutPreview({ searchParams }: { searchParams: SearchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <Suspense fallback={null}>
      <Explain searchParams={searchParams} />
    </Suspense>
  );
}

async function Explain({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const what = typeof sp.offer === "string" ? `the offer ${sp.offer}` : typeof sp.deal === "string" ? `the deal ${sp.deal}` : "Visit Store";
  const route = typeof sp.offer === "string" ? `/out/c/${sp.offer}/` : typeof sp.deal === "string" ? `/out/d/${sp.deal}/` : "/out/s/{storeId}/";
  return (
    <main id="content" className="flex-1">
      <Container className="max-w-2xl py-12">
        <div role="note" className="rounded-card bg-featured-bg p-4 text-sm font-medium text-featured-fg">
          Development preview. Nothing was recorded and no merchant site was opened.
        </div>
        <h1 className="mt-6 text-h2 text-heading" data-preview-redirect="">
          Merchant redirect preview
        </h1>
        <p className="mt-3 text-body text-muted-strong">
          In production, this tab now goes to the merchant through <code>{route}</code> for {what}: WorthACent records one privacy-preserving click and
          redirects to the destination stored for the offer (an approved affiliate link if one exists, otherwise the merchant&apos;s own page). The
          sample merchant on the preview is fictional (<code>a-sample-store.example</code>), so it is not opened.
        </p>
        <p className="mt-6">
          <Link href="/dev/store/" className="text-brand-700 underline">
            Back to the store page preview
          </Link>
        </p>
      </Container>
    </main>
  );
}
