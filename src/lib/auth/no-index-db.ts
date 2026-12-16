import type { Collection, Db } from "mongodb";

/**
 * A view of the database for the Better Auth adapter in which index builds do
 * nothing. Better Auth 1.7's MongoDB adapter creates its own indexes for the
 * account tables when it starts and before writes. This app's schema
 * (src/lib/db/indexes.ts, applied only by `npm run db:init`) owns every index:
 * - their versions conflict with ours (same keys, other names), and
 * - a createIndex on a missing collection would create that collection,
 *   bypassing the approval step for schema changes (D-071).
 * Every other operation passes through to the real driver objects unchanged.
 */
export function withoutIndexBuilds(db: Db): Db {
  const collections = new Map<string, Collection>();
  const wrap = (c: Collection): Collection =>
    new Proxy(c, {
      get(target, prop, receiver) {
        if (prop === "createIndex" || prop === "createIndexes") {
          return async () => (prop === "createIndex" ? "skipped" : []);
        }
        const value: unknown = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === "collection") {
        return (name: string, options?: Parameters<Db["collection"]>[1]) => {
          if (options) return wrap(target.collection(name, options));
          let c = collections.get(name);
          if (!c) collections.set(name, (c = wrap(target.collection(name))));
          return c;
        };
      }
      const value: unknown = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
