import { describe, expect, it } from "vitest";
import { formatLegDate, legsByDay, pickupPeople, travelGaps, travelOf } from "./travel";
import type { TravelLeg } from "@/types";

const leg = (over: Partial<TravelLeg>): TravelLeg => ({
  date: "",
  time: "",
  mode: null,
  ref: "",
  place: "",
  by: "",
  ...over,
});

describe("legsByDay — the pickup rota", () => {
  const guests = [
    { name: "Rohit", travel: { arrival: leg({ date: "2027-12-06", time: "14:00", by: "Chintu" }) } },
    { name: "Asha", travel: { arrival: leg({ date: "2027-12-06", time: "09:15", by: "Bablu" }) } },
    { name: "Nanu", travel: { arrival: leg({ date: "2027-12-05" }) } },
    { name: "Mausi", travel: { arrival: leg({ mode: "train" }) } }, // date not known yet
    { name: "Local", travel: undefined },
  ];

  it("groups by day in date order, sorts by time, and keeps undated legs at the end", () => {
    const days = legsByDay(guests, "arrival");
    expect(days.map((d) => d.date)).toEqual(["2027-12-05", "2027-12-06", ""]);
    expect(days[1].rows.map((r) => r.guest.name)).toEqual(["Asha", "Rohit"]);
    expect(days[2].rows[0].guest.name).toBe("Mausi");
  });

  it("filters to one person's pickups", () => {
    const days = legsByDay(guests, "arrival", "Chintu");
    expect(days.flatMap((d) => d.rows.map((r) => r.guest.name))).toEqual(["Rohit"]);
    expect(pickupPeople(guests, "arrival")).toEqual(["Bablu", "Chintu"]);
  });
});

describe("travelGaps", () => {
  it("finds named people with no arrival and households with nobody named", () => {
    const gaps = travelGaps(
      [
        { id: "h1", travelNeeded: true, adultCount: 3, childCount: 0 },
        { id: "h2", travelNeeded: false, adultCount: 2, childCount: 0 },
      ],
      [
        { householdId: "h1", travel: { arrival: leg({ date: "2027-12-06" }) } },
        { householdId: "h1" },
        { householdId: "h2" },
      ],
    );
    expect(gaps.missingArrival).toHaveLength(1);
    expect(gaps.unnamed).toEqual([
      { household: { id: "h1", travelNeeded: true, adultCount: 3, childCount: 0 }, unnamedHeads: 1 },
    ]);
  });
});

describe("dates stay wall-clock", () => {
  it("formats a date without shifting it a day through UTC", () => {
    expect(formatLegDate("2027-12-06")).toContain("6");
    expect(formatLegDate("2027-12-06")).toMatch(/Dec/);
    expect(formatLegDate("")).toBe("Date not known");
  });

  it("normalises a half-filled travel map to strings", () => {
    expect(travelOf({ travel: { arrival: leg({ date: "2027-12-06" }) } }).departure.date).toBe("");
  });
});
