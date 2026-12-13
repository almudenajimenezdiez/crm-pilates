"use client";
// Segment builder: every change of criteria recounts live.
import { useEffect, useState } from "react";
import type { Criteria } from "@/lib/segments";
import { saveSegment } from "../actions";

const LIFECYCLES = ["prospect", "new", "repeat", "lapsed"];
const PRESETS: { label: string; row: string; c: Criteria }[] = [
  { label: "Prospect conversion", row: "Prospect with consent who never bought", c: { channel: "whatsapp", lifecycle: ["prospect"], never_bought: true, acquisition_source: "trial" } },
  { label: "Reactivation (9 months)", row: "Consented, no interaction in nine months", c: { channel: "email", min_recency_days: 270, lifecycle: ["lapsed"] } },
  { label: "Class pack about to expire", row: "Bought a product with a known replacement cycle", c: { channel: "email", pack_expires_within_days: 21, control_pct: 20 } },
  { label: "Top 10% by value", row: "Top decile by value", c: { channel: "email", top_decile: true } },
];

type Count = { count: number; target: number; control: number; excluded: number };

export function Builder() {
  const [c, setC] = useState<Criteria>({ channel: "email" });
  const [row, setRow] = useState("");
  const [count, setCount] = useState<Count | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/segments/count", { method: "POST", body: JSON.stringify(c), signal: ctrl.signal });
        setCount(await res.json());
      } catch { /* aborted */ } finally { setLoading(false); }
    }, 200);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [c]);

  const set = <K extends keyof Criteria>(k: K, v: Criteria[K] | undefined) =>
    setC((prev) => { const n = { ...prev }; if (v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) delete n[k]; else n[k] = v; return n; });
  const num = (v: string) => (v === "" ? undefined : Number(v));
  const input = "mt-1 w-full rounded border border-stone-300 px-2 py-1 text-sm";

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <span className="text-sm text-stone-500">Templates from the activation menu:</span>
          {PRESETS.map((p) => (
            <button key={p.label} type="button" onClick={() => { setC(p.c); setRow(p.row); }} className="rounded border border-stone-300 px-2 py-0.5 text-xs hover:bg-stone-100">{p.label}</button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">Channel
            <select className={input} value={c.channel} onChange={(e) => set("channel", e.target.value as Criteria["channel"])}>
              <option value="email">Email</option><option value="whatsapp">WhatsApp</option>
            </select>
          </label>
          <fieldset className="text-sm">Lifecycle
            <div className="mt-1 flex flex-wrap gap-3">
              {LIFECYCLES.map((l) => (
                <label key={l} className="flex items-center gap-1">
                  <input type="checkbox" checked={c.lifecycle?.includes(l) ?? false}
                    onChange={(e) => set("lifecycle", e.target.checked ? [...(c.lifecycle ?? []), l] : (c.lifecycle ?? []).filter((x) => x !== l))} />{l}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="text-sm">No activity for at least (days)
            <input type="number" min={0} className={input} value={c.min_recency_days ?? ""} onChange={(e) => set("min_recency_days", num(e.target.value))} />
          </label>
          <label className="text-sm">Some activity in the last (days)
            <input type="number" min={0} className={input} value={c.max_recency_days ?? ""} onChange={(e) => set("max_recency_days", num(e.target.value))} />
          </label>
          <label className="text-sm">Minimum total spend (€)
            <input type="number" min={0} className={input} value={c.min_total_spend ?? ""} onChange={(e) => set("min_total_spend", num(e.target.value))} />
          </label>
          <label className="text-sm">Acquired via
            <select className={input} value={c.acquisition_source ?? ""} onChange={(e) => set("acquisition_source", (e.target.value || undefined) as Criteria["acquisition_source"])}>
              <option value="">any source</option><option value="bookings">booking app</option><option value="pos">front-desk POS</option><option value="trial">trial class form</option>
            </select>
          </label>
          <label className="text-sm">Class pack expires within (days)
            <input type="number" min={0} className={input} value={c.pack_expires_within_days ?? ""} onChange={(e) => set("pack_expires_within_days", num(e.target.value))} />
          </label>
          <label className="text-sm">Preferred class
            <select className={input} value={c.preferred_class_type ?? ""} onChange={(e) => set("preferred_class_type", e.target.value || undefined)}>
              <option value="">any</option>{["reformer", "mat", "barre", "prenatal"].map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!c.never_bought} onChange={(e) => set("never_bought", e.target.checked || undefined)} />Never bought and never took a class</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!c.top_decile} onChange={(e) => set("top_decile", e.target.checked || undefined)} />Top 10% by value</label>
          <label className="text-sm">Control group (%)
            <input type="number" min={0} max={50} className={input} value={c.control_pct ?? ""} onChange={(e) => set("control_pct", num(e.target.value))} />
          </label>
        </div>
        <p className="rounded bg-stone-100 p-2 text-xs text-stone-600">
          There is no box to include people without consent: the channel filter is always applied inside the database, not here.
        </p>
      </div>

      <div className="space-y-4">
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-4">
          <div className="text-sm text-stone-500">People in the segment right now {loading && "· counting…"}</div>
          <div className="text-4xl font-semibold tabular-nums">{count?.count ?? "…"}</div>
          {count && (
            <ul className="mt-2 space-y-0.5 text-sm text-stone-600">
              {c.control_pct ? <li>{count.target} receive the action · {count.control} in the control group</li> : null}
              <li>{count.excluded} match the rule but are kept out for lack of consent or {c.channel === "email" ? "email address" : "mobile"}</li>
            </ul>
          )}
        </div>
        <form action={saveSegment} className="space-y-2">
          <input type="hidden" name="criteria" value={JSON.stringify(c)} />
          <label className="block text-sm">Segment name<input required name="name" className={input} /></label>
          <label className="block text-sm">Activation menu row<input name="activation_row" value={row} onChange={(e) => setRow(e.target.value)} className={input} /></label>
          <label className="block text-sm">What it is for<textarea name="description" rows={2} className={input} /></label>
          <button className="rounded bg-stone-900 px-3 py-1.5 text-sm text-white">Save definition</button>
          <p className="text-xs text-stone-500">The rule (JSON) is saved, not the list. Reopening it recomputes it.</p>
        </form>
        <pre className="overflow-x-auto rounded bg-stone-900 p-2 text-xs text-stone-100">{JSON.stringify(c, null, 2)}</pre>
      </div>
    </div>
  );
}
