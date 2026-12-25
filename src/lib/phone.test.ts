import { describe, it, expect } from "vitest";
import { formatPhone, guessCountry, joinPhone, mailtoHref, splitPhone, telHref, toInternational, whatsappHref } from "./phone";

describe("toInternational — every way a family writes a number", () => {
  it("a bare 10-digit mobile gets +91", () => {
    expect(toInternational("9876543210")).toBe("919876543210");
  });
  it("ignores spaces, dashes and brackets", () => {
    expect(toInternational("98765 43210")).toBe("919876543210");
    expect(toInternational("98765-43210")).toBe("919876543210");
    expect(toInternational("(98765) 43210")).toBe("919876543210");
  });
  it("strips the Indian trunk zero", () => {
    expect(toInternational("098765 43210")).toBe("919876543210");
  });
  it("leaves an already-prefixed number alone", () => {
    expect(toInternational("919876543210")).toBe("919876543210");
    expect(toInternational("+91 98765 43210")).toBe("919876543210");
  });
  it("treats 00 as +, without mistaking it for a trunk zero", () => {
    expect(toInternational("0091 98765 43210")).toBe("919876543210");
  });
  it("keeps a non-Indian number as given rather than forcing +91 onto it", () => {
    expect(toInternational("+1 480 555 0142")).toBe("14805550142");
  });
  it("doesn't put +91 on a number that is clearly American", () => {
    expect(toInternational("480 555 0142")).toBe("14805550142");
    expect(toInternational("(602) 555-0142")).toBe("16025550142");
    expect(toInternational("1 (602) 555-0142")).toBe("16025550142");
  });
  it("sees a + that isn't the very first character", () => {
    expect(toInternational("(+65) 9123 4567")).toBe("6591234567");
    expect(toInternational("\u202A+65 9123 4567\u202C")).toBe("6591234567");
  });
  it("an ambiguous number without a code is read as Indian", () => {
    expect(guessCountry("602 555 0142")).toBe("91");
    expect(guessCountry("+1 602 555 0142")).toBeNull();
  });
  it("passes an STD landline through as typed", () => {
    // 011 2345 6789 is 11 digits starting with 0 → trunk zero stripped.
    expect(toInternational("011 2345 6789")).toBe("911123456789");
    // An 8-digit local landline is not guessed at.
    expect(toInternational("2345 6789")).toBe("23456789");
  });
  it("returns null for too few digits, so no dead link is rendered", () => {
    expect(toInternational("")).toBeNull();
    expect(toInternational("12345")).toBeNull();
    expect(toInternational("ask Mum")).toBeNull();
  });
});

describe("link builders", () => {
  it("tel: carries the + so a phone dials internationally", () => {
    expect(telHref("98765 43210")).toBe("tel:+919876543210");
  });
  it("wa.me takes digits only — no +, no spaces", () => {
    // A wa.me link with a + or a space opens WhatsApp on "invalid number"
    // rather than failing loudly, which is why this is asserted.
    expect(whatsappHref("+91 98765 43210")).toBe("https://wa.me/919876543210");
  });
  it("both return null when there is nothing to dial", () => {
    expect(telHref("")).toBeNull();
    expect(whatsappHref("n/a")).toBeNull();
  });
  it("mailto only for something that looks like an address", () => {
    expect(mailtoHref(" taj@example.com ")).toBe("mailto:taj@example.com");
    expect(mailtoHref("not an email")).toBeNull();
    expect(mailtoHref("")).toBeNull();
  });
});

describe("formatPhone", () => {
  it("groups a 10-digit mobile", () => {
    expect(formatPhone("9876543210")).toBe("98765 43210");
  });
  it("shows the +1 it will dial for an American number", () => {
    expect(formatPhone("4805550142")).toBe("+1 480 555 0142");
  });
  it("leaves anything else as typed", () => {
    expect(formatPhone("+91 98765 43210")).toBe("+91 98765 43210");
    expect(formatPhone("011 2345 6789")).toBe("011 2345 6789");
  });
});

describe("the country picker", () => {
  it("saves the picked code with the number", () => {
    expect(joinPhone("1", "602 555 0142")).toBe("+1 602 555 0142");
    expect(joinPhone("91", "98765 43210")).toBe("+91 98765 43210");
    expect(joinPhone("91", "")).toBe("");
  });
  it("drops the local leading 0", () => {
    expect(toInternational(joinPhone("49", "0151 23456789"))).toBe("4915123456789");
    expect(toInternational(joinPhone("91", "098765 43210"))).toBe("919876543210");
  });
  it("doesn't add a code twice when one was pasted in", () => {
    expect(joinPhone("91", "919876543210")).toBe("+919876543210");
    expect(joinPhone("91", "+49 151 23456789")).toBe("+49 151 23456789");
  });
  it("splits a saved number back into code and number", () => {
    expect(splitPhone("+49 151 23456789")).toEqual({ code: "49", local: "151 23456789" });
    expect(splitPhone("+1 (602) 555-0142")).toEqual({ code: "1", local: "(602) 555-0142" });
    expect(splitPhone("0091 98765 43210")).toEqual({ code: "91", local: "98765 43210" });
    expect(splitPhone("14805550142")).toEqual({ code: "1", local: "4805550142" });
    expect(splitPhone("602 555 0142")).toEqual({ code: "91", local: "602 555 0142" });
    expect(splitPhone("+977 9812345678")).toEqual({ code: "", local: "+977 9812345678" });
    expect(splitPhone("")).toEqual({ code: "91", local: "" });
  });
});
