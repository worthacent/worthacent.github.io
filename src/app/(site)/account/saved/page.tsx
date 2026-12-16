import type { Metadata } from "next";
import Link from "next/link";
import { ObjectId } from "mongodb";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireViewer } from "@/lib/auth/viewer";
import { listSavedItems, type SavedListItem } from "@/features/saved/repository";
import { AccountHeading, AccountLoading, shortDate } from "@/components/account/account-page";
import { UnsaveButton } from "@/components/account/account-forms";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Saved", robots: { index: false, follow: false } };

export default function SavedPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Saved />
    </Suspense>
  );
}

const GROUPS: { kind: SavedListItem["kind"]; title: string }[] = [
  { kind: "coupon", title: "Coupons" },
  { kind: "deal", title: "Deals" },
  { kind: "store", title: "Stores" },
];

function itemLink(i: SavedListItem): { href: string; label: string; meta: string; id: string } {
  if (i.kind === "store") return { href: `/store/${i.slug}/`, label: i.name, meta: `Saved ${shortDate(i.savedAt)}`, id: i.slug };
  if (i.kind === "coupon") return { href: `/store/${i.storeSlug}/?offer=${i.offerId}`, label: i.title, meta: `${i.storeName} · saved ${shortDate(i.savedAt)}`, id: i.offerId };
  return { href: `/deal/${i.slug}/`, label: i.title, meta: `${i.storeName} · saved ${shortDate(i.savedAt)}`, id: i.publicId };
}

async function Saved() {
  const viewer = await requireViewer("/account/saved/");
  const items = await listSavedItems(await getDb(), new ObjectId(viewer.userId));
  return (
    <>
      <AccountHeading title="Saved" description="Coupons, deals and stores you saved. Ended offers are marked." />
      {items.length === 0 ? (
        <EmptyState
          title="Nothing saved yet"
          description="Use the Save button on a store, coupon or deal to keep it here."
          action={<ButtonLink href="/stores/">Browse stores</ButtonLink>}
        />
      ) : (
        <div className="flex flex-col gap-8">
          {GROUPS.map((g) => {
            const list = items.filter((i) => i.kind === g.kind);
            if (!list.length) return null;
            return (
              <section key={g.kind} aria-labelledby={`saved-${g.kind}`}>
                <h2 id={`saved-${g.kind}`} className="text-h3 mb-3">
                  {g.title} <span className="text-muted-strong">({list.length})</span>
                </h2>
                <ul className="divide-y divide-border rounded-card border border-border bg-white">
                  {list.map((i) => {
                    const l = itemLink(i);
                    return (
                      <li key={`${i.kind}-${l.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                        <div className="min-w-0">
                          {i.live ? (
                            <Link href={l.href} className="font-medium break-words text-heading underline-offset-2 hover:text-brand-700 hover:underline">
                              {l.label}
                            </Link>
                          ) : (
                            <span className="font-medium break-words text-muted-strong">{l.label}</span>
                          )}{" "}
                          {i.live ? null : <Badge tone="neutral">Ended</Badge>}
                          <p className="text-sm text-muted-strong">{l.meta}</p>
                        </div>
                        <UnsaveButton kind={i.kind} id={l.id} label={l.label} />
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
