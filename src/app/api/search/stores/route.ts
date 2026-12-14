import type { Db } from "mongodb";
import { getDb } from "@/lib/db/client";
import { handleStoreSearch, serviceError } from "@/features/navigation/public-api";

export async function GET(request: Request) {
  let db: Db;
  try {
    db = await getDb();
  } catch (err) {
    return serviceError(err);
  }
  return handleStoreSearch(db, request);
}
