"use client";

// Named guests inside one household (PHASE3 Step 4) — deliberately built AFTER
// the numbers worked.
//
// THE RULE: "12 planned · 3 named" is shown, and the planned count is never
// silently rewritten from the names (FEATURES.md §4.1). Reconciling is a button
// somebody presses, not something that happens while they type. A household with
// twelve heads and zero names is complete and correct; that is what parents
// actually enter, and demanding twelve blank rows is how the feature goes unused.
//
// Naming somebody changes no count, so nothing here touches
// aggregates/guestTotals — which is exactly why that document has one writer and
// cannot drift.

import { useCallback, useMemo, useState } from "react";
import {
  addDoc,
  deleteDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  Checkbox,
  ChipRow,
  Field,
  FormMessage,
  PrimaryButton,
  SecondaryButton,
  TextInput,
} from "@/components/ui/form";
import { PageHeader } from "@/components/ui/PageHeader";
import { GuestView } from "@/components/guests/GuestView";
import { TravelForm } from "@/components/guests/TravelForm";
import { useLoader } from "@/lib/hooks/useLoader";
import { guestDoc, guestsCol } from "@/lib/paths";
import { householdHeads } from "@/lib/guests";
import { formatLegDate } from "@/lib/travel";
import { AGE_GROUPS, AGE_GROUP_LABELS, type AgeGroup, type GuestWithId, type HouseholdWithId } from "@/types";

/** Where a selection of names is going. `"new"` asks the caller (the Guests
 *  screen, which owns every household write) to create the household first. */
export type MoveTarget = { kind: "existing"; id: string } | { kind: "new"; name: string };

/** READ COST: bounded per CLAUDE.md §3. A household of more than 50 named people
 *  is a coach party, not an invitation; the screen under-reports rather than
 *  running up a bill. */
const MAX_NAMES = 50;

export function GuestNames({
  tenantId,
  uid,
  household,
  households,
  onBack,
  onReconcile,
  onMove,
}: {
  tenantId: string;
  uid: string;
  household: HouseholdWithId;
  /** Every other household, for the "move to" picker. Already in memory on
   *  the Guests screen. */
  households: readonly HouseholdWithId[];
  onBack: () => void;
  /** Writes the household's counts. Only ever called from the explicit
   *  "use these numbers" button below. */
  onReconcile: (counts: { adultCount: number; childCount: number }) => Promise<void>;
  /** Moves the selected named guests to `target`, adjusting both households'
   *  head counts. Owned by the Guests screen, same writer-path rule as
   *  `onReconcile`. */
  onMove: (guests: GuestWithId[], target: MoveTarget) => Promise<void>;
}) {
  const householdId = household.id;

  const load = useCallback(async () => {
    // No orderBy: `where` + `orderBy` on different fields needs a composite
    // index, and sorting fifty names in memory is free. Same trade the rest of
    // the app makes.
    const snap = await getDocs(
      query(guestsCol(tenantId), where("householdId", "==", householdId), limit(MAX_NAMES)),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as GuestWithId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [tenantId, householdId]);

  const { data, loading, error, reload } = useLoader(load, "Could not load the names.");
  const guests = data ?? [];

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<GuestWithId | null>(null);
  const [viewing, setViewing] = useState<GuestWithId | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [moving, setMoving] = useState(false);
  const [travelFor, setTravelFor] = useState<GuestWithId[] | null>(null);
  const [moveBusy, setMoveBusy] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function move(target: MoveTarget) {
    setMoveBusy(true);
    setMoveError(null);
    try {
      await onMove(guests.filter((g) => selected.has(g.id)), target);
      setSelected(new Set());
      setMoving(false);
      reload();
    } catch (err) {
      console.error("[guests] move failed:", err);
      setMoveError("Could not move those names.");
    } finally {
      setMoveBusy(false);
    }
  }

  const planned = householdHeads(household);
  // Infants are counted with children: a caterer bills by cover far more often
  // than they bill by age, and the counts stay hand-editable either way.
  const namedAdults = guests.filter((g) => g.ageGroup === "adult").length;
  const namedChildren = guests.length - namedAdults;
  const drifted = guests.length > 0 && guests.length !== planned;

  async function reconcile() {
    setBusy(true);
    setSaveError(null);
    try {
      await onReconcile({ adultCount: namedAdults, childCount: namedChildren });
    } catch (err) {
      console.error("[guests] reconcile failed:", err);
      setSaveError("Could not update the head count.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(guest: GuestWithId) {
    if (!window.confirm(`Remove ${guest.name}?`)) return;
    try {
      await deleteDoc(guestDoc(tenantId, guest.id));
      setViewing(null);
      reload();
    } catch (err) {
      console.error("[guests] name delete failed:", err);
      setSaveError("Could not remove that name.");
    }
  }

  if (adding || editing) {
    return (
      <div className="flex flex-1 flex-col px-5 py-6">
        <GuestForm
          tenantId={tenantId}
          uid={uid}
          householdId={householdId}
          existing={editing ?? undefined}
          onDone={() => {
            setAdding(false);
            setEditing(null);
            reload();
          }}
          onCancel={() => {
            setAdding(false);
            setEditing(null);
          }}
        />
      </div>
    );
  }

  if (travelFor) {
    return (
      <div className="flex flex-1 flex-col px-5 py-6">
        <TravelForm
          tenantId={tenantId}
          guests={travelFor}
          onDone={() => {
            setTravelFor(null);
            setViewing(null);
            setSelected(new Set());
            reload();
          }}
          onCancel={() => setTravelFor(null)}
        />
      </div>
    );
  }

  if (viewing) {
    return (
      <GuestView
        guest={viewing}
        household={household}
        onTravel={() => setTravelFor([viewing])}
        onEdit={() => {
          setEditing(viewing);
          setViewing(null);
        }}
        onRemove={() => void remove(viewing)}
        onBack={() => setViewing(null)}
      />
    );
  }

  if (moving) {
    return (
      <MoveScreen
        count={selected.size}
        households={households.filter((h) => h.id !== householdId)}
        busy={moveBusy}
        error={moveError}
        onMove={(target) => void move(target)}
        onCancel={() => setMoving(false)}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4 px-5 py-6">
      <PageHeader
        title={household.name}
        subtitle={
          <>
            <strong>{planned}</strong> planned · <strong>{guests.length}</strong> named
          </>
        }
        action={<SecondaryButton onClick={() => setAdding(true)}>+ Name</SecondaryButton>}
      />

      {/* Offered, never automatic. The planned count is the authoritative
          number until a person decides otherwise. */}
      {drifted ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p>
            {guests.length} named, but the household is planned for {planned}.
          </p>
          <button
            type="button"
            onClick={() => void reconcile()}
            disabled={busy}
            className="mt-2 min-h-[44px] font-medium text-amber-900 underline"
          >
            {busy
              ? "Updating…"
              : `Set the count to ${namedAdults} adults and ${namedChildren} children`}
          </button>
        </div>
      ) : null}

      <FormMessage error={saveError ?? error} />

      {selected.size > 0 ? (
        <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm">
          <span className="font-medium text-stone-700">
            {selected.size} selected
          </span>
          <div className="flex items-center gap-4">
            {/* Travel is per person, but a family on the same train is entered
                once: select them all, fill it in once. */}
            <button
              type="button"
              onClick={() => setTravelFor(guests.filter((g) => selected.has(g.id)))}
              className="min-h-[44px] font-medium text-rose-600"
            >
              Travel
            </button>
            <button
              type="button"
              onClick={() => setMoving(true)}
              className="min-h-[44px] font-medium text-rose-600"
            >
              Move
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="min-h-[44px] text-stone-500"
            >
              Clear
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-stone-400">Loading…</p>
      ) : guests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 px-4 py-6 text-center">
          <p className="text-sm text-stone-500">
            No names yet — and that is fine. {planned} planned{" "}
            {planned === 1 ? "person" : "people"} already counts everywhere.
          </p>
          <PrimaryButton className="mt-3" onClick={() => setAdding(true)}>
            Add a name
          </PrimaryButton>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {guests.map((guest) => (
            <li
              key={guest.id}
              className="flex items-center gap-1 rounded-2xl border border-stone-200 bg-white pl-2 pr-4"
            >
              <Checkbox
                label=""
                checked={selected.has(guest.id)}
                onChange={() => toggleSelected(guest.id)}
                className="w-11 shrink-0 justify-center"
              />
              <button
                type="button"
                onClick={() => setViewing(guest)}
                className="flex min-w-0 flex-1 items-center justify-between gap-3 py-4 text-left"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-stone-800">{guest.name}</p>
                  <p className="text-sm text-stone-500">
                    {AGE_GROUP_LABELS[guest.ageGroup]}
                    {guest.dietary ? ` · ${guest.dietary}` : ""}
                    {guest.travel?.arrival?.date
                      ? ` · arrives ${formatLegDate(guest.travel.arrival.date)}`
                      : ""}
                  </p>
                </div>
                <span className="shrink-0 text-stone-300" aria-hidden>
                  &rsaquo;
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <PrimaryButton type="button" onClick={onBack} className="self-center">
        Done
      </PrimaryButton>
    </div>
  );
}

/** Search-then-pick screen for where selected names go: an existing
 *  household or a brand new one. Reused for every "move" — no separate flow
 *  for the new-household case, since typing a name and hitting Save is the
 *  same shape either way. */
function MoveScreen({
  count,
  households,
  busy,
  error,
  onMove,
  onCancel,
}: {
  count: number;
  households: readonly HouseholdWithId[];
  busy: boolean;
  error: string | null;
  onMove: (target: MoveTarget) => void;
  onCancel: () => void;
}) {
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return households;
    return households.filter((h) => h.name.toLowerCase().includes(q));
  }, [households, search]);

  return (
    <div className="flex flex-1 flex-col gap-4 px-5 py-6">
      <PageHeader
        title={`Move ${count} ${count === 1 ? "name" : "names"}`}
        onBack={onCancel}
      />

      <FormMessage error={error} />

      {/* Starting a new household is the common case for a split — differing
          room needs — so it leads rather than the search below. */}
      <div className="flex flex-col gap-2 rounded-2xl border border-stone-200 bg-white p-4">
        <Field label="Start a new household">
          <TextInput
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Household name…"
            autoFocus
          />
        </Field>
        <PrimaryButton
          type="button"
          disabled={!newName.trim() || busy}
          onClick={() => onMove({ kind: "new", name: newName.trim() })}
        >
          {busy ? "Moving…" : "＋ New household"}
        </PrimaryButton>
      </div>

      <Field label="Or move to an existing household">
        <TextInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Household name…"
        />
      </Field>

      <ul className="flex flex-col gap-2">
        {matches.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              disabled={busy}
              onClick={() => onMove({ kind: "existing", id: h.id })}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-left"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-stone-800">{h.name}</p>
                <p className="text-sm text-stone-500">{h.relationship || "—"}</p>
              </div>
            </button>
          </li>
        ))}
        {matches.length === 0 ? (
          <p className="px-1 text-sm text-stone-400">No households match “{search}”.</p>
        ) : null}
      </ul>
    </div>
  );
}

function GuestForm({
  tenantId,
  uid,
  householdId,
  existing,
  onDone,
  onCancel,
}: {
  tenantId: string;
  uid: string;
  householdId: string;
  existing?: GuestWithId;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [ageGroup, setAgeGroup] = useState<AgeGroup>(existing?.ageGroup ?? "adult");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [email, setEmail] = useState(existing?.email ?? "");
  const [dietary, setDietary] = useState(existing?.dietary ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clean = name.trim();

  async function save() {
    if (!clean) return;
    setBusy(true);
    setError(null);
    try {
      const fields = {
        householdId,
        name: clean,
        ageGroup,
        phone: phone.trim(),
        email: email.trim(),
        dietary: dietary.trim(),
        notes: notes.trim(),
        updatedAt: serverTimestamp(),
      };
      if (existing) {
        await updateDoc(guestDoc(tenantId, existing.id), fields);
      } else {
        await addDoc(guestsCol(tenantId), {
          ...fields,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      }
      onDone();
    } catch (err) {
      console.error("[guests] name save failed:", err);
      setError("Could not save that name.");
      setBusy(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h1 className="text-xl font-semibold text-stone-800">{existing ? "Edit name" : "Add a name"}</h1>

      <Field label="Name">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>

      <ChipRow<AgeGroup>
        label="Age"
        options={AGE_GROUPS.map((a) => ({ value: a, label: AGE_GROUP_LABELS[a] }))}
        value={ageGroup}
        onChange={(v) => v && setAgeGroup(v)}
      />

      <Field label="Phone" hint="Only if different from the household's own number.">
        <TextInput
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          type="tel"
          inputMode="tel"
          placeholder="98765 43210"
        />
      </Field>

      <Field label="Email" hint="Only if different from the household's own email.">
        <TextInput value={email} onChange={(e) => setEmail(e.target.value)} type="email" />
      </Field>

      <Field label="Dietary" hint="Only needed when the caterer asks.">
        <TextInput
          value={dietary}
          onChange={(e) => setDietary(e.target.value)}
          placeholder="Vegetarian, no nuts…"
        />
      </Field>

      <Field label="Notes">
        <TextInput value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>

      <FormMessage error={error} />

      <div className="flex gap-3">
        <PrimaryButton type="submit" disabled={!clean || busy}>
          {busy ? "Saving…" : "Save"}
        </PrimaryButton>
        <SecondaryButton type="button" onClick={onCancel} disabled={busy}>
          Cancel
        </SecondaryButton>
      </div>
    </form>
  );
}
