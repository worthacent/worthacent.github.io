import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { requireAdmin } from "@/lib/auth/viewer";
import { getHomepageSettingsDoc, HOME_SECTION_KEYS, HOME_SECTION_LABELS, RANKING_GROUPS } from "@/features/home/settings";
import {
  GROUP_LABELS,
  homepageFormValues,
  LIMIT_KEYS,
  LIMIT_LABELS,
  LIMIT_MAX,
  MAX_PINNED,
  THRESHOLD_KEYS,
  THRESHOLD_LABELS,
  THRESHOLD_MAX,
  WEIGHT_KEYS,
  WEIGHT_LABELS,
} from "@/features/admin/homepage/form";
import { mediaPickerData } from "@/features/media/picker";
import { oneParam } from "@/features/admin/catalog/shared";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { HomepageSettingsForm, type HomepageFormConfig } from "@/components/admin/homepage-form";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Homepage", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const CONFIG: HomepageFormConfig = {
  thresholds: THRESHOLD_KEYS.map((k) => ({ name: `threshold_${k}`, label: THRESHOLD_LABELS[k], max: THRESHOLD_MAX })),
  limits: LIMIT_KEYS.map((k) => ({ name: `limit_${k}`, label: LIMIT_LABELS[k], max: LIMIT_MAX[k] })),
  weights: WEIGHT_KEYS.map((k) => ({ name: `weight_${k}`, label: WEIGHT_LABELS[k] })),
  groupFields: RANKING_GROUPS.map((_, i) => `group_${i + 1}`),
  groups: RANKING_GROUPS.map((g) => ({ value: g, label: GROUP_LABELS[g] })),
  sections: HOME_SECTION_KEYS.map((k) => ({ value: k, label: HOME_SECTION_LABELS[k] })),
  maxPinned: MAX_PINNED,
};

export default function HomepageSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <HomepageSettings searchParams={searchParams} />
    </Suspense>
  );
}

async function HomepageSettings({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("homepage.manage");
  const sp = await searchParams;
  const db = await getDb();
  const current = await getHomepageSettingsDoc(db);
  const [banners, featuredStores, featuredCoupons, featuredDeals, categories] = await Promise.all([
    mediaPickerData(db, "banner", current.settings.banner?.mediaId),
    col(db, "stores")
      .find({ featuredOnHome: true }, { projection: { name: 1, publicId: 1, status: 1, featuredOrder: 1 } })
      .sort({ featuredOrder: 1, name: 1 })
      .limit(50)
      .toArray(),
    col(db, "coupons").countDocuments({ featured: true, status: "published" }),
    col(db, "deals").countDocuments({ featured: true, status: "published" }),
    col(db, "categories")
      .find({ status: "published", parentId: { $exists: false } }, { projection: { name: 1 } })
      .sort({ order: 1, name: 1 })
      .limit(current.settings.limits.categoryTabs)
      .toArray(),
  ]);
  const initial = homepageFormValues(current.settings, current.updatedAt, banners?.current || null);

  return (
    <>
      <AdminHeading title="Homepage" description="What the homepage shows and in what order. Changes appear on the homepage within a few seconds." />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      {!current.valid ? (
        <Alert tone="warning">The saved homepage settings could not be read, so the homepage uses the approved defaults. Saving this form replaces them.</Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <HomepageSettingsForm initial={initial} config={CONFIG} banners={banners?.options ?? null} />
        </div>

        <aside aria-labelledby="hp-featured" className="flex min-w-0 flex-col gap-5">
          <section className="rounded-card border border-border bg-white p-4">
            <h2 id="hp-featured" className="text-h3">
              Featured content
            </h2>
            <p className="mt-1 text-sm text-muted-strong">Set on each record. The homepage shows a featured item only when it qualifies (published, live, enough records).</p>

            <h3 className="mt-4 text-sm font-semibold text-heading">Featured stores</h3>
            {featuredStores.length ? (
              <ol className="mt-1 flex flex-col gap-1 text-sm">
                {featuredStores.map((s) => (
                  <li key={s.publicId}>
                    <Link href={`/admin/stores/${s.publicId}/`} className={tableLink}>
                      {s.name}
                    </Link>
                    <span className="text-muted">
                      {" "}
                      · order {s.featuredOrder ?? "—"}
                      {s.status !== "published" ? " · not published" : ""}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-1 text-sm text-muted-strong">None. Mark a store “Featured on the homepage” in its editor.</p>
            )}

            <h3 className="mt-4 text-sm font-semibold text-heading">Featured offers</h3>
            <ul className="mt-1 flex flex-col gap-1 text-sm">
              <li>
                <Link href="/admin/coupons/" className={tableLink}>
                  Published featured coupons
                </Link>
                : {featuredCoupons}
              </li>
              <li>
                <Link href="/admin/deals/" className={tableLink}>
                  Published featured deals
                </Link>
                : {featuredDeals}
              </li>
            </ul>

            <h3 className="mt-4 text-sm font-semibold text-heading">Category order</h3>
            {categories.length ? (
              <ol className="mt-1 list-decimal pl-5 text-sm">
                {categories.map((c) => (
                  <li key={c._id.toHexString()}>{c.name}</li>
                ))}
              </ol>
            ) : (
              <p className="mt-1 text-sm text-muted-strong">No published categories.</p>
            )}
            <p className="mt-1 text-sm">
              <Link href="/admin/categories/" className={tableLink}>
                Change the order in Categories
              </Link>
            </p>

            <h3 className="mt-4 text-sm font-semibold text-heading">Articles</h3>
            <p className="mt-1 text-sm text-muted-strong">Articles are not built yet, so the guides section stays hidden.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
