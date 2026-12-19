"use client";

// Guests → Shagun (Phase 6). The notebook of gifts RECEIVED — who gave how
// much, at which function — so it can be returned in kind at that family's own
// occasions later. Built for fast entry on the day: giver (picked from the
// guest list or typed), amount, done; "Save & next" keeps the form open.
//
// NOT money the wedding spent: nothing here touches budgets, expenses or
// balances, and they never read this (src/types/shagun.ts).
//
// READ COST: one bounded read of the ledger (≤1000) and of households (≤500)
// per visit. Adds/edits/deletes then patch the in-memory list instead of
// re-reading it — on the day there may be 150 envelopes, and a re-read per
// entry would be ~1,500 reads each (225k total), far past Spark's 50k/day.

import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  addDoc,
  deleteDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import { PageHeader } from "@/components/ui/PageHeader";
import { SplitPane } from "@/components/ui/SplitPane";
import {
  ChipRow,
  Field,
  FilterPanel,
  FormMessage,
  PrimaryButton,
  SecondaryButton,
  TextInput,
} from "@/components/ui/form";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useConfig } from "@/lib/tenants/ConfigProvider";
import { tenantHref, useTenant } from "@/lib/tenants/TenantProvider";
import { useLoader } from "@/lib/hooks/useLoader";
import { useMediaQuery } from "@/lib/hooks/useMediaQuery";
import { householdsCol, shagunCol, shagunDoc } from "@/lib/paths";
import { formatINR, paiseToRupeeInput, parseRupeeInput, toPaise } from "@/lib/money";
import { nameTokens } from "@/lib/guests";
import {
  filterShagun,
  NO_SHAGUN_FILTERS,
  shagunToCsvRows,
  summariseShagun,
  type ShagunFilters,
} from "@/lib/shagun";
import { toExcelCsv } from "@/lib/guestCsv";
import {
  SHAGUN_KINDS,
  SHAGUN_KIND_LABELS,
  SIDES,
  type HouseholdWithId,
  type ShagunKind,
  type ShagunWithId,
  type Side,
} from "@/types";

const MAX_ENTRIES = 1000;
const MAX_HOUSEHOLDS = 500;

type Mode = { kind: "list" } | { kind: "form"; entry?: ShagunWithId; household?: HouseholdWithId };

export default function ShagunPage() {
  const { user } = useAuth();
  const { tenantId, sideLabel, canSeeBothSides, side: mySide } = useTenant();
  const { events, eventById } = useConfig();
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const [filters, setFilters] = useState<ShagunFilters>(
    canSeeBothSides ? NO_SHAGUN_FILTERS : { ...NO_SHAGUN_FILTERS, side: mySide },
  );
  const [local, setLocal] = useState<ShagunWithId[] | null>(null);

  const load = useCallback(async () => {
    const [sSnap, hSnap] = await Promise.all([
      getDocs(query(shagunCol(tenantId), limit(MAX_ENTRIES))),
      getDocs(query(householdsCol(tenantId), limit(MAX_HOUSEHOLDS))),
    ]);
    return {
      entries: sSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as ShagunWithId),
      households: hSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as HouseholdWithId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }, [tenantId]);
  const { data, loading, error } = useLoader(load, "Could not load the shagun list.");

  // "Add shagun" on a household profile links here with ?household={id}: open
  // the form already linked to that family once the list has loaded.
  const [pendingHousehold, setPendingHousehold] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("household"),
  );
  if (pendingHousehold && data) {
    const household = data.households.find((h) => h.id === pendingHousehold);
    setPendingHousehold(null);
    if (household) setMode({ kind: "form", household });
  }

  const entries = useMemo(
    () =>
      [...(local ?? data?.entries ?? [])].sort(
        (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0),
      ),
    [local, data],
  );
  const households = useMemo(() => data?.households ?? [], [data]);
  const visible = useMemo(() => filterShagun(entries, filters), [entries, filters]);
  const summary = useMemo(() => summariseShagun(visible), [visible]);
  const householdName = useCallback(
    (id: string | null) => (id ? (households.find((h) => h.id === id)?.name ?? "") : ""),
    [households],
  );

  function patch(fn: (list: ShagunWithId[]) => ShagunWithId[]) {
    setLocal((prev) => fn(prev ?? data?.entries ?? []));
  }

  function exportCsv() {
    const rows = shagunToCsvRows(visible, {
      sideLabel,
      eventName: (id) => eventById(id)?.name ?? "",
      kindLabel: (k) => SHAGUN_KIND_LABELS[k],
      householdName,
    });
    const url = URL.createObjectURL(new Blob([toExcelCsv(rows)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `shagun-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  let detail: ReactNode = null;
  if (mode.kind === "form") {
    detail = (
      <div className="flex flex-1 flex-col px-5 py-6">
        <ShagunForm
          key={mode.entry?.id ?? "new"}
          tenantId={tenantId}
          uid={user?.uid ?? ""}
          existing={mode.entry}
          forHousehold={mode.household}
          households={households.filter((h) => canSeeBothSides || h.side === mySide)}
          defaultSide={filters.side ?? mySide ?? "a"}
          canPickSide={canSeeBothSides}
          sideLabel={sideLabel}
          events={events}
          onSaved={(saved, again) => {
            patch((list) =>
              list.some((e) => e.id === saved.id)
                ? list.map((e) => (e.id === saved.id ? saved : e))
                : [saved, ...list],
            );
            if (!again) setMode({ kind: "list" });
          }}
          onDeleted={(id) => {
            patch((list) => list.filter((e) => e.id !== id));
            setMode({ kind: "list" });
          }}
          onCancel={() => setMode({ kind: "list" })}
        />
      </div>
    );
  }

  const list = (
    <div className="flex flex-1 flex-col gap-5 px-5 py-6">
      <PageHeader
        backHref={tenantHref(tenantId, "/guests")}
        title="Shagun"
        subtitle="Gifts received — who gave what, to return in kind later."
        action={<SecondaryButton onClick={() => setMode({ kind: "form" })}>+ Add</SecondaryButton>}
      />

      <FormMessage error={error} />

      <section className="rounded-2xl border border-stone-200 bg-white p-4">
        <p className="text-2xl font-semibold text-stone-800">{formatINR(summary.totalPaise)}</p>
        <p className="mt-1 text-sm text-stone-500">
          {summary.entries} {summary.entries === 1 ? "entry" : "entries"}
          {summary.giftItems > 0 ? ` · ${summary.giftItems} gift items` : ""}
          {canSeeBothSides && !filters.side
            ? ` · ${sideLabel("a")} ${formatINR(summary.bySide.a)}, ${sideLabel("b")} ${formatINR(summary.bySide.b)}`
            : ""}
        </p>
        <p className="mt-1 text-xs text-stone-400">
          {SHAGUN_KINDS.filter((k) => k !== "gift" && summary.byKind[k] > 0)
            .map((k) => `${SHAGUN_KIND_LABELS[k]} ${formatINR(summary.byKind[k])}`)
            .join(" · ")}
        </p>
      </section>

      <input
        type="search"
        value={filters.search}
        onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
        placeholder="Search by name or note"
        className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-800 outline-none placeholder:text-stone-400 focus:border-rose-400"
      />

      <FilterPanel
        activeCount={
          [filters.eventId, filters.kind, canSeeBothSides ? filters.side : null].filter(Boolean).length
        }
        onClear={() =>
          setFilters((f) => ({
            ...NO_SHAGUN_FILTERS,
            search: f.search,
            side: canSeeBothSides ? null : mySide,
          }))
        }
      >
        {canSeeBothSides ? (
          <ChipRow<Side>
            label="Received by"
            options={SIDES.map((s) => ({ value: s, label: sideLabel(s) }))}
            value={filters.side}
            onChange={(side) => setFilters((f) => ({ ...f, side }))}
            allowClear
          />
        ) : null}
        <ChipRow
          label="Event"
          options={events.map((e) => ({ value: e.id, label: e.name, colour: e.colour, icon: e.icon }))}
          value={filters.eventId}
          onChange={(eventId) => setFilters((f) => ({ ...f, eventId }))}
          allowClear
        />
        <ChipRow<ShagunKind>
          label="How"
          options={SHAGUN_KINDS.map((k) => ({ value: k, label: SHAGUN_KIND_LABELS[k] }))}
          value={filters.kind}
          onChange={(kind) => setFilters((f) => ({ ...f, kind }))}
          allowClear
        />
      </FilterPanel>

      {loading ? (
        <p className="text-sm text-stone-400">Loading…</p>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 px-4 py-6 text-center">
          <p className="text-sm text-stone-500">
            {entries.length === 0
              ? "Nothing recorded yet. On the day, whoever is holding the envelopes adds them here — name and amount is enough."
              : "Nothing matches those filters."}
          </p>
          {entries.length === 0 ? (
            <PrimaryButton className="mt-3" onClick={() => setMode({ kind: "form" })}>
              Add the first one
            </PrimaryButton>
          ) : null}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => setMode({ kind: "form", entry: e })}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-left"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-stone-800">{e.giverName}</p>
                  <p className="truncate text-sm text-stone-500">
                    {[
                      SHAGUN_KIND_LABELS[e.kind],
                      eventById(e.eventId)?.name,
                      canSeeBothSides ? sideLabel(e.side) : null,
                      e.notes,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <span className="shrink-0 font-semibold text-stone-800">
                  {e.amountPaise > 0 ? formatINR(e.amountPaise) : "🎁"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {entries.length > 0 ? (
        <button
          type="button"
          onClick={exportCsv}
          className="min-h-[44px] self-start px-2 py-3 text-sm font-medium text-rose-600"
        >
          Export {visible.length === entries.length ? "all" : "these"} as a spreadsheet
        </button>
      ) : null}
    </div>
  );

  if (!isDesktop) return mode.kind === "list" ? list : detail;
  if (mode.kind === "list") return list;
  return <SplitPane list={list} detail={detail} />;
}

function ShagunForm({
  tenantId,
  uid,
  existing,
  forHousehold,
  households,
  defaultSide,
  canPickSide,
  sideLabel,
  events,
  onSaved,
  onDeleted,
  onCancel,
}: {
  tenantId: string;
  uid: string;
  existing?: ShagunWithId;
  forHousehold?: HouseholdWithId;
  households: HouseholdWithId[];
  defaultSide: Side;
  canPickSide: boolean;
  sideLabel: (s: Side) => string;
  events: { id: string; name: string; colour: string; icon?: string }[];
  onSaved: (entry: ShagunWithId, addAnother: boolean) => void;
  onDeleted: (id: string) => void;
  onCancel: () => void;
}) {
  const [giverName, setGiverName] = useState(existing?.giverName ?? forHousehold?.name ?? "");
  const [householdId, setHouseholdId] = useState<string | null>(existing?.householdId ?? forHousehold?.id ?? null);
  const [side, setSide] = useState<Side>(existing?.side ?? forHousehold?.side ?? defaultSide);
  const [eventId, setEventId] = useState<string | null>(existing?.eventId ?? null);
  const [kind, setKind] = useState<ShagunKind>(existing?.kind ?? "cash");
  const [amountText, setAmountText] = useState(
    existing && existing.amountPaise > 0 ? paiseToRupeeInput(existing.amountPaise) : "",
  );
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error?: string; success?: string }>({});

  const parsed = parseRupeeInput(amountText);
  const amountOk = kind === "gift" ? parsed !== null || amountText.trim() === "" : parsed !== null && parsed > 0;
  const clean = giverName.trim();

  // Suggest guest-list families as the name is typed, so the entry links to
  // the household (and shows on its profile). Token match — the same one the
  // duplicate check uses — so "Agarwal" finds "The Agarwals".
  const suggestions = useMemo(() => {
    const tokens = nameTokens(clean);
    if (tokens.length === 0 || householdId) return [];
    return households
      .filter((h) => {
        const ht = nameTokens(h.name);
        return tokens.every((t) => ht.some((w) => w.startsWith(t)));
      })
      .slice(0, 5);
  }, [clean, households, householdId]);
  const linked = households.find((h) => h.id === householdId);

  async function save(addAnother: boolean) {
    if (!clean || !amountOk) return;
    setBusy(true);
    setMessage({});
    const fields = {
      giverName: clean,
      householdId,
      side,
      eventId,
      kind,
      amountPaise: toPaise(parsed ?? 0),
      notes: notes.trim(),
    };
    try {
      let saved: ShagunWithId;
      if (existing) {
        await updateDoc(shagunDoc(tenantId, existing.id), { ...fields, updatedAt: serverTimestamp() });
        saved = { ...existing, ...fields };
      } else {
        const ref = await addDoc(shagunCol(tenantId), {
          ...fields,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const now = Timestamp.now();
        saved = { id: ref.id, ...fields, createdBy: uid, createdAt: now, updatedAt: now };
      }
      onSaved(saved, addAnother);
      if (addAnother) {
        // Keep event and side — the next envelope is almost always the same
        // function, same family receiving.
        setGiverName("");
        setHouseholdId(null);
        setAmountText("");
        setNotes("");
        setKind("cash");
        setMessage({ success: `Saved ${clean}.` });
      }
    } catch (err) {
      console.error("[shagun] save failed:", err);
      setMessage({ error: "Could not save that entry." });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!existing || !window.confirm(`Delete the entry for ${existing.giverName}?`)) return;
    setBusy(true);
    try {
      await deleteDoc(shagunDoc(tenantId, existing.id));
      onDeleted(existing.id);
    } catch (err) {
      console.error("[shagun] delete failed:", err);
      setMessage({ error: "Could not delete that entry." });
      setBusy(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save(false);
      }}
    >
      <h1 className="text-xl font-semibold text-stone-800">{existing ? "Edit shagun" : "Add shagun"}</h1>

      <Field label="Given by">
        <TextInput
          value={giverName}
          onChange={(e) => {
            setGiverName(e.target.value);
            setHouseholdId(null);
          }}
          placeholder="Sharma ji (Bhopal)"
          autoFocus={!existing}
        />
      </Field>
      {linked ? (
        <p className="-mt-2 text-xs text-emerald-700">On the guest list: {linked.name}</p>
      ) : suggestions.length > 0 ? (
        <div className="-mt-2 flex flex-wrap gap-2">
          {suggestions.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => {
                setGiverName(h.name);
                setHouseholdId(h.id);
                setSide(h.side);
              }}
              className="min-h-[44px] rounded-full border border-stone-300 px-3 text-sm text-stone-600"
            >
              {h.name}
            </button>
          ))}
        </div>
      ) : null}

      <Field label={kind === "gift" ? "Value (optional)" : "Amount"}>
        <TextInput
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
          inputMode="decimal"
          placeholder="5100"
        />
      </Field>
      {amountText.trim() && parsed === null ? (
        <p className="-mt-2 text-xs text-rose-600">Type the rupee amount as digits, like 5100.</p>
      ) : null}

      <ChipRow<ShagunKind>
        label="How"
        options={SHAGUN_KINDS.map((k) => ({ value: k, label: SHAGUN_KIND_LABELS[k] }))}
        value={kind}
        onChange={(v) => v && setKind(v)}
      />

      <ChipRow
        label="Event"
        options={events.map((e) => ({ value: e.id, label: e.name, colour: e.colour, icon: e.icon }))}
        value={eventId}
        onChange={setEventId}
        allowClear
      />

      {canPickSide ? (
        <ChipRow<Side>
          label="Received by"
          options={SIDES.map((s) => ({ value: s, label: `${sideLabel(s)}'s side` }))}
          value={side}
          onChange={(v) => v && setSide(v)}
        />
      ) : null}

      <Field label="Notes" hint={kind === "gift" ? "What the gift was." : "Envelope number, who handed it over…"}>
        <TextInput value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>

      <FormMessage error={message.error} success={message.success} />

      <div className="flex flex-wrap items-center gap-2 pb-4">
        <PrimaryButton type="submit" disabled={!clean || !amountOk || busy}>
          {busy ? "Saving…" : "Save"}
        </PrimaryButton>
        {!existing ? (
          <SecondaryButton type="button" onClick={() => void save(true)} disabled={!clean || !amountOk || busy}>
            Save &amp; next
          </SecondaryButton>
        ) : null}
        <SecondaryButton type="button" onClick={onCancel} disabled={busy}>
          {existing ? "Cancel" : "Done"}
        </SecondaryButton>
        {existing ? (
          <button
            type="button"
            onClick={() => void remove()}
            disabled={busy}
            className="ml-auto min-h-[44px] px-2 text-sm font-medium text-stone-400 hover:text-rose-600"
          >
            Delete
          </button>
        ) : null}
      </div>
    </form>
  );
}
