// Turning a phone number as somebody typed it into links that actually work.
//
// This is most of why Contacts exists on a phone (FEATURES.md §5): tap to dial,
// tap to WhatsApp. The failure mode is silent — a wa.me link built from a badly
// normalised number opens WhatsApp on "invalid number" rather than erroring, so
// it is easy to ship broken and never notice. Hence the unit tests.
//
// DEFAULT COUNTRY: India (+91). Numbers will be entered in every format a
// family uses — "98765 43210", "098765 43210", "+91 98765-43210" — and all of
// them mean the same person.
//
// The one exception is a number that is clearly American (guessCountry below).
// 602 555 0142 is NOT clear: it has the shape of an Indian mobile too. So
// PhoneInput (components/ui/form.tsx) has a country picker and saves the code
// with the number; guessing is only for numbers saved or imported without one.

const INDIA_CC = "91";
const US_CC = "1";

/** Digits only, with a leading "+" preserved as a marker that the country code
 *  is already present. */
function digits(input: string): { value: string; explicitPlus: boolean } {
  const trimmed = input.trim();
  return {
    value: trimmed.replace(/\D/g, ""),
    // A "+" anywhere before the first digit counts: "(+65) 9123 4567", or the
    // invisible direction mark iPhones put in front of a copied number.
    explicitPlus: /^\D*\+/.test(trimmed) || trimmed.startsWith("00"),
  };
}

/**
 * The country code we have to GUESS, for 10 digits typed without one. Null when
 * nothing is guessed (a code is already there, or it isn't a 10-digit number).
 *
 * Indian mobiles start 6–9, so 2–5 is read as American, as is a bracketed
 * 3-digit area code, "(602) 555-0142".
 * ponytail: an Indian landline typed without its leading 0 (40 2345 6789) reads
 * as American; type the 0, or pick India on the form.
 */
export function guessCountry(phone: string): "91" | "1" | null {
  const { value, explicitPlus } = digits(phone);
  if (explicitPlus || value.length !== 10) return null;
  const american = /^[2-5]\d\d[2-9]/.test(value) || /^\D*\([2-9]\d\d\)/.test(phone);
  return american ? US_CC : INDIA_CC;
}

/** The country codes offered beside every phone box. Anywhere else: "Other",
 *  and the number is typed with its own "+". */
export const COUNTRY_CODES = [
  { code: "91", label: "🇮🇳 +91" },
  { code: "1", label: "🇺🇸 +1" },
  { code: "49", label: "🇩🇪 +49" },
  { code: "44", label: "🇬🇧 +44" },
  { code: "971", label: "🇦🇪 +971" },
  { code: "65", label: "🇸🇬 +65" },
  { code: "61", label: "🇦🇺 +61" },
  { code: "31", label: "🇳🇱 +31" },
  { code: "33", label: "🇫🇷 +33" },
] as const;

/** A stored number split for the form: the picked code ("" = Other) and the
 *  rest. A number saved without a code shows whichever one it is being given. */
export function splitPhone(phone: string): { code: string; local: string } {
  const trimmed = phone.trim();
  if (!trimmed) return { code: INDIA_CC, local: "" };
  const { value, explicitPlus } = digits(trimmed);
  if (!explicitPlus) {
    if (value.length > 10) {
      // 14805550142, 919876543210 or 098765 43210: already complete.
      const intl = toInternational(trimmed)!;
      const known = COUNTRY_CODES.find((c) => intl.startsWith(c.code));
      if (known) return { code: known.code, local: intl.slice(known.code.length) };
    }
    return { code: guessCountry(trimmed) ?? INDIA_CC, local: trimmed };
  }
  const intl = value.replace(/^00/, "");
  const known = COUNTRY_CODES.find((c) => intl.startsWith(c.code));
  if (!known) return { code: "", local: trimmed };
  // Drop the code's digits but keep the spacing they typed after it.
  let rest = trimmed.replace(/^\D*(00)?/, "");
  for (const d of known.code) rest = rest.slice(rest.indexOf(d) + 1);
  return { code: known.code, local: rest.replace(/^[\s)-]+/, "") };
}

/** What gets saved: always "+code number", so nothing is left to guess. */
export function joinPhone(code: string, local: string): string {
  const { value, explicitPlus } = digits(local);
  if (!value) return "";
  if (!code || explicitPlus) return local.trim();
  // Pasted with the code but no "+": 919876543210.
  if (value.length >= code.length + 10 && value.startsWith(code)) return `+${value}`;
  // The 0 in front of 0151… or 098765… is only for dialling inside the country.
  return `+${code} ${local.trim().replace(/^(\D*)0/, "$1")}`;
}

/**
 * A number in full international form WITHOUT the "+" — what wa.me expects.
 * Returns null when there aren't enough digits to be a real number, so callers
 * hide the link rather than render one that goes nowhere.
 */
export function toInternational(phone: string): string | null {
  const { value, explicitPlus } = digits(phone);
  if (value.length < 7) return null;

  // "00" is the other way of writing "+" — strip it before anything else, or
  // 0091… would be read as a local number starting with a trunk zero.
  const withoutIddPrefix = explicitPlus && value.startsWith("00") ? value.slice(2) : value;

  // Already carries a country code.
  if (explicitPlus) return withoutIddPrefix;
  if (withoutIddPrefix.length === 12 && withoutIddPrefix.startsWith(INDIA_CC)) {
    return withoutIddPrefix;
  }

  // Indian trunk prefix: 0 98765 43210 → 91 98765 43210.
  if (withoutIddPrefix.length === 11 && withoutIddPrefix.startsWith("0")) {
    return `${INDIA_CC}${withoutIddPrefix.slice(1)}`;
  }
  // A bare local number.
  const guessed = guessCountry(phone);
  if (guessed) return `${guessed}${withoutIddPrefix}`;

  // Anything else (a landline with an STD code, an unusual length) is passed
  // through as typed. Guessing a country code onto it would be worse than
  // dialling exactly what someone wrote down.
  return withoutIddPrefix;
}

/** `tel:` link, or null when there is nothing dialable. */
export function telHref(phone: string): string | null {
  const intl = toInternational(phone);
  return intl ? `tel:+${intl}` : null;
}

/** WhatsApp deep link (FEATURES.md §5 — realistically where most vendor contact
 *  happens). wa.me takes digits only, no "+", no spaces. */
export function whatsappHref(phone: string, text?: string): string | null {
  const intl = toInternational(phone);
  if (!intl) return null;
  // `text` pre-fills the message box; the person still presses send in
  // WhatsApp themselves. Nothing is ever sent from the app.
  return text ? `https://wa.me/${intl}?text=${encodeURIComponent(text)}` : `https://wa.me/${intl}`;
}

/** `mailto:` link, or null when the address obviously isn't one. */
export function mailtoHref(email: string): string | null {
  const clean = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) ? `mailto:${clean}` : null;
}

/** Readable grouping for display: 9876543210 → "98765 43210", and an American
 *  number gets its +1. Leaves anything that isn't a bare 10-digit number exactly
 *  as typed. */
export function formatPhone(phone: string): string {
  const trimmed = phone.trim();
  const value = trimmed.replace(/\D/g, "");
  const guessed = guessCountry(phone);
  if (guessed === US_CC) {
    return `+1 ${value.slice(0, 3)} ${value.slice(3, 6)} ${value.slice(6)}`;
  }
  if (guessed) {
    return `${value.slice(0, 5)} ${value.slice(5)}`;
  }
  return trimmed;
}
