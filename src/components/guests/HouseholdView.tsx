"use client";

// A household's profile — read-only, reached by tapping its row on the list.
// Everything the list row omits (address, notes, travel, the full event list)
// lives here instead, along with tap-to-call/WhatsApp/email. Edit is an
// explicit action, not the default tap.

import Link from "next/link";
import { useCallback, type ReactNode } from "react";
import { getDocs, limit, query, where } from "firebase/firestore";
import { ActionLink, OptionMark, PrimaryButton, SecondaryButton } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/PageHeader";
import { InviteSection, type InviteUpdate } from "@/components/guests/InviteSection";
import { useLoader } from "@/lib/hooks/useLoader";
import { tenantHref } from "@/lib/tenants/TenantProvider";
import { shagunCol } from "@/lib/paths";
import { formatINR, toPaise } from "@/lib/money";
import { formatPhone, mailtoHref, telHref, whatsappHref } from "@/lib/phone";
import { giftCounts, householdCostPaise, householdHeads, type PlateByEventId } from "@/lib/guests";
import {
  HOUSEHOLD_STATUS_LABELS,
  SHAGUN_KIND_LABELS,
  TIER_LABELS,
  type HouseholdWithId,
  type InviteMessages,
  type ShagunWithId,
} from "@/types";

export function HouseholdView({
  tenantId,
  household,
  plates,
  sideLabel,
  eventNames,
  messages,
  onInviteUpdate,
  onEdit,
  onNames,
  onBack,
}: {
  tenantId: string;
  household: HouseholdWithId;
  plates: PlateByEventId;
  sideLabel: string;
  eventNames: { id: string; name: string; colour: string; icon?: string }[];
  messages: InviteMessages | null;
  onInviteUpdate: (fields: InviteUpdate) => Promise<void>;
  onEdit: () => void;
  onNames: () => void;
  onBack: () => void;
}) {
  const heads = householdHeads(household);
  const cost = householdCostPaise(household, plates);
  const gifts = giftCounts(household);
  const tel = telHref(household.primaryPhone);
  const wa = whatsappHref(household.primaryPhone);
  const mail = mailtoHref(household.email ?? "");

  return (
    <div className="flex flex-1 flex-col gap-4 px-5 py-6">
      <PageHeader
        onBack={onBack}
        title={household.name}
        subtitle={
          <>
            {HOUSEHOLD_STATUS_LABELS[household.status]} · {TIER_LABELS[household.tier]} ·{" "}
            {sideLabel}
          </>
        }
      />

      <div className="flex gap-3">
        <PrimaryButton onClick={onEdit}>Edit</PrimaryButton>
        <SecondaryButton onClick={onNames}>Names</SecondaryButton>
      </div>

      <dl className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
        <Row label="Planned">
          {heads} {heads === 1 ? "person" : "people"}
          {cost > 0 ? ` · ${formatINR(cost)} projected` : ""}
        </Row>

        {household.relationship ? <Row label="Relationship">{household.relationship}</Row> : null}

        <Row label="Invited to">
          {eventNames.length > 0 ? (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {eventNames.map((e) => (
                <span key={e.id} className="flex items-center gap-1">
                  <OptionMark colour={e.colour} icon={e.icon} className="h-2 w-2" />
                  {e.name}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-stone-400">No events yet — not in any count.</span>
          )}
        </Row>

        {household.travelNeeded ? <Row label="Travel">Needed</Row> : null}

        {household.accommodationNeeded ? (
          <Row label="Accommodation">
            Needed{household.roomsNeeded ? ` · ${household.roomsNeeded} rooms` : ""}
            {household.nightsNeeded ? ` · ${household.nightsNeeded} nights` : ""}
          </Row>
        ) : null}

        {gifts.total > 0 ? (
          <Row label="Gifts">
            {[
              gifts.family > 0 ? `${gifts.family} family` : null,
              gifts.male > 0 ? `${gifts.male} male` : null,
              gifts.female > 0 ? `${gifts.female} female` : null,
              gifts.kids > 0 ? `${gifts.kids} kids` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Row>
        ) : null}

        {household.address ? <Row label="Address">{household.address}</Row> : null}

        {household.notes ? <Row label="Notes">{household.notes}</Row> : null}
      </dl>

      <InviteSection
        household={household}
        events={eventNames}
        messages={messages}
        onUpdate={onInviteUpdate}
      />

      <ShagunReceived tenantId={tenantId} householdId={household.id} />

      {household.primaryPhone ? (
        <p className="text-sm text-stone-500">{formatPhone(household.primaryPhone)}</p>
      ) : null}
      {household.email ? <p className="text-sm text-stone-500">{household.email}</p> : null}

      {/* Only rendered when the value actually parses — a dead tap that opens
          a dialler on nothing is worse than no link at all. */}
      {tel || wa || mail ? (
        <div className="flex flex-wrap gap-2">
          {tel ? <ActionLink href={tel} label="Call" /> : null}
          {wa ? <ActionLink href={wa} label="WhatsApp" external /> : null}
          {mail ? <ActionLink href={mail} label="Email" /> : null}
        </div>
      ) : null}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs font-medium text-stone-500">{label}</dt>
      <dd className="text-sm text-stone-700">{children}</dd>
    </div>
  );
}

/** What this family gave — the reason the shagun ledger links to households
 *  at all: so it can be returned in kind at their own functions.
 *  READ COST: one small bounded query (single-field equality — an automatic
 *  index, nothing to deploy), only while this profile is open. */
function ShagunReceived({ tenantId, householdId }: { tenantId: string; householdId: string }) {
  const load = useCallback(async () => {
    const snap = await getDocs(
      query(shagunCol(tenantId), where("householdId", "==", householdId), limit(20)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ShagunWithId);
  }, [tenantId, householdId]);
  const { data } = useLoader(load, "Could not load shagun.");
  const addHref = tenantHref(tenantId, `/guests/shagun?household=${encodeURIComponent(householdId)}`);
  if (!data) return null;
  if (data.length === 0) {
    return (
      <Link href={addHref} className="min-h-[44px] self-start py-2 text-sm font-medium text-amber-700">
        + Add shagun from this family
      </Link>
    );
  }
  const total = data.reduce((t, e) => t + (e.amountPaise > 0 ? e.amountPaise : 0), 0);
  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-medium">Shagun received: {formatINR(toPaise(total))}</p>
      <ul className="mt-1 text-xs text-amber-800">
        {data.map((e) => (
          <li key={e.id}>
            {e.amountPaise > 0 ? formatINR(e.amountPaise) : SHAGUN_KIND_LABELS[e.kind]}
            {e.notes ? ` · ${e.notes}` : ""}
          </li>
        ))}
      </ul>
      <Link href={addHref} className="mt-2 inline-block min-h-[44px] py-2 font-medium text-amber-700">
        + Add another
      </Link>
    </section>
  );
}
