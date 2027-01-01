// Rupees per US dollar on a given day, to pre-fill the rate on the expense form.
//
// COST/PRIVACY: frankfurter.dev is free, needs no key, and is called straight
// from the browser. Only a date is sent, never an amount or anything about the
// wedding. If it is ever down, this returns null and the rate is typed by hand.
export async function fetchUsdRate(date: string, today: string): Promise<number | null> {
  try {
    const day = date && date < today ? date : "latest"; // future dates are a 404
    const res = await fetch(`https://api.frankfurter.dev/v1/${day}?base=USD&symbols=INR`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const rate = (await res.json())?.rates?.INR;
    return typeof rate === "number" && rate > 0 ? rate : null;
  } catch {
    return null;
  }
}
