// Invitations over WhatsApp: who has been sent what, who has replied, and the
// per-event confirmed headcount (Phase 6).
//
// Pure, no Firebase — same contract as src/lib/guests.ts. Works on the
// household, which is the invitation unit (FEATURES.md §4.1): one WhatsApp
// message per family, one reply per family.
//
// THE RULE: replies never rewrite the planned counts. `rsvp[eventId].heads` is
// "how many are actually coming", kept beside `adultCount`/`childCount`, and
// every number here that says "confirmed" reads it, while every planning number
// elsewhere keeps reading the planned counts.
//
// Replies only count for events the household is CURRENTLY invited to. If
// someone is moved from "all three days" to "reception only" after replying,
// their old mehendi "yes" stops counting rather than haunting the mehendi total.

import type { RsvpEntry, RsvpStatus } from "@/types";

type Invitable = {
  adultCount: number;
  childCount: number;
  eventIds: readonly string[];
  saveTheDateSentAt?: unknown;
  invitationSentAt?: unknown;
  rsvp?: Readonly<Record<string, RsvpEntry>>;
};

function count(n: number | null | undefined): number {
  const value = Math.trunc(n || 0);
  return value > 0 ? value : 0;
}

function planned(h: { adultCount: number; childCount: number }): number {
  return count(h.adultCount) + count(h.childCount);
}

/** The replies that still matter: only events the household is invited to. */
export function activeReplies(h: Invitable): Record<string, RsvpEntry> {
  const out: Record<string, RsvpEntry> = {};
  for (const eventId of h.eventIds) {
    const entry = h.rsvp?.[eventId];
    if (entry) out[eventId] = entry;
  }
  return out;
}

/** One word for the whole household, for a list row and a filter.
 *  - "awaiting": invited to something, answered nothing yet
 *  - "yes":      coming to at least one event
 *  - "no":       answered every invited event, and declined them all
 *  - "maybe":    answered, nothing firm either way
 *  - "none":     not invited to any event — nothing to reply to */
export type HouseholdReply = "none" | "awaiting" | "yes" | "no" | "maybe";

export function householdReply(h: Invitable): HouseholdReply {
  if (h.eventIds.length === 0) return "none";
  const replies = Object.values(activeReplies(h));
  if (replies.length === 0) return "awaiting";
  if (replies.some((r) => r.status === "yes")) return "yes";
  if (replies.length === h.eventIds.length && replies.every((r) => r.status === "no")) return "no";
  return "maybe";
}

/** Events invited to but not yet answered — the chase list's "still to hear
 *  about" for one family. */
export function unansweredEventIds(h: Invitable): string[] {
  return h.eventIds.filter((id) => !h.rsvp?.[id]);
}

/** "Yes to everything, all of us" — the one-tap reply, which is most replies. */
export function yesToAll(h: Invitable): Record<string, RsvpEntry> {
  const out: Record<string, RsvpEntry> = { ...(h.rsvp ?? {}) };
  for (const eventId of h.eventIds) out[eventId] = { status: "yes", heads: planned(h) };
  return out;
}

/** Set one event's reply. Picking "yes"/"maybe" without a number defaults to the
 *  planned head count; "no" stores 0. `null` clears the reply (back to awaiting). */
export function setReply(
  h: Invitable,
  eventId: string,
  status: RsvpStatus | null,
  heads?: number,
): Record<string, RsvpEntry> {
  const out: Record<string, RsvpEntry> = { ...(h.rsvp ?? {}) };
  if (status === null) {
    delete out[eventId];
    return out;
  }
  const keep = out[eventId]?.heads;
  out[eventId] = {
    status,
    heads: status === "no" ? 0 : count(heads ?? (keep && keep > 0 ? keep : planned(h))),
  };
  return out;
}

// ---- filters -----------------------------------------------------------------

/** The chase-list questions, as one filter axis on the Guests screen. */
export type InviteFilter = "std_unsent" | "invite_unsent" | "awaiting" | "yes" | "no";

export const INVITE_FILTER_LABELS: Record<InviteFilter, string> = {
  std_unsent: "Save the date not sent",
  invite_unsent: "Invitation not sent",
  awaiting: "Awaiting reply",
  yes: "Coming",
  no: "Not coming",
};

export function matchesInviteFilter(h: Invitable, filter: InviteFilter): boolean {
  switch (filter) {
    case "std_unsent":
      return !h.saveTheDateSentAt;
    case "invite_unsent":
      return !h.invitationSentAt;
    case "awaiting":
      // Only chase people who have actually been invited.
      return Boolean(h.invitationSentAt) && householdReply(h) === "awaiting";
    case "yes":
      return householdReply(h) === "yes";
    case "no":
      return householdReply(h) === "no";
  }
}

// ---- summaries ---------------------------------------------------------------

export interface InviteProgress {
  households: number;
  saveTheDateSent: number;
  invitationSent: number;
  replied: number;
  awaiting: number; // invitation sent, nothing heard
}

export function inviteProgress(households: readonly Invitable[]): InviteProgress {
  let std = 0;
  let inv = 0;
  let replied = 0;
  let awaiting = 0;
  for (const h of households) {
    if (h.saveTheDateSentAt) std += 1;
    if (h.invitationSentAt) inv += 1;
    const reply = householdReply(h);
    if (reply === "yes" || reply === "no" || reply === "maybe") replied += 1;
    else if (reply === "awaiting" && h.invitationSentAt) awaiting += 1;
  }
  return {
    households: households.length,
    saveTheDateSent: std,
    invitationSent: inv,
    replied,
    awaiting,
  };
}

/** Per event: what was planned against what has been confirmed. The number a
 *  caterer actually wants a week out is `yesHeads` (+ some of `maybeHeads`). */
export interface EventRsvpRow {
  eventId: string;
  invitedHouseholds: number;
  plannedHeads: number;
  yesHouseholds: number;
  yesHeads: number;
  maybeHeads: number;
  noHouseholds: number;
  awaitingHouseholds: number;
}

export function rsvpByEvent(
  households: readonly Invitable[],
  eventIds: readonly string[],
): EventRsvpRow[] {
  return eventIds.map((eventId) => {
    const row: EventRsvpRow = {
      eventId,
      invitedHouseholds: 0,
      plannedHeads: 0,
      yesHouseholds: 0,
      yesHeads: 0,
      maybeHeads: 0,
      noHouseholds: 0,
      awaitingHouseholds: 0,
    };
    for (const h of households) {
      if (!h.eventIds.includes(eventId)) continue;
      row.invitedHouseholds += 1;
      row.plannedHeads += planned(h);
      const reply = h.rsvp?.[eventId];
      if (!reply) row.awaitingHouseholds += 1;
      else if (reply.status === "yes") {
        row.yesHouseholds += 1;
        row.yesHeads += count(reply.heads);
      } else if (reply.status === "maybe") row.maybeHeads += count(reply.heads);
      else row.noHouseholds += 1;
    }
    return row;
  });
}

/** "Not everybody gets the same invite": households grouped by the exact set of
 *  events they're invited to — "Reception only", "All four", "Wedding +
 *  Reception". Packages come out in event order (the caller passes `eventIds`
 *  in Setup's order), biggest first. */
export interface InvitePackage {
  eventIds: string[];
  households: number;
  people: number;
}

export function invitePackages(
  households: readonly Invitable[],
  eventOrder: readonly string[],
): InvitePackage[] {
  const rank = new Map(eventOrder.map((id, i) => [id, i]));
  const byKey = new Map<string, InvitePackage>();
  for (const h of households) {
    const ids = [...h.eventIds].sort((a, b) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999));
    const key = ids.join("|");
    const pkg = byKey.get(key) ?? { eventIds: ids, households: 0, people: 0 };
    pkg.households += 1;
    pkg.people += planned(h);
    byKey.set(key, pkg);
  }
  return [...byKey.values()].sort((a, b) => b.people - a.people);
}

// ---- the WhatsApp message ------------------------------------------------------

/** "A", "A and B", "A, B and C". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Fill the per-side template. Unknown placeholders are left as typed rather
 *  than blanked, so a typo is visible in WhatsApp before it is sent. */
export function fillMessage(template: string, values: { name: string; events: string[] }): string {
  return template
    .replaceAll("{name}", values.name)
    .replaceAll("{events}", joinNames(values.events));
}
