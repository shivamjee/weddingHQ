"use client";

// "Gifts we're giving" on a family's profile: tick from the side's own gift
// list (Guests → Gifts), with a quantity and an optional detail (size, brand).
//
// Shows only the VIEWER's side's gifts, on any family — the other side never
// sees that anything is planned. Enforced in firestore.rules, not just here.
//
// READ COST: the gift list (~10) plus one document, only while a profile is
// open. Each tap is one write and no reads.

import { useCallback, useState } from "react";
import Link from "next/link";
import { getDoc } from "firebase/firestore";
import { Checkbox, FormMessage, TextInput } from "@/components/ui/form";
import { readGiftItems, writePick } from "@/lib/giftReads";
import { giftLine } from "@/lib/gifts";
import { useLoader } from "@/lib/hooks/useLoader";
import { householdGiftsDoc } from "@/lib/paths";
import { tenantHref, useTenant } from "@/lib/tenants/TenantProvider";
import type { GiftPick, HouseholdGifts as HouseholdGiftsDoc, Side } from "@/types";

export function HouseholdGifts({
  tenantId,
  householdId,
  householdSide,
}: {
  tenantId: string;
  householdId: string;
  householdSide: Side;
}) {
  const { side: mySide } = useTenant();
  // Only an admin who isn't in this wedding has no side of their own.
  const side = mySide ?? householdSide;

  const load = useCallback(async () => {
    const [items, snap] = await Promise.all([
      readGiftItems(tenantId, side),
      getDoc(householdGiftsDoc(tenantId, side, householdId)),
    ]);
    return { items, picks: (snap.data() as HouseholdGiftsDoc | undefined)?.picks ?? {} };
  }, [tenantId, side, householdId]);
  const { data, error: loadError } = useLoader(load, "Could not load gifts.");

  const [local, setLocal] = useState<Record<string, GiftPick> | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!data) return <FormMessage error={loadError} />;
  const picks = local ?? data.picks;
  const chosen = data.items.filter((i) => picks[i.id]);

  /** Shown immediately; put back if the write is refused. */
  async function save(giftId: string, pick: GiftPick | null) {
    const before = picks[giftId];
    const put = (value: GiftPick | null | undefined) =>
      setLocal((prev) => {
        const next = { ...(prev ?? data?.picks ?? {}) };
        if (value) next[giftId] = value;
        else delete next[giftId];
        return next;
      });
    put(pick);
    setError(null);
    try {
      await writePick(tenantId, side, householdId, giftId, pick);
    } catch (err) {
      console.error("[gifts] save failed:", err);
      put(before);
      setError("Could not save that gift.");
    }
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-stone-700">Gifts we&rsquo;re giving</h2>
        {data.items.length > 0 ? (
          <button
            type="button"
            onClick={() => setChoosing((c) => !c)}
            className="min-h-[44px] px-2 text-sm font-medium text-rose-600"
          >
            {choosing ? "Done" : chosen.length > 0 ? "Change" : "Choose gifts"}
          </button>
        ) : null}
      </div>

      <FormMessage error={error} />

      {data.items.length === 0 ? (
        <Link
          href={tenantHref(tenantId, "/guests/gifts")}
          className="inline-block min-h-[44px] py-2 text-sm font-medium text-rose-600"
        >
          Set up your gift list first
        </Link>
      ) : choosing ? (
        <ul className="flex flex-col">
          {data.items.map((item) => {
            const pick = picks[item.id];
            return (
              <li key={item.id}>
                <Checkbox
                  label={item.name}
                  checked={Boolean(pick)}
                  onChange={(on) => void save(item.id, on ? { qty: 1, note: "" } : null)}
                />
                {pick ? (
                  <div className="mb-3 ml-8 flex items-center gap-2">
                    <Step
                      label={`One fewer ${item.name}`}
                      disabled={pick.qty <= 1}
                      onClick={() => void save(item.id, { ...pick, qty: pick.qty - 1 })}
                    >
                      −
                    </Step>
                    <span className="w-6 text-center text-sm font-medium text-stone-800">
                      {pick.qty}
                    </span>
                    <Step
                      label={`One more ${item.name}`}
                      // One more than was bought means there is something left to buy.
                      onClick={() =>
                        void save(item.id, { ...pick, qty: pick.qty + 1, bought: false })
                      }
                    >
                      +
                    </Step>
                    <div className="min-w-0 flex-1">
                      <TextInput
                        aria-label={`${item.name} details`}
                        defaultValue={pick.note}
                        placeholder="Size, brand… (optional)"
                        onBlur={(e) => {
                          const note = e.target.value.trim();
                          if (note !== pick.note) void save(item.id, { ...pick, note });
                        }}
                      />
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : chosen.length > 0 ? (
        <ul className="flex flex-col">
          {chosen.map((item) => {
            const pick = picks[item.id];
            return (
              <li
                key={item.id}
                className="flex min-h-[44px] items-center justify-between gap-3 text-sm text-stone-700"
              >
                <span className="min-w-0">{giftLine(item, pick)}</span>
                <BoughtToggle
                  label={item.name}
                  bought={Boolean(pick.bought)}
                  onChange={(bought) => void save(item.id, { ...pick, bought })}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-stone-400">Nothing chosen yet.</p>
      )}
    </section>
  );
}

/** Shared with Guests → Gifts. The whole 44px height is tappable. */
export function BoughtToggle({
  label,
  bought,
  onChange,
}: {
  label: string;
  bought: boolean;
  onChange: (bought: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${label} bought`}
      aria-pressed={bought}
      onClick={() => onChange(!bought)}
      className="flex min-h-[44px] shrink-0 items-center"
    >
      <span
        className={`rounded-full border px-3 py-1 text-xs font-medium ${
          bought
            ? "border-emerald-600 bg-emerald-50 text-emerald-700"
            : "border-stone-300 text-stone-500"
        }`}
      >
        {bought ? "✓ Bought" : "To buy"}
      </span>
    </button>
  );
}

function Step({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="h-11 w-11 shrink-0 rounded-full border border-stone-300 text-lg text-stone-700 disabled:opacity-40"
    >
      {children}
    </button>
  );
}
