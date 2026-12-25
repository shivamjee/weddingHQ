"use client";

// Guests → Invitations (Phase 6). The work queue for sending Save the Dates and
// invitations over WhatsApp, and for chasing replies.
//
// Three stages over the SAME household documents the Guests tab reads:
//   • Save the date / Invitation — "to send" and "sent" lists, each row one
//     tap: WhatsApp opens with that side's message pre-filled, and the row is
//     marked sent. The person still presses send in WhatsApp; the app never
//     sends anything itself.
//   • Replies — confirmed vs planned per event (the caterer's number), the
//     invite "packages" (reception-only vs all days), and who hasn't answered.
//
// READ COST: one bounded household read (≤500) + one settings doc per visit.
// Every tap after that is ONE write and ZERO reads — the in-memory copy is
// patched instead of re-read (same reasoning as guests/page.tsx: re-reading
// 500 households per tap across 200 families would exhaust Spark's daily
// read allowance). None of these fields change a planned head count, so
// aggregates/guestTotals is untouched.

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  ChipRow,
  Expander,
  FormMessage,
  OptionMark,
  PrimaryButton,
  TextArea,
} from "@/components/ui/form";
import {
  STAGE_LABELS,
  sendHref,
  sentAt,
  sentUpdate,
  type InviteStage,
  type InviteUpdate,
} from "@/components/guests/InviteSection";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useConfig } from "@/lib/tenants/ConfigProvider";
import { tenantHref, useTenant } from "@/lib/tenants/TenantProvider";
import { useLoader } from "@/lib/hooks/useLoader";
import { householdDoc, householdsCol, inviteMessagesDoc } from "@/lib/paths";
import { householdHeads } from "@/lib/guests";
import {
  householdReply,
  inviteProgress,
  invitePackages,
  joinNames,
  rsvpByEvent,
  yesToAll,
} from "@/lib/invites";
import { formatDate } from "@/lib/dates";
import { toInternational, whatsappHref } from "@/lib/phone";
import { SIDES, type HouseholdWithId, type InviteMessages, type Side } from "@/types";

const MAX_HOUSEHOLDS = 500;

type Stage = InviteStage | "replies";

const EMPTY_MESSAGES: InviteMessages = {
  saveTheDate: { a: "", b: "" },
  invitation: { a: "", b: "" },
};

export default function InvitesPage() {
  const { user } = useAuth();
  const { tenantId, sideLabel, canSeeBothSides, side: mySide } = useTenant();
  const { events } = useConfig();

  const [stage, setStage] = useState<Stage>("saveTheDate");
  const [showSent, setShowSent] = useState(false);
  const [sideFilter, setSideFilter] = useState<Side | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [patches, setPatches] = useState<Record<string, Partial<HouseholdWithId>>>({});
  const [messagesOverride, setMessagesOverride] = useState<InviteMessages | null>(null);

  const load = useCallback(async () => {
    const [snap, messagesSnap] = await Promise.all([
      getDocs(query(householdsCol(tenantId), limit(MAX_HOUSEHOLDS))),
      getDoc(inviteMessagesDoc(tenantId)),
    ]);
    return {
      households: snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as HouseholdWithId)
        .sort((a, b) => a.name.localeCompare(b.name)),
      messages: messagesSnap.exists() ? (messagesSnap.data() as InviteMessages) : null,
    };
  }, [tenantId]);

  const { data, loading, error } = useLoader(load, "Could not load the guest list.");
  const messages = messagesOverride ?? data?.messages ?? null;

  // Family see their own side only — a view filter, not a rules boundary
  // (useTenant().canSeeBothSides), same as the Guests tab.
  const households = useMemo(() => {
    const side = canSeeBothSides ? sideFilter : mySide;
    return (data?.households ?? [])
      .map((h) => (patches[h.id] ? { ...h, ...patches[h.id] } : h))
      .filter((h) => !side || h.side === side);
  }, [data, patches, canSeeBothSides, sideFilter, mySide]);

  const eventNames = useCallback(
    (h: HouseholdWithId) => events.filter((e) => h.eventIds.includes(e.id)).map((e) => e.name),
    [events],
  );

  const progress = useMemo(() => inviteProgress(households), [households]);

  async function update(h: HouseholdWithId, fields: InviteUpdate) {
    setWriteError(null);
    try {
      await updateDoc(householdDoc(tenantId, h.id), { ...fields, updatedAt: serverTimestamp() });
      setPatches((p) => ({ ...p, [h.id]: { ...p[h.id], ...fields } }));
    } catch (err) {
      console.error("[invites] update failed:", err);
      setWriteError(`Could not save ${h.name} — check the connection and try again.`);
    }
  }

  const stageChips = (
    <ChipRow<Stage>
      options={[
        { value: "saveTheDate", label: "Save the date" },
        { value: "invitation", label: "Invitation" },
        { value: "replies", label: "Replies" },
      ]}
      value={stage}
      onChange={(v) => v && setStage(v)}
    />
  );

  return (
    <div className="flex flex-1 flex-col gap-5 px-5 py-6">
      <PageHeader
        backHref={tenantHref(tenantId, "/guests")}
        title="Invitations"
        subtitle="Send on WhatsApp, then track who's coming."
      />

      {stageChips}

      {canSeeBothSides ? (
        <ChipRow<Side>
          label="Side"
          options={SIDES.map((s) => ({ value: s, label: sideLabel(s) }))}
          value={sideFilter}
          onChange={setSideFilter}
          allowClear
        />
      ) : null}

      <FormMessage error={writeError ?? error} />

      {loading ? (
        <p className="text-sm text-stone-400">Loading…</p>
      ) : households.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-500">
          No households yet — add them on the Guests tab first.
        </p>
      ) : stage === "replies" ? (
        <Replies
          tenantId={tenantId}
          households={households}
          events={events}
          progress={progress}
          onUpdate={update}
        />
      ) : (
        <SendStage
          stage={stage}
          tenantId={tenantId}
          households={households}
          messages={messages}
          eventNames={eventNames}
          showSent={showSent}
          setShowSent={setShowSent}
          onUpdate={update}
          editor={
            <MessageEditor
              stage={stage}
              tenantId={tenantId}
              uid={user?.uid ?? ""}
              messages={messages}
              sides={canSeeBothSides ? SIDES : mySide ? [mySide] : SIDES}
              sideLabel={sideLabel}
              onSaved={setMessagesOverride}
            />
          }
        />
      )}
    </div>
  );
}

// ---- send stages -------------------------------------------------------------

function SendStage({
  stage,
  tenantId,
  households,
  messages,
  eventNames,
  showSent,
  setShowSent,
  onUpdate,
  editor,
}: {
  stage: InviteStage;
  tenantId: string;
  households: HouseholdWithId[];
  messages: InviteMessages | null;
  eventNames: (h: HouseholdWithId) => string[];
  showSent: boolean;
  setShowSent: (v: boolean) => void;
  onUpdate: (h: HouseholdWithId, fields: InviteUpdate) => Promise<void>;
  editor: React.ReactNode;
}) {
  const sent = households.filter((h) => sentAt(h, stage));
  const toSend = households.filter((h) => !sentAt(h, stage));
  const rows = showSent ? sent : toSend;
  const heads = (list: HouseholdWithId[]) => list.reduce((t, h) => t + householdHeads(h), 0);

  return (
    <>
      <section className="rounded-2xl border border-stone-200 bg-white p-4">
        <p className="text-2xl font-semibold text-stone-800">
          {sent.length} of {households.length} sent
        </p>
        <p className="mt-1 text-sm text-stone-500">
          {STAGE_LABELS[stage]} · {heads(toSend)} people still to send to
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
          <div
            className="h-full rounded-full bg-emerald-500"
            style={{ width: `${households.length ? (sent.length / households.length) * 100 : 0}%` }}
          />
        </div>
      </section>

      {editor}

      <ChipRow<"to" | "sent">
        options={[
          { value: "to", label: `To send (${toSend.length})` },
          { value: "sent", label: `Sent (${sent.length})` },
        ]}
        value={showSent ? "sent" : "to"}
        onChange={(v) => v && setShowSent(v === "sent")}
      />

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-400">
          {showSent ? "Nothing sent yet." : "Everyone has been sent one. 🎉"}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((h) => {
            const href = sendHref(h, stage, messages, eventNames(h));
            const when = sentAt(h, stage);
            return (
              <li
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white p-4"
              >
                <Link
                  href={tenantHref(tenantId, `/guests?household=${h.id}`)}
                  className="min-w-0 flex-1"
                >
                  <p className="truncate font-medium text-stone-800">{h.name}</p>
                  <p className="text-sm text-stone-500">
                    {householdHeads(h)} people
                    {when ? ` · sent ${formatDate(when)}` : ""}
                    {href ? (
                      // The full number Send will open, so a wrong country code
                      // is caught here rather than in WhatsApp.
                      ` · +${toInternational(h.primaryPhone)}`
                    ) : (
                      <span className="text-amber-700"> · no phone number</span>
                    )}
                  </p>
                </Link>
                <div className="flex items-center gap-2">
                  {href && !when ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void onUpdate(h, sentUpdate(stage, true))}
                      className="flex min-h-[44px] items-center rounded-full bg-emerald-600 px-4 text-sm font-semibold text-white"
                    >
                      Send
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void onUpdate(h, sentUpdate(stage, !when))}
                    className="min-h-[44px] px-2 text-sm text-stone-500"
                  >
                    {when ? "Undo" : "Mark sent"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** The per-side WhatsApp text for one stage. Stored in settings/inviteMessages
 *  (member-gated), never in code — the per-side card links are deliberately
 *  kept out of the browser bundle (src/app/save-the-date/versions.ts). */
function MessageEditor({
  stage,
  tenantId,
  uid,
  messages,
  sides,
  sideLabel,
  onSaved,
}: {
  stage: InviteStage;
  tenantId: string;
  uid: string;
  messages: InviteMessages | null;
  sides: readonly Side[];
  sideLabel: (s: Side) => string;
  onSaved: (m: InviteMessages) => void;
}) {
  const current = messages ?? EMPTY_MESSAGES;
  const [draft, setDraft] = useState<Record<Side, string>>({
    a: current[stage]?.a ?? "",
    b: current[stage]?.b ?? "",
  });
  // Switching stage swaps which messages are being edited.
  const [shownStage, setShownStage] = useState(stage);
  if (shownStage !== stage) {
    setShownStage(stage);
    setDraft({ a: current[stage]?.a ?? "", b: current[stage]?.b ?? "" });
  }
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ error?: string; success?: string }>({});
  const unset = sides.some((s) => !(current[stage]?.[s] ?? "").trim());

  async function save() {
    setBusy(true);
    setStatus({});
    const next: InviteMessages = {
      saveTheDate: { ...EMPTY_MESSAGES.saveTheDate, ...current.saveTheDate },
      invitation: { ...EMPTY_MESSAGES.invitation, ...current.invitation },
      updatedBy: uid,
    };
    next[stage] = { ...next[stage], ...Object.fromEntries(sides.map((s) => [s, draft[s].trim()])) };
    try {
      await setDoc(inviteMessagesDoc(tenantId), next);
      onSaved(next);
      setStatus({ success: "Saved." });
    } catch (err) {
      console.error("[invites] message save failed:", err);
      setStatus({ error: "Could not save the message." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Expander summary={`WhatsApp message${unset ? " — not written yet" : ""}`} defaultOpen={unset}>
      <p className="text-xs text-stone-500">
        Pre-filled when you tap Send — you can still edit it in WhatsApp. Paste the card link here.
        Use <code>{"{name}"}</code> for the family&rsquo;s name and <code>{"{events}"}</code> for
        the events they&rsquo;re invited to.
      </p>
      {sides.map((s) => (
        <label key={s} className="flex flex-col gap-1">
          <span className="text-xs font-medium text-stone-500">{sideLabel(s)}&rsquo;s side</span>
          <TextArea
            rows={4}
            value={draft[s]}
            onChange={(e) => setDraft((d) => ({ ...d, [s]: e.target.value }))}
            placeholder={
              stage === "saveTheDate"
                ? "Namaste {name} ji! Please save the date 🙏 https://…"
                : "Dear {name}, you're warmly invited to {events}. Card: https://…"
            }
          />
        </label>
      ))}
      <FormMessage error={status.error} success={status.success} />
      <PrimaryButton type="button" onClick={() => void save()} disabled={busy} className="self-start">
        {busy ? "Saving…" : "Save message"}
      </PrimaryButton>
    </Expander>
  );
}

// ---- replies -------------------------------------------------------------------

function Replies({
  tenantId,
  households,
  events,
  progress,
  onUpdate,
}: {
  tenantId: string;
  households: HouseholdWithId[];
  events: { id: string; name: string; colour: string; icon?: string }[];
  progress: ReturnType<typeof inviteProgress>;
  onUpdate: (h: HouseholdWithId, fields: InviteUpdate) => Promise<void>;
}) {
  const rows = rsvpByEvent(
    households,
    events.map((e) => e.id),
  );
  const packages = invitePackages(
    households,
    events.map((e) => e.id),
  );
  const nameOf = (id: string) => events.find((e) => e.id === id)?.name ?? "Unknown";
  const awaiting = households.filter(
    (h) => h.invitationSentAt && householdReply(h) === "awaiting",
  );

  return (
    <>
      <section className="rounded-2xl border border-stone-200 bg-white p-4">
        <p className="text-2xl font-semibold text-stone-800">
          {progress.replied} of {progress.invitationSent} replied
        </p>
        <p className="mt-1 text-sm text-stone-500">
          {progress.awaiting} invited families still to hear from
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-stone-800">Coming, per event</h2>
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-stone-500">
              <tr className="border-b border-stone-100">
                <th className="px-4 py-2 font-medium">Event</th>
                <th className="px-2 py-2 text-right font-medium">Planned</th>
                <th className="px-2 py-2 text-right font-medium">Coming</th>
                <th className="px-2 py-2 text-right font-medium">Maybe</th>
                <th className="px-4 py-2 text-right font-medium">No reply</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const event = events.find((e) => e.id === r.eventId);
                return (
                  <tr key={r.eventId} className="border-b border-stone-50 last:border-0">
                    <td className="px-4 py-2">
                      <span className="flex items-center gap-1.5 text-stone-700">
                        <OptionMark colour={event?.colour} icon={event?.icon} className="h-2 w-2" />
                        {event?.name}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right text-stone-500">{r.plannedHeads}</td>
                    <td className="px-2 py-2 text-right font-semibold text-emerald-700">
                      {r.yesHeads}
                    </td>
                    <td className="px-2 py-2 text-right text-amber-700">{r.maybeHeads}</td>
                    <td className="px-4 py-2 text-right text-stone-500">
                      {r.awaitingHouseholds} fam.
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-stone-400">
          People, except &ldquo;No reply&rdquo; which counts families. Planned is from the guest
          list; Coming is what families actually said.
        </p>
      </section>

      {packages.length > 1 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-stone-800">Who&rsquo;s invited to what</h2>
          <ul className="flex flex-col gap-1 rounded-2xl border border-stone-200 bg-white p-4 text-sm">
            {packages.map((p) => (
              <li key={p.eventIds.join("|")} className="flex justify-between gap-3">
                <span className="text-stone-700">
                  {p.eventIds.length === 0
                    ? "No events chosen yet"
                    : p.eventIds.length === events.length
                      ? "Everything"
                      : `${joinNames(p.eventIds.map(nameOf))}${p.eventIds.length === 1 ? " only" : ""}`}
                </span>
                <span className="shrink-0 text-stone-500">
                  {p.households} fam. · {p.people} people
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-stone-800">Still to hear from</h2>
        {awaiting.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-400">
            Nobody — every family that has been invited has replied.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {awaiting.map((h) => {
              const wa = whatsappHref(h.primaryPhone);
              return (
                <li key={h.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                  <Link href={tenantHref(tenantId, `/guests?household=${h.id}`)} className="block">
                    <p className="font-medium text-stone-800">{h.name}</p>
                    <p className="text-sm text-stone-500">
                      {householdHeads(h)} people · invited {formatDate(sentAt(h, "invitation"))}
                    </p>
                  </Link>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void onUpdate(h, { rsvp: yesToAll(h) })}
                      className="min-h-[44px] rounded-full border border-emerald-500 px-4 text-sm font-medium text-emerald-700"
                    >
                      All coming
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdate(h, {
                          rsvp: {
                            ...(h.rsvp ?? {}),
                            ...Object.fromEntries(
                              h.eventIds.map((id) => [id, { status: "no" as const, heads: 0 }]),
                            ),
                          },
                        })
                      }
                      className="min-h-[44px] rounded-full border border-stone-300 px-4 text-sm font-medium text-stone-600"
                    >
                      Not coming
                    </button>
                    <Link
                      href={tenantHref(tenantId, `/guests?household=${h.id}`)}
                      className="flex min-h-[44px] items-center rounded-full border border-stone-300 px-4 text-sm font-medium text-stone-600"
                    >
                      Per event…
                    </Link>
                    {wa ? (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[44px] items-center rounded-full border border-stone-300 px-4 text-sm font-medium text-stone-600"
                      >
                        WhatsApp
                      </a>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
