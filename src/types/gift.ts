import type { Side } from "./common";

/**
 * tenants/{tenantId}/giftItems/{id} — one kind of gift a side plans to GIVE
 * ("Saree", "Wallet"). Families point at it by id, so a rename or a delete here
 * shows up on every family at once with no other write.
 *
 * SECURITY: unlike the rest of a wedding's data, this and HouseholdGifts are
 * private to one side IN firestore.rules, not merely hidden in the UI. Always
 * query with where("side", "==", mySide) — the rules reject anything wider.
 *
 * Not to be confused with `shagun`, which is gifts RECEIVED.
 */
export interface GiftItem {
  name: string;
  side: Side; // whose gifts these are — the side GIVING
  order: number;
}

export interface GiftItemWithId extends GiftItem {
  id: string;
}

export interface GiftPick {
  qty: number;
  note: string; // "Size M", "Dash & Dot", "Mummy Nalli"
  /** All `qty` of them are bought. Absent on picks made before this existed. */
  bought?: boolean;
}

/**
 * tenants/{tenantId}/householdGifts/{side}__{householdId} — what `side` is
 * giving that family. A separate document rather than a field on the household
 * because rules cannot hide a single field, and households are readable by both
 * sides. `side` is the GIVER, not the household's own side, so each side can
 * plan a gift for the other's relatives without the other seeing it.
 */
export interface HouseholdGifts {
  side: Side;
  householdId: string;
  /** Keyed by GiftItem id. A key whose item was deleted is simply ignored. */
  picks: Record<string, GiftPick>;
}
