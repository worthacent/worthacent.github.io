import "server-only";
import { getDb } from "@/lib/db/client";
import { getViewer } from "@/lib/auth/viewer";
import { pageAvailability } from "@/features/accounts/page-helpers";
import { listPublishedStoreOptions } from "@/features/stores/repository";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function contributePageData(rawStore: string | string[] | undefined) {
  const availability = await pageAvailability();
  const viewer = availability.ok ? await getViewer() : null;
  const stores = viewer?.emailVerified ? await listPublishedStoreOptions(await getDb()) : [];
  const store = Array.isArray(rawStore) ? rawStore[0] : rawStore;
  const selected = store && SLUG.test(store) && stores.some((s) => s.slug === store) ? store : undefined;
  return { availability, viewer, stores, selected };
}
