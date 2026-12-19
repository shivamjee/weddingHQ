// Arrivals and departures for out-of-town guests (Phase 6) — per PERSON.
//
// Pure, no Firebase. Dates and times are wall-clock strings exactly as on the
// ticket ("2027-12-06", "10:30") — see TravelLeg in src/types/guest.ts for why
// they are never Timestamps. Plain string comparison sorts them correctly.

import type { GuestTravel, TravelLeg } from "@/types";

export const EMPTY_LEG: TravelLeg = { date: "", time: "", mode: null, ref: "", place: "", by: "" };

export function emptyTravel(): GuestTravel {
  return { arrival: { ...EMPTY_LEG }, departure: { ...EMPTY_LEG } };
}

/** A guest document written before Phase 6 has no `travel`; one written with
 *  half a leg filled in is normalised so every field is a string. */
export function travelOf(g: { travel?: Partial<GuestTravel> }): GuestTravel {
  return {
    arrival: { ...EMPTY_LEG, ...(g.travel?.arrival ?? {}) },
    departure: { ...EMPTY_LEG, ...(g.travel?.departure ?? {}) },
  };
}

export function hasLeg(leg: TravelLeg): boolean {
  return Boolean(leg.date || leg.time || leg.mode || leg.ref || leg.place || leg.by);
}

export type LegKind = "arrival" | "departure";

export interface LegRow<G> {
  guest: G;
  leg: TravelLeg;
}

export interface LegDay<G> {
  /** "YYYY-MM-DD", or "" for legs entered without a date yet. */
  date: string;
  rows: LegRow<G>[];
}

/**
 * Everyone arriving (or leaving), grouped by day and sorted by time — the
 * pickup rota. A leg with details but no date still shows, in a trailing
 * "date not known" group, rather than vanishing: "coming by train, date TBC" is
 * real information somebody typed. Untimed rows sort after timed ones within a
 * day; ties break on name so the order is stable.
 */
export function legsByDay<G extends { name: string; travel?: Partial<GuestTravel> }>(
  guests: readonly G[],
  kind: LegKind,
  pickupBy?: string | null,
): LegDay<G>[] {
  const days = new Map<string, LegRow<G>[]>();
  for (const guest of guests) {
    const leg = travelOf(guest)[kind];
    if (!hasLeg(leg)) continue;
    if (pickupBy && leg.by.trim() !== pickupBy) continue;
    const bucket = days.get(leg.date) ?? [];
    bucket.push({ guest, leg });
    days.set(leg.date, bucket);
  }
  return [...days.entries()]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)))
    .map(([date, rows]) => ({
      date,
      rows: rows.sort((x, y) => {
        const tx = x.leg.time || "99:99";
        const ty = y.leg.time || "99:99";
        return tx.localeCompare(ty) || x.guest.name.localeCompare(y.guest.name);
      }),
    }));
}

/** The distinct "picked up by" names, for a filter — so the cousin doing the
 *  station run can see only their own list. */
export function pickupPeople(
  guests: readonly { travel?: Partial<GuestTravel> }[],
  kind: LegKind,
): string[] {
  const seen = new Set<string>();
  for (const g of guests) {
    const by = travelOf(g)[kind].by.trim();
    if (by) seen.add(by);
  }
  return [...seen].sort((a, b) => a.localeCompare(b));
}

/**
 * Who is coming from out of town but has no arrival yet:
 *  - named guests in a travel-needed household with no arrival date, and
 *  - travel-needed households whose people aren't named at all — travel is
 *    per person, so those can't be filled in until someone adds the names.
 */
export function travelGaps<
  H extends { id: string; travelNeeded: boolean; adultCount: number; childCount: number },
  G extends { householdId: string; travel?: Partial<GuestTravel> },
>(households: readonly H[], guests: readonly G[]) {
  const byHousehold = new Map<string, G[]>();
  for (const g of guests) {
    const list = byHousehold.get(g.householdId) ?? [];
    list.push(g);
    byHousehold.set(g.householdId, list);
  }
  const missingArrival: G[] = [];
  const unnamed: { household: H; unnamedHeads: number }[] = [];
  for (const h of households) {
    if (!h.travelNeeded) continue;
    const named = byHousehold.get(h.id) ?? [];
    for (const g of named) if (!travelOf(g).arrival.date) missingArrival.push(g);
    const heads = Math.max(0, (h.adultCount || 0) + (h.childCount || 0) - named.length);
    if (heads > 0) unnamed.push({ household: h, unnamedHeads: heads });
  }
  return { missingArrival, unnamed };
}

/** "2027-12-06" → "Mon, 6 Dec". Built from parts in LOCAL time — the same
 *  UTC-midnight trap src/lib/dates.ts documents. "" → "Date not known". */
export function formatLegDate(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return "Date not known";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

/** One line for a leg: "Mon, 6 Dec · 10:30 · Train 12309 · Patna Jn". */
export function legSummary(leg: TravelLeg, modeLabel: (m: NonNullable<TravelLeg["mode"]>) => string) {
  return [
    leg.date ? formatLegDate(leg.date) : null,
    leg.time || null,
    [leg.mode ? modeLabel(leg.mode) : null, leg.ref || null].filter(Boolean).join(" ") || null,
    leg.place || null,
  ]
    .filter(Boolean)
    .join(" · ");
}
