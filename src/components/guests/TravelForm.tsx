"use client";

// Arrival / departure for one or more named guests (Phase 6). PER PERSON, but
// entered for several at once: select the four Agarwals arriving on the same
// train on the Names screen, fill this in once, and it is written to each of
// them. Change one person afterwards and only they change.
//
// Dates/times are wall-clock strings, never Timestamps — see TravelLeg in
// src/types/guest.ts.

import { useState } from "react";
import { serverTimestamp, updateDoc } from "firebase/firestore";
import { ChipRow, Field, FormMessage, PrimaryButton, SecondaryButton, TextInput } from "@/components/ui/form";
import { guestDoc } from "@/lib/paths";
import { travelOf } from "@/lib/travel";
import {
  TRAVEL_MODES,
  TRAVEL_MODE_LABELS,
  type GuestTravel,
  type GuestWithId,
  type TravelLeg,
  type TravelMode,
} from "@/types";

export function TravelForm({
  tenantId,
  guests,
  onDone,
  onCancel,
}: {
  tenantId: string;
  guests: GuestWithId[];
  onDone: () => void;
  onCancel: () => void;
}) {
  // Several people: start from the first one's details — usually they are
  // all the same train, which is why they were selected together.
  const [travel, setTravel] = useState<GuestTravel>(() => travelOf(guests[0] ?? {}));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setLeg = (kind: keyof GuestTravel) => (leg: TravelLeg) =>
    setTravel((t) => ({ ...t, [kind]: leg }));

  async function save() {
    setBusy(true);
    setError(null);
    const clean = (leg: TravelLeg): TravelLeg => ({
      date: leg.date.trim(),
      time: leg.time.trim(),
      mode: leg.mode,
      ref: leg.ref.trim(),
      place: leg.place.trim(),
      by: leg.by.trim(),
    });
    const value = { arrival: clean(travel.arrival), departure: clean(travel.departure) };
    try {
      await Promise.all(
        guests.map((g) =>
          updateDoc(guestDoc(tenantId, g.id), { travel: value, updatedAt: serverTimestamp() }),
        ),
      );
      onDone();
    } catch (err) {
      console.error("[guests] travel save failed:", err);
      setError("Could not save travel details.");
      setBusy(false);
    }
  }

  const who =
    guests.length === 1 ? guests[0].name : `${guests.length} people: ${guests.map((g) => g.name).join(", ")}`;

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div>
        <h1 className="text-xl font-semibold text-stone-800">Travel</h1>
        <p className="mt-1 text-sm text-stone-500">{who}</p>
        <p className="mt-1 text-xs text-stone-400">
          Times as printed on the ticket, in local time where the wedding is.
        </p>
      </div>

      <LegFields title="Arriving" byLabel="Picked up by" value={travel.arrival} onChange={setLeg("arrival")} />
      <LegFields
        title="Leaving"
        byLabel="Dropped off by"
        value={travel.departure}
        onChange={setLeg("departure")}
      />

      <FormMessage error={error} />

      <div className="flex gap-3 pb-4">
        <PrimaryButton type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </PrimaryButton>
        <SecondaryButton type="button" onClick={onCancel} disabled={busy}>
          Cancel
        </SecondaryButton>
      </div>
    </form>
  );
}

function LegFields({
  title,
  byLabel,
  value,
  onChange,
}: {
  title: string;
  byLabel: string;
  value: TravelLeg;
  onChange: (leg: TravelLeg) => void;
}) {
  const set = (patch: Partial<TravelLeg>) => onChange({ ...value, ...patch });
  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
      <legend className="px-1 text-sm font-semibold text-stone-700">{title}</legend>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <TextInput type="date" value={value.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="Time">
          <TextInput type="time" value={value.time} onChange={(e) => set({ time: e.target.value })} />
        </Field>
      </div>
      <ChipRow<TravelMode>
        label="By"
        options={TRAVEL_MODES.map((m) => ({ value: m, label: TRAVEL_MODE_LABELS[m] }))}
        value={value.mode}
        onChange={(mode) => set({ mode })}
        allowClear
      />
      <Field label="Flight / train number">
        <TextInput value={value.ref} onChange={(e) => set({ ref: e.target.value })} placeholder="12309 Rajdhani" />
      </Field>
      <Field label="Station / airport">
        <TextInput value={value.place} onChange={(e) => set({ place: e.target.value })} placeholder="Patna Junction" />
      </Field>
      <Field label={byLabel}>
        <TextInput value={value.by} onChange={(e) => set({ by: e.target.value })} placeholder="Chintu bhaiya" />
      </Field>
    </fieldset>
  );
}
