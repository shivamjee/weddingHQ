"use client";

// A task's checklist (Phase 6) — the puja samagri list, "what the ladkiwale
// bring to the haldi". Two uses:
//   • editing (TaskForm): add, rename, remove, paste a whole list at once
//   • ticking (TaskView): tick items off and say which side provides each one
// Both work on a plain ChecklistItem[]; the caller owns the write.

import { useState } from "react";
import { TextArea, TextInput } from "@/components/ui/form";
import { parseChecklistText } from "@/lib/tasks";
import { useTenant } from "@/lib/tenants/TenantProvider";
import type { ChecklistItem, Side } from "@/types";

const NEXT_SIDE: Record<string, Side | null> = { none: "a", a: "b", b: null };

/** The side pill: tap to cycle nobody → side A → side B → nobody. */
function SidePill({ side, onChange }: { side: Side | null; onChange: (s: Side | null) => void }) {
  const { sideLabel } = useTenant();
  return (
    <button
      type="button"
      onClick={() => onChange(NEXT_SIDE[side ?? "none"])}
      aria-label="Which side provides this — tap to change"
      className={`min-h-[36px] shrink-0 rounded-full border px-3 text-xs font-medium ${
        side ? "border-rose-300 bg-rose-50 text-rose-700" : "border-dashed border-stone-300 text-stone-400"
      }`}
    >
      {side ? sideLabel(side) : "Who?"}
    </button>
  );
}

export function ChecklistEditor({
  items,
  onChange,
}: {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
}) {
  const [newItem, setNewItem] = useState("");
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");

  const update = (i: number, patch: Partial<ChecklistItem>) =>
    onChange(items.map((item, j) => (j === i ? { ...item, ...patch } : item)));

  function add() {
    const lines = parseChecklistText(newItem);
    if (lines.length === 0) return;
    onChange([...items, ...lines.map((text) => ({ text, done: false, side: null }))]);
    setNewItem("");
  }

  return (
    <div className="flex flex-col gap-2">
      {items.map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          <TextInput
            value={item.text}
            onChange={(e) => update(i, { text: e.target.value })}
            aria-label={`Item ${i + 1}`}
          />
          <SidePill side={item.side} onChange={(side) => update(i, { side })} />
          <button
            type="button"
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            aria-label={`Remove ${item.text}`}
            className="min-h-[44px] min-w-[44px] shrink-0 text-lg text-stone-400 hover:text-rose-600"
          >
            ×
          </button>
        </div>
      ))}

      <div className="flex items-center gap-2">
        <TextInput
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault(); // don't submit the whole task form
              add();
            }
          }}
          placeholder="Add an item — haldi, kumkum, mango leaves…"
        />
        <button
          type="button"
          onClick={add}
          disabled={!newItem.trim()}
          className="min-h-[44px] shrink-0 px-2 text-sm font-medium text-rose-600 disabled:opacity-40"
        >
          Add
        </button>
      </div>

      {pasting ? (
        <div className="flex flex-col gap-2">
          <TextArea
            rows={6}
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder={"Paste the list from WhatsApp — one item per line.\n1. Haldi\n2. Kumkum\n- Mango leaves"}
            autoFocus
          />
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                const lines = parseChecklistText(pasted);
                onChange([...items, ...lines.map((text) => ({ text, done: false, side: null }))]);
                setPasted("");
                setPasting(false);
              }}
              disabled={parseChecklistText(pasted).length === 0}
              className="min-h-[44px] text-sm font-medium text-rose-600 disabled:opacity-40"
            >
              Add {parseChecklistText(pasted).length || ""} items
            </button>
            <button
              type="button"
              onClick={() => setPasting(false)}
              className="min-h-[44px] text-sm text-stone-500"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPasting(true)}
          className="min-h-[44px] self-start px-1 text-sm font-medium text-rose-600"
        >
          Paste a whole list
        </button>
      )}
    </div>
  );
}

/** Tick-off view on the task's profile. Grouped by who provides it, so each
 *  family sees its own list at a glance. */
export function ChecklistTicker({
  items,
  onChange,
}: {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
}) {
  const { sideLabel } = useTenant();
  const groups: { key: string; label: string; side: Side | null }[] = [
    { key: "a", label: `${sideLabel("a")}'s side brings`, side: "a" },
    { key: "b", label: `${sideLabel("b")}'s side brings`, side: "b" },
    { key: "none", label: "Not assigned", side: null },
  ];
  const done = items.filter((i) => i.done).length;

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-stone-700">Checklist</h2>
        <span className="text-xs text-stone-400">
          {done} of {items.length} done
        </span>
      </div>
      {groups.map((g) => {
        const rows = items.map((item, index) => ({ item, index })).filter(({ item }) => item.side === g.side);
        if (rows.length === 0) return null;
        return (
          <div key={g.key} className="flex flex-col gap-1">
            {items.some((i) => i.side) ? (
              <h3 className="text-xs font-medium text-stone-500">{g.label}</h3>
            ) : null}
            {rows.map(({ item, index }) => (
              <div key={index} className="flex items-center gap-2">
                <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={(e) =>
                      onChange(items.map((it, j) => (j === index ? { ...it, done: e.target.checked } : it)))
                    }
                    className="h-5 w-5 shrink-0 accent-rose-500"
                  />
                  <span className={item.done ? "text-stone-400 line-through" : "text-stone-700"}>
                    {item.text}
                  </span>
                </label>
                <SidePill
                  side={item.side}
                  onChange={(side) =>
                    onChange(items.map((it, j) => (j === index ? { ...it, side } : it)))
                  }
                />
              </div>
            ))}
          </div>
        );
      })}
    </section>
  );
}
