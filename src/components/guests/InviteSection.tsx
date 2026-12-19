"use client";

// The invitation block on a household's profile (Phase 6): Save the Date and
// Invitation, each sent over WhatsApp, and the family's reply per event.
//
// "Send" opens WhatsApp with the side's message pre-filled (settings/
// inviteMessages) and marks that stage sent in the same tap — the person still
// presses send in WhatsApp themselves; nothing is ever sent from the app. If
// they back out without sending, "Mark not sent" undoes it.
//
// Writes go through `onUpdate`, owned by the page. None of these fields change
// a planned head count, so none of them touch aggregates/guestTotals.

import { useState } from "react";
import { Timestamp } from "firebase/firestore";
import { OptionMark, TextInput } from "@/components/ui/form";
import { formatDate } from "@/lib/dates";
import { fillMessage, householdReply, setReply, yesToAll } from "@/lib/invites";
import { whatsappHref } from "@/lib/phone";
import {
  RSVP_STATUSES,
  RSVP_STATUS_LABELS,
  type Household,
  type HouseholdWithId,
  type InviteMessages,
  type RsvpStatus,
} from "@/types";

export type InviteStage = "saveTheDate" | "invitation";

export const STAGE_LABELS: Record<InviteStage, string> = {
  saveTheDate: "Save the date",
  invitation: "Invitation",
};

const SENT_FIELD = {
  saveTheDate: "saveTheDateSentAt",
  invitation: "invitationSentAt",
} as const;

export type InviteUpdate = Partial<
  Pick<Household, "saveTheDateSentAt" | "invitationSentAt" | "rsvp">
>;

/** The pre-filled WhatsApp link for one household and stage, or null when the
 *  household has no usable phone number. Shared with the Invitations screen. */
export function sendHref(
  household: HouseholdWithId,
  stage: InviteStage,
  messages: InviteMessages | null,
  eventNames: string[],
): string | null {
  const template = messages?.[stage]?.[household.side]?.trim() ?? "";
  const text = template ? fillMessage(template, { name: household.name, events: eventNames }) : "";
  return whatsappHref(household.primaryPhone, text || undefined);
}

export function sentAt(household: HouseholdWithId, stage: InviteStage): Timestamp | null {
  return (household[SENT_FIELD[stage]] as Timestamp | null | undefined) ?? null;
}

/** The fields to write to mark a stage sent (or not). Client time, not
 *  serverTimestamp(): the page patches its in-memory copy with the same value
 *  instead of re-reading the whole list after every tap (see guests/page.tsx). */
export function sentUpdate(stage: InviteStage, sent: boolean): InviteUpdate {
  return { [SENT_FIELD[stage]]: sent ? Timestamp.now() : null };
}

export function InviteSection({
  household,
  events,
  messages,
  onUpdate,
}: {
  household: HouseholdWithId;
  /** The events this household is invited to, in Setup order. */
  events: { id: string; name: string; colour: string; icon?: string }[];
  messages: InviteMessages | null;
  onUpdate: (fields: InviteUpdate) => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  const names = events.map((e) => e.name);
  const reply = householdReply(household);

  async function update(fields: InviteUpdate) {
    setError(null);
    try {
      await onUpdate(fields);
    } catch (err) {
      console.error("[guests] invite update failed:", err);
      setError("Could not save that — check the connection and try again.");
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-stone-700">Invitation</h2>

      {(["saveTheDate", "invitation"] as const).map((stage) => (
        <StageRow
          key={stage}
          label={STAGE_LABELS[stage]}
          sent={sentAt(household, stage)}
          href={sendHref(household, stage, messages, names)}
          onSend={() => void update(sentUpdate(stage, true))}
          onToggle={(sent) => void update(sentUpdate(stage, sent))}
        />
      ))}

      {events.length === 0 ? (
        <p className="text-sm text-stone-400">
          Not invited to any event yet — choose events under Edit to record replies.
        </p>
      ) : (
        <div className="flex flex-col gap-3 border-t border-stone-100 pt-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-stone-500">
              Replies{reply === "awaiting" ? " — none yet" : ""}
            </h3>
            <button
              type="button"
              onClick={() => void update({ rsvp: yesToAll(household) })}
              className="min-h-[44px] px-1 text-sm font-medium text-rose-600"
            >
              All coming
            </button>
          </div>
          {events.map((event) => (
            <ReplyRow
              key={event.id}
              event={event}
              household={household}
              onChange={(status, heads) =>
                void update({ rsvp: setReply(household, event.id, status, heads) })
              }
            />
          ))}
        </div>
      )}

      {error ? <p className="text-sm text-rose-600">{error}</p> : null}
    </section>
  );
}

function StageRow({
  label,
  sent,
  href,
  onSend,
  onToggle,
}: {
  label: string;
  sent: Timestamp | null;
  href: string | null;
  onSend: () => void;
  onToggle: (sent: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="text-sm font-medium text-stone-700">{label}</p>
        <p className={`text-xs ${sent ? "text-emerald-700" : "text-stone-400"}`}>
          {sent ? `Sent ${formatDate(sent)}` : "Not sent"}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onSend}
            className="flex min-h-[44px] items-center rounded-full border border-emerald-600 px-4 text-sm font-medium text-emerald-700"
          >
            {sent ? "Send again" : "Send on WhatsApp"}
          </a>
        ) : null}
        <button
          type="button"
          onClick={() => onToggle(!sent)}
          className="min-h-[44px] px-2 text-sm text-stone-500"
        >
          {sent ? "Mark not sent" : "Mark sent"}
        </button>
      </div>
    </div>
  );
}

function ReplyRow({
  event,
  household,
  onChange,
}: {
  event: { id: string; name: string; colour: string; icon?: string };
  household: HouseholdWithId;
  onChange: (status: RsvpStatus | null, heads?: number) => void;
}) {
  const entry = household.rsvp?.[event.id];
  const [headsText, setHeadsText] = useState(entry ? String(entry.heads) : "");
  // Re-sync the box when the stored value changes underneath it (e.g. "All
  // coming" was tapped) — the React-recommended "adjust state during render"
  // pattern rather than an effect.
  const [seen, setSeen] = useState(entry?.heads);
  if (entry?.heads !== seen) {
    setSeen(entry?.heads);
    setHeadsText(entry ? String(entry.heads) : "");
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-1.5 text-sm text-stone-700">
        <OptionMark colour={event.colour} icon={event.icon} className="h-2 w-2" />
        {event.name}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {RSVP_STATUSES.map((status) => {
          const on = entry?.status === status;
          return (
            <button
              key={status}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? null : status)}
              className={`min-h-[44px] rounded-full border px-3 text-sm font-medium ${
                on
                  ? status === "no"
                    ? "border-stone-500 bg-stone-100 text-stone-700"
                    : "border-emerald-500 bg-emerald-50 text-emerald-800"
                  : "border-stone-300 text-stone-600"
              }`}
            >
              {RSVP_STATUS_LABELS[status]}
            </button>
          );
        })}
        {entry && entry.status !== "no" ? (
          <label className="flex items-center gap-2 text-sm text-stone-500">
            <TextInput
              value={headsText}
              onChange={(e) => setHeadsText(e.target.value)}
              onBlur={() => {
                const n = Number.parseInt(headsText.replace(/[^\d]/g, ""), 10);
                const heads = Number.isFinite(n) && n >= 0 ? n : 0;
                if (heads !== entry.heads) onChange(entry.status, heads);
              }}
              inputMode="numeric"
              aria-label={`People coming to ${event.name}`}
              className="!w-16 text-center"
            />
            people
          </label>
        ) : null}
      </div>
    </div>
  );
}
