// The shagun ledger (Phase 6) — gifts RECEIVED. Pure, no Firebase.
//
// Integer paise in and out, same contract as src/lib/money.ts. Deliberately
// imports nothing from budget.ts or expenses.ts and is imported by neither:
// a gift received is not a budget line and not a balance between members.

import { toPaise, type Paise } from "@/lib/money";
import type { ShagunKind, Side } from "@/types";

type Entry = {
  giverName: string;
  householdId: string | null;
  side: Side;
  eventId: string | null;
  amountPaise: number;
  kind: ShagunKind;
  notes: string;
};

export interface ShagunFilters {
  side: Side | null;
  eventId: string | null;
  kind: ShagunKind | null;
  search: string;
}

export const NO_SHAGUN_FILTERS: ShagunFilters = { side: null, eventId: null, kind: null, search: "" };

export function filterShagun<T extends Entry>(entries: readonly T[], f: ShagunFilters): T[] {
  const q = f.search.trim().toLowerCase();
  return entries.filter((e) => {
    if (f.side && e.side !== f.side) return false;
    if (f.eventId && e.eventId !== f.eventId) return false;
    if (f.kind && e.kind !== f.kind) return false;
    if (q && !`${e.giverName} ${e.notes}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

export interface ShagunSummary {
  entries: number;
  totalPaise: Paise;
  bySide: Record<Side, Paise>;
  byKind: Record<ShagunKind, Paise>;
  /** Gift items, counted — their value is usually unknown (amount 0). */
  giftItems: number;
}

/** Totals for whatever entries are on screen — so, like Guests, every number
 *  respects the active filters by construction. Negative/NaN amounts count as
 *  0 rather than poisoning the total (rules also refuse them). */
export function summariseShagun(entries: readonly Entry[]): ShagunSummary {
  const bySide: Record<Side, number> = { a: 0, b: 0 };
  const byKind: Record<ShagunKind, number> = { cash: 0, upi: 0, cheque: 0, gift: 0 };
  let total = 0;
  let giftItems = 0;
  for (const e of entries) {
    const amount = Number.isInteger(e.amountPaise) && e.amountPaise > 0 ? e.amountPaise : 0;
    total += amount;
    bySide[e.side] += amount;
    byKind[e.kind] += amount;
    if (e.kind === "gift") giftItems += 1;
  }
  return {
    entries: entries.length,
    totalPaise: toPaise(total),
    bySide: { a: toPaise(bySide.a), b: toPaise(bySide.b) },
    byKind: {
      cash: toPaise(byKind.cash),
      upi: toPaise(byKind.upi),
      cheque: toPaise(byKind.cheque),
      gift: toPaise(byKind.gift),
    },
    giftItems,
  };
}

/** Rows for Papa.unparse. Amounts in plain rupees (not "₹1,00,000") so a
 *  spreadsheet can sum the column. */
export function shagunToCsvRows(
  entries: readonly Entry[],
  ctx: {
    sideLabel: (s: Side) => string;
    eventName: (id: string | null) => string;
    kindLabel: (k: ShagunKind) => string;
    householdName: (id: string | null) => string;
  },
): Record<string, string | number>[] {
  return entries.map((e) => ({
    "Given by": e.giverName,
    "On the guest list as": ctx.householdName(e.householdId),
    "Received by": ctx.sideLabel(e.side),
    Event: ctx.eventName(e.eventId),
    How: ctx.kindLabel(e.kind),
    "Amount (₹)": Math.max(0, e.amountPaise) / 100,
    Notes: e.notes,
  }));
}
