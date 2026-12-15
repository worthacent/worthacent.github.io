import type { Db } from "mongodb";
import { getDb } from "@/lib/db/client";
import { handleCategoryMenu, serviceError } from "@/features/navigation/public-api";

export async function GET(request: Request) {
  let db: Db;
  try {
    db = await getDb();
  } catch (err) {
    return serviceError(err);
  }
  return handleCategoryMenu(db, request);
}
