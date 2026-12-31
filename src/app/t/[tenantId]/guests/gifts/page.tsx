"use client";

// Guests → Gifts. The list of gifts this side is GIVING, and who gets each —
// so it doubles as the shopping list. Families store only a gift's id, so
// renaming or removing one here changes every family at once.
//
// Private to one side, in firestore.rules (src/types/gift.ts).
//
// READ COST: the gift list (~10), this side's picks (≤500) and households
// (≤500) once per visit. Edits, bought ticks and the export patch or reuse
// memory, no re-read.

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { addDoc, deleteDoc, getDocs, limit, query, updateDoc } from "firebase/firestore";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  ChipRow,
  FormMessage,
  PrimaryButton,
  SecondaryButton,
  TextInput,
} from "@/components/ui/form";
import { BoughtToggle } from "@/components/guests/HouseholdGifts";
import { readAllPicks, readGiftItems, writePick } from "@/lib/giftReads";
import { giftSheet, giftTotals, type GiftTotal } from "@/lib/gifts";
import { useLoader } from "@/lib/hooks/useLoader";
import { giftItemDoc, giftItemsCol, householdsCol } from "@/lib/paths";
import { tenantHref, useTenant } from "@/lib/tenants/TenantProvider";
import { toXlsx } from "@/lib/xlsx";
import {
  SIDES,
  type GiftItemWithId,
  type GiftPick,
  type HouseholdWithId,
  type Side,
} from "@/types";

export default function GiftsPage() {
  const { tenantId, sideLabel, side: mySide } = useTenant();
  // Only an admin who isn't in this wedding has no side, and so gets to pick.
  const [picked, setPicked] = useState<Side>("a");
  const side = mySide ?? picked;

  return (
    <div className="flex flex-1 flex-col gap-5 px-5 py-6">
      <PageHeader
        backHref={tenantHref(tenantId, "/guests")}
        title="Gifts"
        subtitle={`What ${sideLabel(side)}'s side is giving. The other side can't see this.`}
      />
      {mySide ? null : (
        <ChipRow<Side>
          label="Side"
          options={SIDES.map((s) => ({ value: s, label: sideLabel(s) }))}
          value={side}
          onChange={(v) => v && setPicked(v)}
        />
      )}
      <GiftList key={side} tenantId={tenantId} side={side} />
    </div>
  );
}

function GiftList({ tenantId, side }: { tenantId: string; side: Side }) {
  const load = useCallback(async () => {
    const [items, picks, hSnap] = await Promise.all([
      readGiftItems(tenantId, side),
      readAllPicks(tenantId, side),
      getDocs(query(householdsCol(tenantId), limit(500))),
    ]);
    const households = hSnap.docs
      .map((d) => {
        const h = d.data() as HouseholdWithId;
        return { id: d.id, name: h.name, side: h.side, people: h.adultCount + h.childCount };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return { items, picks, households };
  }, [tenantId, side]);
  const { data, loading, error: loadError } = useLoader(load, "Could not load gifts.");

  const [local, setLocal] = useState<GiftItemWithId[] | null>(null);
  const [localPicks, setLocalPicks] = useState<Map<string, Record<string, GiftPick>> | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(() => local ?? data?.items ?? [], [local, data]);
  const picks = localPicks ?? data?.picks;
  const totals = useMemo(
    () => (data && picks ? giftTotals(items, data.households, picks) : []),
    [items, data, picks],
  );

  const taken = (candidate: string, exceptId?: string) =>
    items.some((i) => i.id !== exceptId && i.name.toLowerCase() === candidate.toLowerCase());

  async function run(write: () => Promise<GiftItemWithId[]>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      setLocal(await write());
      return true;
    } catch (err) {
      console.error("[gifts] write failed:", err);
      setError("Could not save that change.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    const clean = name.trim();
    if (!clean) return;
    if (taken(clean)) return setError(`${clean} is already on the list.`);
    const item = { name: clean, side, order: Math.max(0, ...items.map((i) => i.order)) + 1 };
    const ok = await run(async () => {
      const ref = await addDoc(giftItemsCol(tenantId), item);
      return [...items, { id: ref.id, ...item }];
    });
    if (ok) setName("");
  }

  async function rename(item: GiftItemWithId, to: string): Promise<boolean> {
    if (taken(to, item.id)) {
      setError(`${to} is already on the list.`);
      return false;
    }
    return run(async () => {
      await updateDoc(giftItemDoc(tenantId, item.id), { name: to });
      return items.map((i) => (i.id === item.id ? { ...i, name: to } : i));
    });
  }

  async function remove({ item, families }: GiftTotal) {
    const from =
      families.length > 0
        ? ` It will disappear from ${families.length} ${families.length === 1 ? "family" : "families"}.`
        : "";
    if (!window.confirm(`Remove ${item.name}?${from} This cannot be undone.`)) return;
    await run(async () => {
      await deleteDoc(giftItemDoc(tenantId, item.id));
      return items.filter((i) => i.id !== item.id);
    });
  }

  /** Shown immediately; put back if the write is refused. */
  async function setBought(householdId: string, giftId: string, pick: GiftPick, bought: boolean) {
    const put = (value: GiftPick) =>
      setLocalPicks((prev) => {
        const next = new Map(prev ?? data?.picks);
        next.set(householdId, { ...next.get(householdId), [giftId]: value });
        return next;
      });
    put({ ...pick, bought });
    setError(null);
    try {
      await writePick(tenantId, side, householdId, giftId, { ...pick, bought });
    } catch (err) {
      console.error("[gifts] bought failed:", err);
      put(pick);
      setError("Could not save that change.");
    }
  }

  function exportExcel() {
    if (!data || !picks) return;
    const rows = giftSheet(items, data.households, picks, side);
    const widths = [5, 34, 8, ...items.map(() => 14), 30];
    const url = URL.createObjectURL(
      new Blob([toXlsx("Gifts", rows, widths)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `gifts-${new Date().toISOString().slice(0, 10)}.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <p className="text-sm text-stone-400">Loading…</p>;
  if (!data) return <FormMessage error={loadError} />;

  return (
    <>
      <form
        className="flex items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <div className="min-w-0 flex-1">
          <TextInput
            aria-label="New gift"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Add a gift, e.g. Saree"
          />
        </div>
        <PrimaryButton type="submit" disabled={busy || !name.trim()}>
          Add
        </PrimaryButton>
      </form>

      <FormMessage error={error} />

      {totals.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-500">
          No gifts yet. Add each kind once, then choose them on any family&rsquo;s page.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {totals.map((total) => (
            <GiftRow
              key={total.item.id}
              tenantId={tenantId}
              total={total}
              busy={busy}
              onRename={(to) => rename(total.item, to)}
              onRemove={() => void remove(total)}
              onBought={(householdId, pick, bought) =>
                void setBought(householdId, total.item.id, pick, bought)
              }
            />
          ))}
        </ul>
      )}

      {totals.length > 0 ? (
        <SecondaryButton onClick={exportExcel}>Export to Excel</SecondaryButton>
      ) : null}
    </>
  );
}

function GiftRow({
  tenantId,
  total,
  busy,
  onRename,
  onRemove,
  onBought,
}: {
  tenantId: string;
  total: GiftTotal;
  busy: boolean;
  onRename: (to: string) => Promise<boolean>;
  onRemove: () => void;
  onBought: (householdId: string, pick: GiftPick, bought: boolean) => void;
}) {
  const { item, qty, bought, families } = total;
  const [name, setName] = useState(item.name);

  return (
    <li>
      <details className="rounded-2xl border border-stone-200 bg-white">
        <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 truncate font-medium text-stone-800">{item.name}</span>
          <span className="shrink-0 text-sm text-stone-500">
            {qty === 0
              ? "None yet"
              : bought === qty
                ? `✓ All ${qty} bought`
                : `${bought} of ${qty} bought`}
          </span>
        </summary>
        <div className="flex flex-col gap-3 border-t border-stone-100 px-4 py-3">
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const to = name.trim();
              if (to && to !== item.name) void onRename(to);
            }}
          >
            <div className="min-w-0 flex-1">
              <TextInput
                aria-label={`Rename ${item.name}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <SecondaryButton
              type="submit"
              disabled={busy || !name.trim() || name.trim() === item.name}
            >
              Rename
            </SecondaryButton>
          </form>

          {families.length > 0 ? (
            <ul className="flex flex-col">
              {families.map((f) => (
                <li key={f.id} className="flex items-center gap-3">
                  <Link
                    href={tenantHref(tenantId, `/guests?household=${encodeURIComponent(f.id)}`)}
                    className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-3 text-sm text-stone-700"
                  >
                    <span className="min-w-0 truncate">{f.name}</span>
                    <span className="shrink-0 text-stone-500">
                      {[f.pick.qty > 1 ? `× ${f.pick.qty}` : null, f.pick.note || null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </Link>
                  <BoughtToggle
                    label={`${item.name} for ${f.name}`}
                    bought={Boolean(f.pick.bought)}
                    onChange={(next) => onBought(f.id, f.pick, next)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-stone-400">No family has this yet.</p>
          )}

          <button
            type="button"
            onClick={onRemove}
            disabled={busy}
            className="min-h-[44px] self-start text-sm font-medium text-stone-400 hover:text-rose-600"
          >
            Remove this gift
          </button>
        </div>
      </details>
    </li>
  );
}
