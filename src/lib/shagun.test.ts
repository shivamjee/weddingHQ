import { describe, expect, it } from "vitest";
import { filterShagun, NO_SHAGUN_FILTERS, summariseShagun } from "./shagun";
import type { ShagunKind, Side } from "@/types";

const e = (over: Partial<{ giverName: string; side: Side; kind: ShagunKind; amountPaise: number; eventId: string | null; notes: string }>) => ({
  giverName: "Sharma ji",
  householdId: null,
  side: "a" as Side,
  eventId: null,
  amountPaise: 510000, // ₹5,100
  kind: "cash" as ShagunKind,
  notes: "",
  ...over,
});

describe("summariseShagun", () => {
  it("totals by side and kind in integer paise, counting gift items separately", () => {
    const s = summariseShagun([
      e({}),
      e({ side: "b", kind: "upi", amountPaise: 1100000 }),
      e({ kind: "gift", amountPaise: 0, notes: "Silver coin" }),
    ]);
    expect(s.totalPaise).toBe(1610000);
    expect(s.bySide).toEqual({ a: 510000, b: 1100000 });
    expect(s.byKind.upi).toBe(1100000);
    expect(s.giftItems).toBe(1);
  });

  it("never lets a bad amount poison the total", () => {
    expect(summariseShagun([e({ amountPaise: -500 }), e({ amountPaise: 1.5 })]).totalPaise).toBe(0);
  });
});

describe("filterShagun", () => {
  it("searches giver and notes, and filters by side", () => {
    const list = [e({ giverName: "Verma", notes: "envelope 12" }), e({ side: "b" })];
    expect(filterShagun(list, { ...NO_SHAGUN_FILTERS, search: "envelope" })).toHaveLength(1);
    expect(filterShagun(list, { ...NO_SHAGUN_FILTERS, side: "b" })).toHaveLength(1);
  });
});
