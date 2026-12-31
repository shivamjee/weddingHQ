// Bounded reads for the gift collections, plus the one write both gift screens
// share. SECURITY: the where("side") is not optional — firestore.rules rejects a
// query that could return the other side's gifts.

import { deleteField, getDocs, limit, query, setDoc, where } from "firebase/firestore";
import { giftItemsCol, householdGiftsCol, householdGiftsDoc } from "@/lib/paths";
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

/** Merge-writes ONE gift for one family (null removes it), so two people
 *  choosing at once don't overwrite each other's other gifts. */
export function writePick(
  tenantId: string,
  side: Side,
  householdId: string,
  giftId: string,
  pick: GiftPick | null,
): Promise<void> {
  return setDoc(
    householdGiftsDoc(tenantId, side, householdId),
    { side, householdId, picks: { [giftId]: pick ?? deleteField() } },
    { merge: true },
  );
}
