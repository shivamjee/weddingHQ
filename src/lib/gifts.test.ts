import { describe, expect, it } from "vitest";
import { giftLines, giftSheet, giftTotals } from "./gifts";
import type { GiftItemWithId, GiftPick } from "@/types";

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
        ["h2", { wallet: { qty: 1, note: "", bought: true } }],
        ["deleted", { wallet: { qty: 9, note: "" } }],
      ]),
    );
    expect(totals.map((t) => t.qty)).toEqual([0, 3]);
    expect(totals.map((t) => t.bought)).toEqual([0, 1]);
    expect(totals[1].families.map((f) => f.name)).toEqual(["One", "Two"]);
  });

  it("lays the sheet out as a row per family and a column per gift", () => {
    const rows = giftSheet(
      items,
      [
        { id: "h1", name: "One", side: "a", people: 2 },
        { id: "h2", name: "Two", side: "a", people: 3 },
        { id: "h3", name: "Theirs, with a gift", side: "b", people: 4 },
        { id: "h4", name: "Theirs, without", side: "b", people: 9 },
      ],
      new Map<string, Record<string, GiftPick>>([
        ["h1", { saree: { qty: 1, note: "Nalli", bought: true }, wallet: { qty: 2, note: "" } }],
        ["h3", { wallet: { qty: 2, note: "brown" } }],
      ]),
      "a",
    );
    const values = rows.map((r) => r.map((c) => c.value));
    expect(values).toEqual([
      ["No.", "Names", "People", "Saree", "Wallet", "Still to buy"],
      [1, "One", 2, "Nalli", 2, "Wallet"],
      [2, "Two", 3, "", "", ""],
      [3, "Theirs, with a gift", 4, "", "2 × brown", "Wallet"],
      ["", "Total", 9, 1, 4, ""],
      ["", "Bought", "", 1, 0, ""],
      ["", "Still to buy", "", 0, 4, ""],
    ]);
    const green = rows.flat().filter((c) => c.style === "green");
    expect(green.map((c) => c.value)).toEqual(["Nalli"]);
  });
});
