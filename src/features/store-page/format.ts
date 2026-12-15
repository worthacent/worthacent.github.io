/** Client-safe money label for store stats ("$15"). */
import { formatMoney } from "@/lib/format";

export function amountLabelClient(a: { amountMinor: number; currency: "USD" }): string {
  return formatMoney(a.amountMinor, a.currency).replace(/\.00$/, "");
}
