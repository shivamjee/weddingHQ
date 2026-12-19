# Phase 6 — Indian-wedding guest operations (AS BUILT)

A record of what shipped, written after the build (no separate brief — scope was set in one
conversation on 2026-12-19). The original `FEATURES.md` Phase 6 list (AI expense categorisation,
email reminders, receipts, RSVP, seating) was written with a generic wedding in mind. For a Hindu
Indian wedding where **everything goes out over WhatsApp**, seating and receipts were dropped,
RSVP was reshaped, and three Indian-specific features were added.

## What shipped

| # | Feature | Where | Data |
|---|---|---|---|
| 1 | **Invitations over WhatsApp** — Save the Date and Invitation tracked separately; one-tap "Send" opens WhatsApp with the side's message pre-filled and marks it sent; per-event replies with a head count; chase list | Guests → **Invitations** (`/guests/invites`), and an *Invitation* block on every household profile | `Household.saveTheDateSentAt`, `.invitationSentAt`, `.rsvp{[eventId]: {status, heads}}`; `settings/inviteMessages` |
| 2 | **Shagun ledger** — gifts received, who gave how much, to return in kind | Guests → **Shagun** (`/guests/shagun`); a "Shagun received" line on the household profile | new `tenants/{t}/shagun` collection |
| 3 | **Per-person travel** — arrival/departure, mode, train/flight no., station, who picks up / drops | Names screen → select people → **Travel**; Guests → **Travel** (`/guests/travel`) rota | `Guest.travel{arrival, departure}` |
| 4 | **Ritual checklists** — samagri lists inside a task, paste-a-list, each item tagged to the side that provides it | Plan → Tasks (task form "Checklist", task profile ticks) | `Task.checklist[]` |
| 5 | **Richer spreadsheet export** — one row per family (names, contact, sent dates, reply per event, rooms, gifts) and one row per person (dietary, contact, full travel); Excel-safe UTF-8 | Guests tab, bottom | — |

Plus: "Invite to all events" shortcut on the household form; an *Invitation* filter on Guests
(not sent / awaiting / coming / not coming); a one-word pipeline pill on each household row.

## Decisions (load-bearing — don't quietly undo)

- **RSVP lives on the household, per event, not on named guests.** The household is the invitation
  unit (FEATURES.md §4.1) and replies arrive as "we'll be 4 for the wedding". `rsvp[eventId].heads`
  is *how many are coming*, kept beside the planned counts — it **never rewrites**
  `adultCount`/`childCount`. Replies only count for events the household is *currently* invited to
  (`activeReplies()` in `src/lib/invites.ts`).
- **"Different invites" needed no new field.** `Household.eventIds` already is per-family invitation
  (reception-only vs all days). The Invitations screen's *Who's invited to what* groups households
  by their exact event set. One person in a family with a different invite → split them into their
  own household with the existing Names → Move.
- **WhatsApp text is per side, stored in `settings/inviteMessages`, not in code.** Each family sends
  its own wording and its own card link; the per-side Save the Date links are deliberately not in
  the browser bundle (`src/app/save-the-date/versions.ts`). Placeholders `{name}`, `{events}`.
  The app only pre-fills — the person presses send in WhatsApp. `wa.me` cannot attach images, so
  the card goes as a link.
- **Travel is per PERSON, as wall-clock strings.** `"YYYY-MM-DD"` / `"HH:mm"` as on the ticket, not
  Timestamps — a Timestamp converts through the viewer's timezone, so a 10:30 Patna arrival typed
  from Phoenix would show the pickup cousin 23:00 the day before. Households with unnamed heads
  can't have travel until names are added; the Travel screen lists them as gaps. Multi-select on
  the Names screen enters one train for a whole family at once.
- **Shagun is a ledger of its own**, never a budget line or a balance — no budget/expense code reads
  it and it reads none of theirs. Rules shape-check it as money (integer paise ≥ 0, enums).
  `householdId` is optional (envelopes come from people not on the list); `giverName` is always set.
- **Checklists live on the task**, not as tasks: a 40-item samagri list as 40 tasks would drown the
  list. Paste parsing (`parseChecklistText`) strips "1." / "-" / "•" but keeps "1.5 kg".
- **Zero-read taps.** Invitation/RSVP taps, checklist ticks and shagun entries patch the screen's
  in-memory copy instead of re-reading the list. Re-reading 500 households per RSVP tap across 200
  families, or 1,500 docs per envelope on the day, would exceed Spark's 50k reads/day.
- **Family see their own side** on Invitations, Travel and Shagun — the same view filter (not a
  rules boundary) as Guests/Budget (`canSeeBothSides`).
- **Exports carry a UTF-8 BOM** (`toExcelCsv`) — without it Excel on Windows garbles ₹ and Hindi
  names. The family export's first 16 columns still round-trip through the importer.

## Dropped / not built

- **Seating charts** — open buffet seating; nothing to plan.
- **Receipts** — need Firebase Storage, which needs the Blaze plan; not worth it here.
- **Per-package WhatsApp templates** (a different card per reception-only vs all-days invite) — one
  template per side with `{events}` for now. Add `inviteMessages.byPackage` if the cards differ.
- **Ritual templates** — no built-in samagri lists; rituals vary by family and community. Paste the
  pandit's list instead.
- **Home summary of replies** — would need an aggregate; Invitations screen has the numbers.
- Still open from the old Phase 6: AI expense categorisation (§9.1), email task reminders (§9.2).

## Manual steps

- **Done 2026-12-19.** **Deploy rules** (new `shagun` block + checklist check):
  `npx firebase deploy --only firestore:rules --project weddinghq-d125b`. No new indexes (the only
  new query — shagun by `householdId` — is single-field equality, auto-indexed). No env vars, no
  console setup, no host wiring.
