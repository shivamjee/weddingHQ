"use client";

// Guests → Travel (Phase 6). Who arrives when, by what, and who is picking
// them up — the rota the cousins doing station and airport runs actually use.
// PER PERSON (a family routinely arrives on three different trains), entered
// on a household's Names screen.
//
// READ COST: one bounded read of households (≤500) and one of named guests
// (≤500) per visit. Nothing is written from this screen — editing goes back
// to the household, where travel already lives.

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { getDocs, limit, query } from "firebase/firestore";
import { PageHeader } from "@/components/ui/PageHeader";
import { ActionLink, ChipRow, FormMessage } from "@/components/ui/form";
import { tenantHref, useTenant } from "@/lib/tenants/TenantProvider";
import { useLoader } from "@/lib/hooks/useLoader";
import { guestsCol, householdsCol } from "@/lib/paths";
import {
  formatLegDate,
  legsByDay,
  pickupPeople,
  travelGaps,
  type LegKind,
} from "@/lib/travel";
import { telHref, whatsappHref } from "@/lib/phone";
import {
  SIDES,
  TRAVEL_MODE_LABELS,
  type GuestWithId,
  type HouseholdWithId,
  type Side,
} from "@/types";

const MAX_DOCS = 500;

export default function TravelPage() {
  const { tenantId, sideLabel, canSeeBothSides, side: mySide } = useTenant();
  const [kind, setKind] = useState<LegKind>("arrival");
  const [pickup, setPickup] = useState<string | null>(null);
  const [sideFilter, setSideFilter] = useState<Side | null>(null);

  const load = useCallback(async () => {
    const [hSnap, gSnap] = await Promise.all([
      getDocs(query(householdsCol(tenantId), limit(MAX_DOCS))),
      getDocs(query(guestsCol(tenantId), limit(MAX_DOCS))),
    ]);
    return {
      households: hSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as HouseholdWithId),
      guests: gSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as GuestWithId),
    };
  }, [tenantId]);
  const { data, loading, error } = useLoader(load, "Could not load travel details.");

  // Family see their own side only (a view filter — useTenant().canSeeBothSides).
  const side = canSeeBothSides ? sideFilter : mySide;
  const households = useMemo(
    () => (data?.households ?? []).filter((h) => !side || h.side === side),
    [data, side],
  );
  const byId = useMemo(() => new Map(households.map((h) => [h.id, h])), [households]);
  const guests = useMemo(
    () => (data?.guests ?? []).filter((g) => byId.has(g.householdId)),
    [data, byId],
  );

  const days = useMemo(() => legsByDay(guests, kind, pickup), [guests, kind, pickup]);
  const people = useMemo(() => pickupPeople(guests, kind), [guests, kind]);
  const gaps = useMemo(() => travelGaps(households, guests), [households, guests]);
  const total = days.reduce((t, d) => t + d.rows.length, 0);

  return (
    <div className="flex flex-1 flex-col gap-5 px-5 py-6">
      <PageHeader
        backHref={tenantHref(tenantId, "/guests")}
        title="Travel"
        subtitle="Arrivals, departures and who's doing pickup."
      />

      <ChipRow<LegKind>
        options={[
          { value: "arrival", label: "Arrivals" },
          { value: "departure", label: "Departures" },
        ]}
        value={kind}
        onChange={(v) => {
          if (!v) return;
          setKind(v);
          setPickup(null);
        }}
      />

      {canSeeBothSides ? (
        <ChipRow<Side>
          label="Side"
          options={SIDES.map((s) => ({ value: s, label: sideLabel(s) }))}
          value={sideFilter}
          onChange={setSideFilter}
          allowClear
        />
      ) : null}

      {people.length > 0 ? (
        <ChipRow
          label={kind === "arrival" ? "Picked up by" : "Dropped off by"}
          options={people.map((p) => ({ value: p, label: p }))}
          value={pickup}
          onChange={setPickup}
          allowClear
        />
      ) : null}

      <FormMessage error={error} />

      {loading ? (
        <p className="text-sm text-stone-400">Loading…</p>
      ) : (
        <>
          {total === 0 ? (
            <p className="rounded-2xl border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-500">
              No {kind === "arrival" ? "arrivals" : "departures"} entered yet. Open a household →
              Names, select the people travelling together and tap <strong>Travel</strong>.
            </p>
          ) : (
            days.map((day) => (
              <section key={day.date || "unknown"} className="flex flex-col gap-2">
                <h2 className="flex items-baseline justify-between text-base font-semibold text-stone-800">
                  {formatLegDate(day.date)}
                  <span className="text-xs font-normal text-stone-400">
                    {day.rows.length} {day.rows.length === 1 ? "person" : "people"}
                  </span>
                </h2>
                <ul className="flex flex-col gap-2">
                  {day.rows.map(({ guest, leg }) => {
                    const h = byId.get(guest.householdId);
                    const phone = guest.phone || h?.primaryPhone || "";
                    const tel = telHref(phone);
                    const wa = whatsappHref(phone);
                    return (
                      <li key={guest.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                        <Link
                          href={tenantHref(tenantId, `/guests?household=${guest.householdId}`)}
                          className="block"
                        >
                          <p className="font-medium text-stone-800">
                            <span className="mr-2 tabular-nums text-stone-500">
                              {leg.time || "—:—"}
                            </span>
                            {guest.name}
                          </p>
                          <p className="text-sm text-stone-500">
                            {[
                              h?.name,
                              [leg.mode ? TRAVEL_MODE_LABELS[leg.mode] : null, leg.ref || null]
                                .filter(Boolean)
                                .join(" "),
                              leg.place,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p
                            className={`text-sm ${leg.by ? "text-stone-600" : "text-amber-700"}`}
                          >
                            {leg.by
                              ? `${kind === "arrival" ? "Pickup" : "Drop"}: ${leg.by}`
                              : `No ${kind === "arrival" ? "pickup" : "drop"} arranged`}
                          </p>
                        </Link>
                        {tel || wa ? (
                          <div className="mt-2 flex gap-2">
                            {tel ? <ActionLink href={tel} label="Call" /> : null}
                            {wa ? <ActionLink href={wa} label="WhatsApp" external /> : null}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}

          {kind === "arrival" &&
          (gaps.missingArrival.length > 0 || gaps.unnamed.length > 0) ? (
            <section className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <h2 className="font-semibold">Coming from out of town, no arrival yet</h2>
              {gaps.missingArrival.length > 0 ? (
                <p>
                  {gaps.missingArrival
                    .map((g) => `${g.name} (${byId.get(g.householdId)?.name ?? "?"})`)
                    .join(", ")}
                </p>
              ) : null}
              {gaps.unnamed.length > 0 ? (
                <>
                  <p className="text-amber-800">
                    Travel is per person, so these families need names added first:
                  </p>
                  <ul className="flex flex-col gap-1">
                    {gaps.unnamed.map(({ household, unnamedHeads }) => (
                      <li key={household.id}>
                        <Link
                          href={tenantHref(tenantId, `/guests?household=${household.id}`)}
                          className="underline"
                        >
                          {household.name}
                        </Link>{" "}
                        — {unnamedHeads} not named
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
