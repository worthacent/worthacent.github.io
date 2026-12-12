import "server-only";
import { MongoClient, type Db } from "mongodb";
import { getDbEnv } from "@/lib/env";

/**
 * One MongoClient per Node.js process, reused across requests.
 *
 * The client is stored on `globalThis` so that dev-mode hot reloads (which
 * re-evaluate modules) do not open a new connection pool on every edit.
 * In production the module is evaluated once, so the cache is a simple singleton.
 * MongoDB-dependent code must run on the Node.js runtime (the default for
 * Server Components, Route Handlers and Server Actions).
 */

type MongoCache = { promise?: Promise<MongoClient> };

const globalForMongo = globalThis as typeof globalThis & { __worthacentMongo?: MongoCache };
const cache: MongoCache = (globalForMongo.__worthacentMongo ??= {});

export function getMongoClient(): Promise<MongoClient> {
  if (!cache.promise) {
    const env = getDbEnv();
    const client = new MongoClient(env.MONGODB_URI, {
      appName: "worthacent",
      maxPoolSize: env.MONGODB_MAX_POOL_SIZE,
      serverSelectionTimeoutMS: 10_000,
      // Absent optional fields are omitted from documents instead of being stored as null.
      ignoreUndefined: true,
    });
    cache.promise = client.connect().catch((err: unknown) => {
      // Allow a later call to retry instead of caching the failure forever.
      cache.promise = undefined;
      throw err;
    });
  }
  return cache.promise;
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(getDbEnv().MONGODB_DB);
}

/** Closes the shared client. Used by scripts and tests; not needed in the app. */
export async function closeMongoClient(): Promise<void> {
  const pending = cache.promise;
  cache.promise = undefined;
  if (pending) {
    const client = await pending.catch(() => undefined);
    await client?.close();
  }
}
