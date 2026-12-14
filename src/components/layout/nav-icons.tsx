import { BadgePercent, Flame, Gift, LayoutGrid, PenLine, Store, TicketPlus } from "lucide-react";
import type { PrimaryNavId } from "@/config/navigation";

const PRIMARY = { stores: Store, categories: LayoutGrid, deals: BadgePercent, holidays: Gift } as const;
const SUBMIT = { deal: Flame, review: PenLine, coupon: TicketPlus } as const;

export function PrimaryIcon({ id, className = "size-5" }: { id: PrimaryNavId; className?: string }) {
  const Icon = PRIMARY[id];
  return <Icon aria-hidden="true" className={className} />;
}

export function SubmitIcon({ kind, className = "size-5" }: { kind: keyof typeof SUBMIT; className?: string }) {
  const Icon = SUBMIT[kind];
  return <Icon aria-hidden="true" className={className} />;
}
