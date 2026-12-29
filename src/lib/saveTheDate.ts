// Public Save the Date (/save-the-date/{id}). Pure helpers, no Firestore.
//
// The names and date are hardcoded HERE on purpose — a deliberate exception to
// CLAUDE.md's "never hardcode a person's name, read the tenant doc" rule. This
// page is public (no sign-in), and reading `tenants/shivam-swara` would mean
// opening Firestore rules to anonymous reads. Hardcoding costs zero reads and
// exposes nothing beyond what the card itself shows.
export const WEDDING = {
  // The one tenant this card belongs to — Home links to it only there.
  tenantId: "shivam-swara",
  // Midnight IST on the wedding day — the countdown target. Time of day isn't
  // fixed yet, so the calendar entry is an all-day event.
  startsAt: new Date("2027-12-08T00:00:00+05:30"),
  dateLabel: "8 December 2027",
  weekdayLabel: "Wednesday",
  // Shown only once the date is revealed, like the date itself.
  venue: "The Wave International",
  city: "Jamshedpur",
  // YYYYMMDD, all-day: end is the (exclusive) next day.
  calStart: "20271208",
  calEnd: "20271209",
  details: "Save the date! Formal invitation and details to follow.",
} as const;

// The card exists in two versions, one per family: whose name comes first, and
// which days that family's guests are invited for. Both are read from here, so
// there is one page and one set of code. Which link gets which: save-the-date/versions.ts.
export type CardNames = { partnerA: string; partnerB: string; shortNames: string; days: string };

export const SWARA_FIRST: CardNames = {
  partnerA: "Swara Singh",
  partnerB: "Shivam Jee",
  shortNames: "Swara & Shivam",
  days: "7–8 December",
};
export const SHIVAM_FIRST: CardNames = {
  partnerA: SWARA_FIRST.partnerB,
  partnerB: SWARA_FIRST.partnerA,
  shortNames: "Shivam & Swara",
  days: "6–8 December",
};

export type Countdown = { days: number; hours: number; minutes: number; seconds: number };

export function countdown(now: Date, target: Date = WEDDING.startsAt): Countdown {
  const total = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

export function googleCalendarUrl(names: CardNames): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${names.shortNames} — Wedding`,
    dates: `${WEDDING.calStart}/${WEDDING.calEnd}`,
    details: WEDDING.details,
    location: `${WEDDING.venue}, ${WEDDING.city}, India`,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

// Served by save-the-date/[id]/calendar — iOS Safari opens a .ics link straight into
// "Add to Calendar"; macOS/Outlook open it in their calendar app. The UID is the
// same for both versions, so a guest with both links gets one event.
export function icsFile(names: CardNames): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//weddingHQ//Save the Date//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    "UID:shivam-swara-wedding-20271208@weddinghq",
    "DTSTAMP:20261031T000000Z",
    `DTSTART;VALUE=DATE:${WEDDING.calStart}`,
    `DTEND;VALUE=DATE:${WEDDING.calEnd}`,
    `SUMMARY:${names.shortNames} — Wedding`,
    // Commas are separators in .ics text, so they must be escaped.
    `LOCATION:${WEDDING.venue}\\, ${WEDDING.city}\\, India`,
    `DESCRIPTION:${WEDDING.details}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

// The app's own buttons open the Swara-first version. The other id lives only in
// save-the-date/versions.ts: this file is sent to the browser, that one isn't.
export const SWARA_FIRST_ID = "neds5v8u75";
// Links from inside the app add this, so the page shows a small way back —
// an installed iPhone PWA has no browser back button. The shareable link stays clean.
export const SAVE_THE_DATE_FROM_APP = `/save-the-date/${SWARA_FIRST_ID}?from=app`;
