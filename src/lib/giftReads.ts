// Bounded reads for the gift collections, shared by the three places that need
// them. SECURITY: the where("side") is not optional — firestore.rules rejects a
// query that could return the other side's gifts.

import { getDocs, limit, query, where } from "firebase/firestore";
import { giftItemsCol, householdGiftsCol } from "@/lib/paths";
import type { GiftItemWithId, GiftPick, HouseholdGifts, Side } from "@/types";

/** READ COST: one read per gift in the catalogue — about ten. */
export async function readGiftItems(tenantId: string, side: Side): Promise<GiftItemWithId[]> {
  const snap = await getDocs(query(giftItemsCol(tenantId), where("side", "==", side), limit(100)));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as GiftItemWithId)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

/** READ COST: one read per family with gifts, ≤500. */
export async function readAllPicks(
  tenantId: string,
  side: Side,
): Promise<Map<string, Record<string, GiftPick>>> {
  const snap = await getDocs(
    query(householdGiftsCol(tenantId), where("side", "==", side), limit(500)),
  );
  return new Map(
    snap.docs.map((d) => {
      const g = d.data() as HouseholdGifts;
      return [g.householdId, g.picks ?? {}];
    }),
  );
}
