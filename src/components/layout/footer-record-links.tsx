import Link from "next/link";
import { connection } from "next/server";
import { routeHref } from "@/config/navigation";
import { getCachedFooterLinks } from "@/features/navigation/footer-data";
import { safeErrorMessage } from "@/lib/errors";

/**
 * Production footer links built from published records (D-058). Rendered only
 * when the destination pages exist (hide-until-built); if the database is
 * unavailable the links are simply omitted.
 */
export async function FooterRecordLinks({ kind, className }: { kind: "stores" | "categories"; className: string }) {
  await connection();
  let items: { name: string; slug: string }[];
  try {
    items = (await getCachedFooterLinks())[kind];
  } catch (err) {
    console.error("[footer]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    return null;
  }
  return items.map((item) => (
    <li key={item.slug}>
      <Link href={routeHref(kind === "stores" ? "store" : "category", { slug: item.slug })} className={className}>
        {item.name}
      </Link>
    </li>
  ));
}
