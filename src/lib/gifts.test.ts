import { describe, expect, it } from "vitest";
import { giftLines, giftTotals } from "./gifts";
import type { GiftItemWithId } from "@/types";

const items: GiftItemWithId[] = [
  { id: "saree", name: "Saree", side: "a", order: 1 },
  { id: "wallet", name: "Wallet", side: "a", order: 2 },
];

describe("gifts", () => {
  it("lists picks in catalogue order and ignores a deleted gift", () => {
    expect(
      giftLines(items, {
        gone: { qty: 1, note: "" },
        wallet: { qty: 2, note: "" },
        saree: { qty: 1, note: "Nalli" },
      }),
    ).toEqual(["Saree — Nalli", "Wallet × 2"]);
  });

  it("totals quantities and skips picks of a deleted household", () => {
    const totals = giftTotals(
      items,
      [
        { id: "h1", name: "One" },
        { id: "h2", name: "Two" },
      ],
      new Map([
        ["h1", { wallet: { qty: 2, note: "" } }],
        ["h2", { wallet: { qty: 1, note: "" } }],
        ["deleted", { wallet: { qty: 9, note: "" } }],
      ]),
    );
    expect(totals.map((t) => t.qty)).toEqual([0, 3]);
    expect(totals[1].families.map((f) => f.name)).toEqual(["One", "Two"]);
  });
});
