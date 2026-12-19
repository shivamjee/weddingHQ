"use client";

// A named guest's profile — read-only, reached by tapping their row on the
// Names screen. Falls back to the household's phone/email when the guest has
// none of their own (most won't — the household is the invitation unit).

import { ActionLink, PrimaryButton, SecondaryButton } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/PageHeader";
import { formatPhone, mailtoHref, telHref, whatsappHref } from "@/lib/phone";
import { hasLeg, legSummary, travelOf } from "@/lib/travel";
import {
  AGE_GROUP_LABELS,
  TRAVEL_MODE_LABELS,
  type GuestWithId,
  type HouseholdWithId,
} from "@/types";

export function GuestView({
  guest,
  household,
  onEdit,
  onRemove,
  onTravel,
  onBack,
}: {
  guest: GuestWithId;
  household: HouseholdWithId;
  /** Opens the travel form. Omitted in the cross-household browser, same as
   *  Edit/Remove. */
  onTravel?: () => void;
  /** Omit either when this guest was reached by browsing across households
   *  (NamedGuestsBrowser) rather than from their own household's Names screen —
   *  editing there stays one tap further, on the household it belongs to. */
  onEdit?: () => void;
  onRemove?: () => void;
  onBack: () => void;
}) {
  const phone = guest.phone || household.primaryPhone;
  const email = guest.email || household.email || "";
  const tel = telHref(phone);
  const wa = whatsappHref(phone);
  const mail = mailtoHref(email);
  const travel = travelOf(guest);
  const modeLabel = (m: keyof typeof TRAVEL_MODE_LABELS) => TRAVEL_MODE_LABELS[m];

  return (
    <div className="flex flex-1 flex-col gap-4 px-5 py-6">
      <PageHeader onBack={onBack} title={guest.name} subtitle={AGE_GROUP_LABELS[guest.ageGroup]} />

      {onEdit || onRemove || onTravel ? (
        <div className="flex flex-wrap gap-3">
          {onEdit ? <PrimaryButton onClick={onEdit}>Edit</PrimaryButton> : null}
          {onTravel ? <SecondaryButton onClick={onTravel}>Travel</SecondaryButton> : null}
          {onRemove ? <SecondaryButton onClick={onRemove}>Remove</SecondaryButton> : null}
        </div>
      ) : null}

      {hasLeg(travel.arrival) || hasLeg(travel.departure) ? (
        <dl className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
          {hasLeg(travel.arrival) ? (
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs font-medium text-stone-500">Arriving</dt>
              <dd className="text-sm text-stone-700">
                {legSummary(travel.arrival, modeLabel) || "Details to come"}
                {travel.arrival.by ? ` · pickup: ${travel.arrival.by}` : ""}
              </dd>
            </div>
          ) : null}
          {hasLeg(travel.departure) ? (
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs font-medium text-stone-500">Leaving</dt>
              <dd className="text-sm text-stone-700">
                {legSummary(travel.departure, modeLabel) || "Details to come"}
                {travel.departure.by ? ` · drop: ${travel.departure.by}` : ""}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {guest.dietary || guest.notes ? (
        <dl className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
          {guest.dietary ? (
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs font-medium text-stone-500">Dietary</dt>
              <dd className="text-sm text-stone-700">{guest.dietary}</dd>
            </div>
          ) : null}
          {guest.notes ? (
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs font-medium text-stone-500">Notes</dt>
              <dd className="text-sm text-stone-700">{guest.notes}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {phone ? <p className="text-sm text-stone-500">{formatPhone(phone)}</p> : null}
      {email ? <p className="text-sm text-stone-500">{email}</p> : null}
      {!guest.phone && household.primaryPhone ? (
        <p className="text-xs text-stone-400">Via {household.name}&rsquo;s number.</p>
      ) : null}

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
