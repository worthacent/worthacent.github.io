import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Container className="py-16 sm:py-24">
          <p className="text-sm font-semibold text-brand-700">404</p>
          <h1 className="mt-2 text-h1-mobile text-heading sm:text-h1">Page not found</h1>
          <p className="mt-4 max-w-xl text-muted-strong">The page you are looking for does not exist or has moved.</p>
          <Link href="/" className={buttonClasses("primary", "md", "mt-8")}>
            Go to the home page
          </Link>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}
