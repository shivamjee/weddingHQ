// Gifts we plan to GIVE. Pure, no Firebase. (Gifts received: src/lib/shagun.ts.)

import type { GiftItemWithId, GiftPick } from "@/types";

type Picks = Record<string, GiftPick>;

/** One readable line per chosen gift, in catalogue order: "Wallet × 2 — brown".
 *  Picks whose gift was deleted from the catalogue are dropped. */
export function giftLines(items: readonly GiftItemWithId[], picks: Picks): string[] {
  return items.flatMap((item) => {
    const pick = picks[item.id];
    if (!pick) return [];
    const qty = pick.qty > 1 ? ` × ${pick.qty}` : "";
    return [`${item.name}${qty}${pick.note ? ` — ${pick.note}` : ""}`];
  });
}

export interface GiftTotal {
  item: GiftItemWithId;
  qty: number;
  families: { id: string; name: string; pick: GiftPick }[];
}

/** The shopping list: how many of each gift, and who for. Driven from
 *  `households`, so picks left behind by a deleted household never count. */
export function giftTotals(
  items: readonly GiftItemWithId[],
  households: readonly { id: string; name: string }[],
  picksByHousehold: ReadonlyMap<string, Picks>,
): GiftTotal[] {
  return items.map((item) => {
    const families = households.flatMap((h) => {
      const pick = picksByHousehold.get(h.id)?.[item.id];
      return pick ? [{ id: h.id, name: h.name, pick }] : [];
    });
    return { item, families, qty: families.reduce((n, f) => n + f.pick.qty, 0) };
  });
}
