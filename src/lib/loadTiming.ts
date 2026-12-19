// Startup stage timings, shown on More → "Connection check" so slowness on a
// real phone can be measured without dev tools. First mark per name wins;
// times are ms since the page was opened (performance.now()). No cost: memory only.

const marks: Record<string, number> = {};

export function markLoad(name: string) {
  if (typeof performance !== "undefined" && marks[name] === undefined) {
    marks[name] = Math.round(performance.now());
  }
}

export function loadMarks(): [string, number][] {
  return Object.entries(marks).sort((a, b) => a[1] - b[1]);
}

/** localStorage key for the "compatibility connection" switch (firebase.ts). */
export const LONG_POLLING_KEY = "weddinghq:forceLongPolling";
