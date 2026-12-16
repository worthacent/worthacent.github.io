import Link from "next/link";
import { Suspense } from "react";
import { cacheLife } from "next/cache";
import { entityHref, DIRECTORY_LETTERS, footerGroups, isRouteShown, letterA11yLabel, letterLabel, routeHref, type NavOptions } from "@/config/navigation";
import { SITE } from "@/config/site";
import { Container } from "@/components/ui/container";
import { FooterGroup } from "./footer-group";
import { FooterRecordLinks } from "./footer-record-links";
import { Logo } from "./logo";
import type { NavPreview } from "./types";

async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}

const footerLink = "inline-flex min-h-11 items-center text-sm text-muted-strong hover:text-brand-700 hover:underline lg:min-h-9";

/**
 * Layout: accordions below 768px; brand above a two-column link grid from 768px;
 * brand beside four columns from 1024px (D-041).
 *
 * Global footer, Option A (D-029): light #F5F7F8 band. Built only from real
 * content (PHASE2_PROPOSAL §3): groups with no available links are dropped,
 * "Popular stores" and top categories appear only when their pages exist, from
 * published records (D-058). `preview` is passed ONLY by the development showcase.
 */
export function SiteFooter({ preview }: { preview?: NavPreview }) {
  const nav: NavOptions = { includePlanned: preview !== undefined };
  const groups = footerGroups(nav);
  const storeLinks = isRouteShown("store", nav) ? (preview?.stores.slice(0, 5) ?? []) : [];
  const categoryLinks = isRouteShown("category", nav) ? (preview?.categories.slice(0, 5) ?? []) : [];
  // Production: real records, once the store and category pages exist.
  const liveStores = !preview && isRouteShown("store", nav);
  const liveCategories = !preview && isRouteShown("category", nav);
  const lettersShown = isRouteShown("storesLetter", nav);
  const disclosureShown = isRouteShown("affiliateDisclosure", nav);

  return (
    <footer className="mt-auto border-t border-border bg-bg-alt">
      <Container className="py-10">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,16rem)_1fr] lg:gap-12">
          <div>
            <Logo size="footer" />
            <p className="mt-2 text-sm font-medium text-heading">{SITE.tagline}</p>
            <p className="mt-2 text-sm text-muted-strong">{SITE.description}</p>
          </div>

          {groups.length > 0 ? (
            <div className="grid md:grid-cols-2 md:gap-x-10 md:gap-y-8 lg:grid-cols-4 lg:gap-6">
              {groups.map((g) => (
                <FooterGroup key={g.title} title={g.title}>
                  <ul>
                    {g.title === "Stores"
                      ? storeLinks.map((s) => (
                          <li key={s.slug}>
                            <Link href={entityHref("store", { slug: s.slug }, nav)} className={footerLink}>
                              {s.name}
                            </Link>
                          </li>
                        ))
                      : null}
                    {g.title === "Stores" && liveStores ? (
                      <Suspense>
                        <FooterRecordLinks kind="stores" className={footerLink} />
                      </Suspense>
                    ) : null}
                    {g.title === "Categories" && liveCategories ? (
                      <Suspense>
                        <FooterRecordLinks kind="categories" className={footerLink} />
                      </Suspense>
                    ) : null}
                    {g.title === "Categories"
                      ? categoryLinks.map((c) => (
                          <li key={c.slug}>
                            <Link href={entityHref("category", { slug: c.slug }, nav)} className={footerLink}>
                              {c.name}
                            </Link>
                          </li>
                        ))
                      : null}
                    {g.links.map((l) => (
                      <li key={l.id}>
                        <Link href={l.href} className={footerLink}>
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </FooterGroup>
              ))}
            </div>
          ) : null}
        </div>

        {lettersShown ? (
          // Hidden on a page that already shows the homepage "Browse stores A–Z" section
          // (#home-az-title), so the same directory never appears twice in a row (owner, Phase 3 review).
          <nav aria-label="Browse stores by letter" className="mt-8 border-t border-border pt-6 [body:has(#home-az-title)_&]:hidden">
            <h2 className="text-sm font-semibold text-heading">Browse stores</h2>
            <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1 md:flex md:flex-wrap">
              {DIRECTORY_LETTERS.map((l) => (
                <li key={l}>
                  <Link
                    href={routeHref("storesLetter", { letter: l })}
                    aria-label={letterA11yLabel(l)}
                    className="flex size-11 items-center justify-center rounded-control text-sm font-medium text-heading hover:bg-white hover:text-brand-700 lg:size-9"
                  >
                    {letterLabel(l)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        <div className="mt-8 space-y-2 border-t border-border pt-6 text-sm text-muted-strong">
          <p>
            WorthACent may earn a commission when you buy through links on this site.
            {disclosureShown ? (
              <>
                {" "}
                <Link href={routeHref("affiliateDisclosure")} className="font-medium text-brand-700 underline underline-offset-2">
                  Learn more
                </Link>
                .
              </>
            ) : null}
          </p>
          {/* Approved wording (D-060). The legal company name and social links stay hidden until confirmed (D-036). */}
          <p>All third-party trademarks, logos, and brand names belong to their respective owners.</p>
          <p>
            © <CopyrightYear /> WorthACent
          </p>
        </div>
      </Container>
    </footer>
  );
}
