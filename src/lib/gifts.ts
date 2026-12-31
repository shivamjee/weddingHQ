// Gifts we plan to GIVE. Pure, no Firebase. (Gifts received: src/lib/shagun.ts.)

import type { GiftItemWithId, GiftPick, Side } from "@/types";
import type { XlsxCell } from "@/lib/xlsx";

type Picks = Record<string, GiftPick>;

/** "Wallet × 2 — brown" */
export function giftLine(item: GiftItemWithId, pick: GiftPick): string {
  const qty = pick.qty > 1 ? ` × ${pick.qty}` : "";
  return `${item.name}${qty}${pick.note ? ` — ${pick.note}` : ""}`;
}

/** One readable line per chosen gift, in catalogue order.
 *  Picks whose gift was deleted from the catalogue are dropped. */
export function giftLines(items: readonly GiftItemWithId[], picks: Picks): string[] {
  return items.flatMap((item) => {
    const pick = picks[item.id];
    return pick ? [giftLine(item, pick)] : [];
  });
}

export interface GiftTotal {
  item: GiftItemWithId;
  qty: number;
  /** How many of `qty` are already bought. */
  bought: number;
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
    const sum = (list: typeof families) => list.reduce((n, f) => n + f.pick.qty, 0);
    return {
      item,
      families,
      qty: sum(families),
      bought: sum(families.filter((f) => f.pick.bought)),
    };
  });
}

/** The gift spreadsheet: a row per family, a column per gift, green = bought —
 *  the layout and colour the family already kept by hand. A cell is the detail
 *  if there is one, else the number. Lists every family on the giving side,
 *  gifts or not, plus any of the other side's that has one. */
export function giftSheet(
  items: readonly GiftItemWithId[],
  households: readonly { id: string; name: string; side: Side; people: number }[],
  picksByHousehold: ReadonlyMap<string, Picks>,
  side: Side,
): XlsxCell[][] {
  const chosen = (id: string) => items.filter((i) => picksByHousehold.get(id)?.[i.id]);
  const listed = households.filter((h) => h.side === side || chosen(h.id).length > 0);
  const bold = (value: string | number): XlsxCell => ({ value, style: "bold" });

  const giftCell = (pick: GiftPick | undefined): XlsxCell => {
    if (!pick) return { value: "" };
    const detail = pick.qty > 1 ? `${pick.qty} × ${pick.note}` : pick.note;
    return { value: pick.note ? detail : pick.qty, style: pick.bought ? "green" : undefined };
  };
  const rows = listed.map((h, index): XlsxCell[] => {
    const picks = picksByHousehold.get(h.id) ?? {};
    const left = chosen(h.id).filter((i) => !picks[i.id].bought);
    return [
      { value: index + 1 },
      { value: h.name },
      { value: h.people },
      ...items.map((i) => giftCell(picks[i.id])),
      { value: left.map((i) => i.name).join(", ") },
    ];
  });

  const totals = giftTotals(items, listed, picksByHousehold);
  const footer = (label: string, people: number | "", count: (t: GiftTotal) => number) =>
    ["", label, people, ...totals.map(count), ""].map(bold);
  return [
    ["No.", "Names", "People", ...items.map((i) => i.name), "Still to buy"].map(bold),
    ...rows,
    footer(
      "Total",
      listed.reduce((n, h) => n + h.people, 0),
      (t) => t.qty,
    ),
    footer("Bought", "", (t) => t.bought),
    footer("Still to buy", "", (t) => t.qty - t.bought),
  ];
}
