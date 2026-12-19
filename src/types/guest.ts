import type { Timestamp } from "firebase/firestore";

/** Which plate they eat. Kept off the household's counts on purpose — the
 *  household's `adultCount`/`childCount` are the planning numbers and are not
 *  derived from these (FEATURES.md §4.1). */
export type AgeGroup = "adult" | "child" | "infant";

export const AGE_GROUPS: readonly AgeGroup[] = ["adult", "child", "infant"];

export const AGE_GROUP_LABELS: Record<AgeGroup, string> = {
  adult: "Adult",
  child: "Child",
  infant: "Infant",
};

/**
 * tenants/{tenantId}/guests/{guestId} — a named person inside a household
 * (FEATURES.md §4.1).
 *
 * TOP-LEVEL, deliberately NOT a subcollection of the household. Nesting would
 * make every cross-cutting Phase 6 question ("all vegetarians attending the
 * sangeet", "everyone who hasn't replied") a collectionGroup query, which in
 * Firestore matches that collection name at every path depth in the DATABASE —
 * including other weddings. Securing that needs `match /{path=**}/guests/…` plus
 * a `tenantId ==` filter on every query, which is exactly the forgettable-filter
 * model CLAUDE.md § Multi-tenancy exists to avoid. Top-level keeps isolation a
 * path prefix and gets an ordinary rules block. Moving someone between
 * households also becomes a field update rather than delete-and-recreate.
 *
 * Names are OPTIONAL DETAIL: a household may have twelve planned heads and no
 * guest documents at all. Naming someone changes no count.
 *
 * Phase 6 added `travel` here as a plain field — no restructuring, which is the
 * entire reason for the shape above. RSVP deliberately landed on the HOUSEHOLD
 * instead (src/types/household.ts): the invitation unit is the household, and
 * "we'll be 4 for the wedding" is a reply about heads, not about named people.
 *
 * SECURITY: readable AND writable by any member of the wedding, same as the
 * household it belongs to.
 */
export interface Guest {
  householdId: string; // → households/{householdId}
  name: string;
  ageGroup: AgeGroup;
  dietary: string; // optional until the caterer asks
  /** Own contact info, if this person has one distinct from the household's.
   *  Optional in TypeScript because documents written before this field
   *  existed have no such field; read as `?? ""`. Falls back to the
   *  household's `primaryPhone`/`email` when unset — most named guests don't
   *  have their own, since the household is the invitation unit. */
  phone?: string;
  email?: string;
  /** Arrival / departure for an out-of-town guest — per PERSON, not per
   *  household, because one family routinely arrives on three different
   *  trains. Optional for documents written before Phase 6. */
  travel?: GuestTravel;
  notes: string;
  createdBy: string; // uid
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type TravelMode = "flight" | "train" | "car" | "bus" | "other";

export const TRAVEL_MODES: readonly TravelMode[] = ["flight", "train", "car", "bus", "other"];

export const TRAVEL_MODE_LABELS: Record<TravelMode, string> = {
  flight: "Flight",
  train: "Train",
  car: "Car",
  bus: "Bus",
  other: "Other",
};

/** One leg — arriving or leaving.
 *
 *  WALL-CLOCK STRINGS, deliberately NOT Timestamps: "YYYY-MM-DD" and "HH:mm"
 *  as printed on the ticket, in the wedding city's local time. A Timestamp
 *  would be converted through the VIEWER's timezone — a 10:30 train into
 *  Patna entered by someone in Phoenix would display as 23:00 the day before
 *  to the cousin doing pickup. Same "second clock" PHASE5.md reserves for run
 *  sheets. Strings also sort correctly as-is. "" = not known yet. */
export interface TravelLeg {
  date: string; // "YYYY-MM-DD" | ""
  time: string; // "HH:mm" | ""
  mode: TravelMode | null;
  /** Flight / train number, "12309 Rajdhani". */
  ref: string;
  /** Station / airport / "driving from Ranchi". */
  place: string;
  /** Who is picking them up / dropping them off — free text, because it is
   *  usually a cousin or a driver, not an app member. */
  by: string;
}

export interface GuestTravel {
  arrival: TravelLeg;
  departure: TravelLeg;
}

/** A guest document paired with its id, which the doc itself doesn't carry. */
export interface GuestWithId extends Guest {
  id: string;
}
