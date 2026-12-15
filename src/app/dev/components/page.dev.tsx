import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { BrandLogoImage, Logo } from "@/components/layout/logo";
import { Alert } from "@/components/ui/alert";
import { AnchorTabs } from "@/components/ui/anchor-tabs";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import { Pagination } from "@/components/ui/pagination";
import { Prose } from "@/components/ui/prose";
import { SectionHeading } from "@/components/ui/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { DialogDemo, FormDemo, ToastDemo } from "./_showcase/demos";
import { SAMPLE_PREVIEW, SAMPLE_PREVIEW_SIGNED_IN } from "./_showcase/sample-data";

/**
 * DEVELOPMENT-ONLY COMPONENT SHOWCASE (D-032).
 * - The ".dev.tsx" extension is a page extension only under `next dev`
 *   (next.config.ts), so production builds contain no /dev/components route.
 * - The notFound() guard is a second layer if that config ever changes.
 */
export const metadata: Metadata = { title: "Component showcase (development)", robots: { index: false, follow: false } };

const COLORS = [
  ["brand-700", "#047857", "Primary actions, links (5.48:1 on white)"],
  ["brand-900", "#064E3B", "Hover / pressed"],
  ["brand-500", "#059669", "Focus ring, icons (non-text)"],
  ["brand-50", "#ECFDF5", "Selected backgrounds"],
  ["heading", "#172B25", "Headings and body text"],
  ["muted-strong", "#475569", "Secondary text, footer text"],
  ["muted", "#64748B", "Hints, placeholders (on white only)"],
  ["border", "#E2E8F0", "Card and divider borders"],
  ["border-control", "#8A94A6", "Form control borders (3:1)"],
  ["bg-alt", "#F5F7F8", "Footer band, inputs"],
  ["featured", "#F59E0B", "Featured accents (non-text)"],
  ["featured-text", "#B45309", "Featured text on white"],
  ["danger", "#DC2626", "Errors, destructive actions"],
] as const;

const SECTIONS = [
  { id: "header", label: "Header" },
  { id: "brand", label: "Brand" },
  { id: "colors", label: "Colors" },
  { id: "type", label: "Typography" },
  { id: "buttons", label: "Buttons" },
  { id: "forms", label: "Forms" },
  { id: "badges", label: "Badges" },
  { id: "feedback", label: "Feedback" },
  { id: "navigation", label: "Navigation" },
  { id: "content-blocks", label: "Content" },
  { id: "footer", label: "Footer" },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28 border-t border-border py-10">
      <h2 id={`${id}-title`} className="text-h2 text-heading">
        {title}
      </h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export default function ComponentShowcase() {
  if (process.env.NODE_ENV !== "development") notFound();

  return (
    <>
      <div role="note" className="bg-featured-bg px-4 py-2 text-center text-sm font-medium text-featured-fg">
        Development preview: sample content only. Links point to planned pages that do not exist yet.
      </div>

      <main id="content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Container className="pt-8">
          <h1 className="text-h1-mobile text-heading sm:text-h1">Component showcase</h1>
          <p className="mt-2 max-w-2xl text-muted-strong">
            WorthACent design system, Phase 2. Every name below (Sample Store, Sample Category, Sample Event, Sample User)
            is a labelled placeholder.
          </p>
          <div className="sticky top-0 z-30 mt-6 bg-white">
            <AnchorTabs items={SECTIONS} label="Showcase sections" />
          </div>

          <Section id="header" title="Header">
            <p className="mb-4 text-sm text-muted-strong">
              Signed out. Production currently shows only the logo, because no destination page exists yet.
            </p>
            <div className="overflow-visible rounded-card border border-border" data-testid="header-signed-out">
              <SiteHeader preview={SAMPLE_PREVIEW} sticky={false} />
            </div>
            <p className="mt-8 mb-4 text-sm text-muted-strong">Signed in (sample user, Phase 7 builds real accounts).</p>
            <div className="rounded-card border border-border" data-testid="header-signed-in">
              <SiteHeader preview={SAMPLE_PREVIEW_SIGNED_IN} sticky={false} />
            </div>
            <div className="h-80" aria-hidden="true" />
          </Section>

          <Section id="brand" title="Brand">
            <p className="mb-4 max-w-2xl text-sm text-muted-strong">
              Official logo from the supplied brand pack (raster PNG, 4:1). <code>Logo</code> links to the homepage and is used by
              every header, menu and footer; <code>BrandLogoImage</code> is the image alone.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <figure className="rounded-card border border-border bg-white p-6">
                <Logo size="footer" priority={false} />
                <figcaption className="mt-3 text-sm text-muted-strong">Light backgrounds (logos/light)</figcaption>
              </figure>
              <figure className="rounded-card bg-[#011a39] p-6">
                <BrandLogoImage size="footer" tone="dark" />
                <figcaption className="mt-3 text-sm text-white">Dark backgrounds (logos/dark)</figcaption>
              </figure>
            </div>
          </Section>

          <Section id="colors" title="Colors">
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {COLORS.map(([name, hex, use]) => (
                <li key={name} className="flex items-center gap-3 rounded-card border border-border p-3">
                  <span aria-hidden="true" className="size-12 shrink-0 rounded-control border border-border" style={{ background: hex }} />
                  <span className="min-w-0 text-sm">
                    <span className="block font-semibold text-heading">
                      {name} <span className="tabular font-normal text-muted-strong">{hex}</span>
                    </span>
                    <span className="block text-muted-strong">{use}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          <Section id="type" title="Typography">
            <div className="space-y-4">
              <p className="text-h1 text-heading">Heading 1, Inter 36/44</p>
              <p className="text-h2 text-heading">Heading 2, Inter 28/36</p>
              <p className="text-h3 text-heading">Heading 3, Inter 20/28</p>
              <p className="max-w-prose">Body, Inter 16/24. Every cent counts.</p>
              <p className="text-sm text-muted-strong">Small, 14/20, secondary text.</p>
              <p className="tabular text-sm">Tabular numbers: 1,234.50 · 98.10 · 7.00</p>
            </div>
          </Section>

          <Section id="buttons" title="Buttons">
            <div className="flex flex-wrap items-center gap-3">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
              <Button variant="link">Link button</Button>
              <ButtonLink href="/" variant="outline">
                Link styled as a button
              </ButtonLink>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button size="sm">Small 36px</Button>
              <Button size="md">Medium 44px</Button>
              <Button size="lg">Large 48px</Button>
              <Button loading>Loading</Button>
              <Button disabled>Disabled</Button>
            </div>
          </Section>

          <Section id="forms" title="Forms">
            <FormDemo />
          </Section>

          <Section id="badges" title="Badges and verification states">
            <div className="flex flex-wrap gap-2">
              <VerificationBadge state="verified" />
              <VerificationBadge state="stale" />
              <VerificationBadge state="unverified" />
              <VerificationBadge state="failed" />
              <VerificationBadge state="expired" />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge>Neutral</Badge>
              <Badge tone="featured">Featured</Badge>
              <Badge tone="info">Info</Badge>
              <Badge tone="brand">Brand</Badge>
              <Badge tone="danger">Danger</Badge>
            </div>
          </Section>

          <Section id="feedback" title="Feedback">
            <div className="grid gap-3 lg:grid-cols-2">
              <Alert tone="info" title="Information">Sample information alert.</Alert>
              <Alert tone="success" title="Success">Sample success alert.</Alert>
              <Alert tone="warning" title="Warning">Sample warning alert.</Alert>
              <Alert tone="error" title="Error">Sample error alert.</Alert>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-6">
              <DialogDemo />
              <ToastDemo />
              <Spinner label="Loading sample" />
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              <Card>
                <div role="status">
                  <span className="sr-only">Loading</span>
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="mt-3 h-4 w-full" />
                  <Skeleton className="mt-2 h-4 w-5/6" />
                </div>
              </Card>
              <Card padded={false}>
                <EmptyState title="No offers yet" description="When this store has verified offers, they appear here." headingLevel={3} />
              </Card>
              <Card padded={false}>
                <ErrorState
                  title="Could not load offers"
                  description="Please try again."
                  headingLevel={3}
                  action={<Button variant="secondary" size="sm">Try again</Button>}
                />
              </Card>
            </div>
          </Section>

          <Section id="navigation" title="Navigation">
            <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Stores", href: "/stores/" }, { label: "A-Sample Store 1" }]} />
            <div className="mt-6">
              <Pagination current={4} total={12} hrefFor={(p) => `/dev/components/?page=${p}`} />
            </div>
          </Section>

          <Section id="content-blocks" title="Content">
            <SectionHeading title="Section heading" description="Optional description under a section heading." action={<Button variant="link">View all</Button>} />
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              <Card>
                <div className="flex items-center gap-3">
                  <MerchantLogo name="A-Sample Store 1" size={48} />
                  <div>
                    <p className="font-semibold text-heading">A-Sample Store 1</p>
                    <p className="text-sm text-muted-strong">Merchant logo fallback (initials) when no logo file exists.</p>
                  </div>
                </div>
              </Card>
              <Prose>
                <h3>Prose block</h3>
                <p>
                  Long-form text such as the verification methodology uses this style. <Link href="/">Links</Link> are underlined.
                </p>
                <ul>
                  <li>List item one</li>
                  <li>List item two</li>
                </ul>
              </Prose>
            </div>
          </Section>
        </Container>

        <section id="footer" aria-labelledby="footer-title" className="scroll-mt-28 border-t border-border pt-10">
          <Container>
            <h2 id="footer-title" className="mb-6 text-h2 text-heading">
              Footer
            </h2>
          </Container>
          <SiteFooter preview={SAMPLE_PREVIEW} />
        </section>
      </main>
    </>
  );
}
