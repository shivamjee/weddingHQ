import type { Timestamp } from "firebase/firestore";
import type { Paise } from "@/lib/money";
import type { Side } from "./common";

/** How it was given. "gift" is an item (jewellery, a sari) rather than money —
 *  its amount may be 0 and the item goes in `notes`. */
export type ShagunKind = "cash" | "upi" | "cheque" | "gift";

export const SHAGUN_KINDS: readonly ShagunKind[] = ["cash", "upi", "cheque", "gift"];

export const SHAGUN_KIND_LABELS: Record<ShagunKind, string> = {
  cash: "Cash",
  upi: "UPI / bank",
  cheque: "Cheque",
  gift: "Gift item",
};

/**
 * tenants/{tenantId}/shagun/{id} — one gift RECEIVED (Phase 6). The notebook
 * families keep of who gave how much, so it can be returned in kind at that
 * family's own functions later.
 *
 * NOT an expense and never part of a budget or balance: nothing in
 * src/lib/budget.ts or src/lib/expenses.ts reads this collection, and this
 * collection never reads theirs. It is a ledger of its own.
 *
 * `householdId` links to the guest list when the giver is on it (so the
 * household's profile can show "gave ₹5,100") but is optional — plenty of
 * envelopes come from people nobody put on the list. `giverName` is therefore
 * always filled in, copied from the household at entry time.
 *
 * SECURITY: member read/write, like every other planning collection;
 * firestore.rules validates the money shape (integer paise, ≥ 0) and the two
 * enums. Side scoping for family (only their own side's envelopes) is a VIEW
 * filter, same as Guests/Budget — useTenant().canSeeBothSides.
 */
export interface Shagun {
  giverName: string;
  householdId: string | null;
  side: Side; // whose family received it
  eventId: string | null;
  amountPaise: Paise;
  kind: ShagunKind;
  notes: string; // the item, "from Bhopal mama", "envelope #23"
  createdBy: string; // uid
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ShagunWithId extends Shagun {
  id: string;
}
