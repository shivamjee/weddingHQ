import { describe, expect, it } from "vitest";
import { namesForLink } from "@/app/save-the-date/versions";
import {
  SHIVAM_FIRST,
  SWARA_FIRST,
  SWARA_FIRST_ID,
  WEDDING,
  countdown,
  googleCalendarUrl,
  icsFile,
} from "./saveTheDate";

describe("countdown", () => {
  it("splits the remaining time into d/h/m/s", () => {
    const now = new Date(WEDDING.startsAt.getTime() - ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000);
    expect(countdown(now)).toEqual({ days: 2, hours: 3, minutes: 4, seconds: 5 });
  });

  it("clamps to zero once the day has arrived", () => {
    const after = new Date(WEDDING.startsAt.getTime() + 60_000);
    expect(countdown(after)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});

describe("googleCalendarUrl", () => {
  it("is an all-day event on 8 Dec 2027", () => {
    const url = new URL(googleCalendarUrl(SWARA_FIRST));
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("dates")).toBe("20271208/20271209");
  });
});

describe("venue", () => {
  it("is the location in both calendars", () => {
    const place = "The Wave International, Jamshedpur, India";
    expect(new URL(googleCalendarUrl(SWARA_FIRST)).searchParams.get("location")).toBe(place);
    expect(icsFile(SWARA_FIRST)).toContain(`LOCATION:${place.replaceAll(",", "\\,")}\r\n`);
  });
});

describe("the two versions", () => {
  it("gives each family its own days", () => {
    expect(SHIVAM_FIRST.days).toBe("6–8 December");
    expect(SWARA_FIRST.days).toBe("7–8 December");
  });
  it("serves Swara first on the link the app opens, and nothing on a guessed id", () => {
    expect(namesForLink(SWARA_FIRST_ID)).toBe(SWARA_FIRST);
    expect(namesForLink("shivam")).toBeUndefined();
  });

  it("puts the names in the same order in both calendars", () => {
    expect(icsFile(SHIVAM_FIRST)).toContain("SUMMARY:Shivam & Swara — Wedding\r\n");
    expect(new URL(googleCalendarUrl(SHIVAM_FIRST)).searchParams.get("text")).toBe(
      "Shivam & Swara — Wedding",
    );
  });
});
