"use client";

// More → Connection check. Times a few real reads from this device and lists
// how long each startup stage took, so "the app is slow on my iPhone" becomes
// numbers. Also holds the compatibility-connection switch: Firestore's
// long-polling transport, which fixes slow/hanging reads on some Safari
// versions and networks. COST: "Run check" = 3 document reads.

import { useState } from "react";
import { getDoc } from "firebase/firestore";
import { SecondaryButton } from "@/components/ui/form";
import { tenantDoc } from "@/lib/paths";
import { LONG_POLLING_KEY, loadMarks } from "@/lib/loadTiming";

function readFlag() {
  try {
    return localStorage.getItem(LONG_POLLING_KEY) === "1";
  } catch {
    return false;
  }
}

export function ConnectionCheck({ tenantId }: { tenantId: string }) {
  const [reads, setReads] = useState<number[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [compat] = useState(readFlag);

  async function run() {
    setBusy(true);
    setError(null);
    const times: number[] = [];
    try {
      for (let i = 0; i < 3; i++) {
        const start = performance.now();
        // A server read every time — a cached answer would measure nothing.
        await getDoc(tenantDoc(tenantId));
        times.push(Math.round(performance.now() - start));
      }
      setReads(times);
    } catch (err) {
      setError((err as { code?: string }).code ?? "failed");
    } finally {
      setBusy(false);
    }
  }

  function toggleCompat() {
    try {
      if (compat) localStorage.removeItem(LONG_POLLING_KEY);
      else localStorage.setItem(LONG_POLLING_KEY, "1");
    } catch {
      /* storage unavailable — nothing to switch */
    }
    // The transport is chosen once, when Firestore starts: reload to apply.
    window.location.reload();
  }

  const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

  return (
    <details className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <summary className="min-h-[44px] cursor-pointer py-2 text-base font-medium text-stone-800">
        Connection check
      </summary>
      <div className="flex flex-col gap-3 pb-2 text-sm text-stone-600">
        <p>If the app feels slow, run this and send a screenshot.</p>
        <ul className="text-xs text-stone-500">
          {loadMarks().map(([name, ms]) => (
            <li key={name}>
              {name}: ready at {secs(ms)}
            </li>
          ))}
        </ul>
        <SecondaryButton onClick={run} disabled={busy}>
          {busy ? "Checking…" : "Run check"}
        </SecondaryButton>
        {reads ? <p>Reads: {reads.map(secs).join(" · ")}</p> : null}
        {error ? <p className="text-rose-600">Check failed: {error}</p> : null}
        <label className="flex min-h-[44px] items-center gap-3">
          <input type="checkbox" checked={compat} onChange={toggleCompat} className="h-5 w-5 accent-rose-500" />
          Compatibility connection {compat ? "(on)" : "(off)"} — try this if reads are slow
        </label>
      </div>
    </details>
  );
}
