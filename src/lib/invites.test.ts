import { describe, expect, it } from "vitest";
import {
  fillMessage,
  householdReply,
  invitePackages,
  inviteProgress,
  matchesInviteFilter,
  rsvpByEvent,
  setReply,
  yesToAll,
} from "./invites";

const base = { adultCount: 3, childCount: 1, eventIds: ["haldi", "wedding"] };

describe("householdReply", () => {
  it("is awaiting until any invited event is answered", () => {
    expect(householdReply(base)).toBe("awaiting");
    expect(householdReply({ ...base, eventIds: [] })).toBe("none");
  });

  it("is 'yes' as soon as they're coming to anything", () => {
    expect(
      householdReply({ ...base, rsvp: { haldi: { status: "no", heads: 0 }, wedding: { status: "yes", heads: 4 } } }),
    ).toBe("yes");
  });

  it("is 'no' only when every invited event is declined", () => {
    expect(householdReply({ ...base, rsvp: { haldi: { status: "no", heads: 0 } } })).toBe("maybe");
    expect(
      householdReply({ ...base, rsvp: { haldi: { status: "no", heads: 0 }, wedding: { status: "no", heads: 0 } } }),
    ).toBe("no");
  });

  it("ignores a reply to an event they're no longer invited to", () => {
    // Moved from all days to wedding-only after saying yes to haldi.
    expect(
      householdReply({ ...base, eventIds: ["wedding"], rsvp: { haldi: { status: "yes", heads: 4 } } }),
    ).toBe("awaiting");
  });
});

describe("replies never touch the planned counts", () => {
  it("yes-to-all fills every invited event with the planned heads", () => {
    expect(yesToAll(base)).toEqual({
      haldi: { status: "yes", heads: 4 },
      wedding: { status: "yes", heads: 4 },
    });
  });

  it("setReply keeps a typed head count, zeroes a 'no', and clears with null", () => {
    let rsvp = setReply(base, "wedding", "yes", 2);
    expect(rsvp.wedding).toEqual({ status: "yes", heads: 2 });
    rsvp = setReply({ ...base, rsvp }, "wedding", "maybe");
    expect(rsvp.wedding).toEqual({ status: "maybe", heads: 2 }); // kept, not reset to 4
    rsvp = setReply({ ...base, rsvp }, "wedding", "no");
    expect(rsvp.wedding).toEqual({ status: "no", heads: 0 });
    rsvp = setReply({ ...base, rsvp }, "wedding", null);
    expect(rsvp.wedding).toBeUndefined();
  });
});

describe("per-event confirmed numbers", () => {
  it("counts confirmed heads only for households invited to that event", () => {
    const rows = rsvpByEvent(
      [
        { ...base, rsvp: { wedding: { status: "yes", heads: 3 }, haldi: { status: "no", heads: 0 } } },
        { adultCount: 2, childCount: 0, eventIds: ["wedding"], rsvp: { wedding: { status: "maybe", heads: 2 } } },
        { adultCount: 5, childCount: 0, eventIds: ["reception"], rsvp: { wedding: { status: "yes", heads: 5 } } },
      ],
      ["haldi", "wedding"],
    );
    expect(rows[0]).toMatchObject({ invitedHouseholds: 1, plannedHeads: 4, noHouseholds: 1, yesHeads: 0 });
    expect(rows[1]).toMatchObject({
      invitedHouseholds: 2,
      plannedHeads: 6,
      yesHouseholds: 1,
      yesHeads: 3,
      maybeHeads: 2,
      awaitingHouseholds: 0,
    });
  });
});

describe("chase filters", () => {
  it("only chases households whose invitation has actually gone out", () => {
    expect(matchesInviteFilter(base, "awaiting")).toBe(false);
    expect(matchesInviteFilter({ ...base, invitationSentAt: {} }, "awaiting")).toBe(true);
    expect(matchesInviteFilter(base, "std_unsent")).toBe(true);
    expect(matchesInviteFilter({ ...base, saveTheDateSentAt: {} }, "std_unsent")).toBe(false);
  });

  it("progress counts each stage separately", () => {
    const p = inviteProgress([
      { ...base, saveTheDateSentAt: {}, invitationSentAt: {} },
      { ...base, saveTheDateSentAt: {}, invitationSentAt: {}, rsvp: { wedding: { status: "yes", heads: 4 } } },
      base,
    ]);
    expect(p).toEqual({ households: 3, saveTheDateSent: 2, invitationSent: 2, replied: 1, awaiting: 1 });
  });
});

describe("invite packages", () => {
  it("groups households by the exact set of events, in Setup order", () => {
    const pkgs = invitePackages(
      [
        { adultCount: 2, childCount: 0, eventIds: ["reception"] },
        { adultCount: 4, childCount: 0, eventIds: ["wedding", "haldi"] },
        { adultCount: 3, childCount: 0, eventIds: ["haldi", "wedding"] },
      ],
      ["haldi", "wedding", "reception"],
    );
    expect(pkgs).toEqual([
      { eventIds: ["haldi", "wedding"], households: 2, people: 7 },
      { eventIds: ["reception"], households: 1, people: 2 },
    ]);
  });
});

describe("fillMessage", () => {
  it("fills {name} and {events} and leaves unknown placeholders visible", () => {
    expect(
      fillMessage("Dear {name}, join us for {events}. {typo}", {
        name: "Sharma ji",
        events: ["Haldi", "Sangeet", "Wedding"],
      }),
    ).toBe("Dear Sharma ji, join us for Haldi, Sangeet and Wedding. {typo}");
  });
});
