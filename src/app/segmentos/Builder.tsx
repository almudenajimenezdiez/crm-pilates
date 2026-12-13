"use client";
// Constructor de segmentos: cada cambio de criterio vuelve a contar en vivo.
import { useEffect, useState } from "react";
import type { Criteria } from "@/lib/segments";
import { saveSegment } from "../actions";

const LIFECYCLES = ["prospecto", "nueva", "recurrente", "inactiva"];
const PRESETS: { label: string; row: string; c: Criteria }[] = [
  { label: "Conversión de prospectos", row: "Prospecto con consentimiento que nunca compró", c: { channel: "whatsapp", lifecycle: ["prospecto"], never_bought: true, acquisition_source: "prueba" } },
  { label: "Reactivación (9 meses)", row: "Con consentimiento, sin interacción en nueve meses", c: { channel: "email", min_recency_days: 270, lifecycle: ["inactiva"] } },
  { label: "Bono a punto de caducar", row: "Producto con ciclo de reposición conocido", c: { channel: "email", bono_expires_within_days: 21, control_pct: 10 } },
  { label: "Top 10% por valor", row: "Top decil por valor", c: { channel: "email", top_decile: true } },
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
      } catch { /* cancelada */ } finally { setLoading(false); }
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
          <span className="text-sm text-stone-500">Plantillas del menú de activación:</span>
          {PRESETS.map((p) => (
            <button key={p.label} type="button" onClick={() => { setC(p.c); setRow(p.row); }} className="rounded border border-stone-300 px-2 py-0.5 text-xs hover:bg-stone-100">{p.label}</button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">Canal
            <select className={input} value={c.channel} onChange={(e) => set("channel", e.target.value as Criteria["channel"])}>
              <option value="email">Email</option><option value="whatsapp">WhatsApp</option>
            </select>
          </label>
          <fieldset className="text-sm">Ciclo de vida
            <div className="mt-1 flex flex-wrap gap-3">
              {LIFECYCLES.map((l) => (
                <label key={l} className="flex items-center gap-1">
                  <input type="checkbox" checked={c.lifecycle?.includes(l) ?? false}
                    onChange={(e) => set("lifecycle", e.target.checked ? [...(c.lifecycle ?? []), l] : (c.lifecycle ?? []).filter((x) => x !== l))} />{l}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="text-sm">Sin actividad desde hace al menos (días)
            <input type="number" min={0} className={input} value={c.min_recency_days ?? ""} onChange={(e) => set("min_recency_days", num(e.target.value))} />
          </label>
          <label className="text-sm">Con actividad en los últimos (días)
            <input type="number" min={0} className={input} value={c.max_recency_days ?? ""} onChange={(e) => set("max_recency_days", num(e.target.value))} />
          </label>
          <label className="text-sm">Gasto total mínimo (€)
            <input type="number" min={0} className={input} value={c.min_total_spend ?? ""} onChange={(e) => set("min_total_spend", num(e.target.value))} />
          </label>
          <label className="text-sm">Captada por
            <select className={input} value={c.acquisition_source ?? ""} onChange={(e) => set("acquisition_source", (e.target.value || undefined) as Criteria["acquisition_source"])}>
              <option value="">cualquier fuente</option><option value="reservas">app de reservas</option><option value="tpv">TPV de recepción</option><option value="prueba">clase de prueba</option>
            </select>
          </label>
          <label className="text-sm">Su bono caduca en los próximos (días)
            <input type="number" min={0} className={input} value={c.bono_expires_within_days ?? ""} onChange={(e) => set("bono_expires_within_days", num(e.target.value))} />
          </label>
          <label className="text-sm">Clase preferida
            <select className={input} value={c.preferred_class_type ?? ""} onChange={(e) => set("preferred_class_type", e.target.value || undefined)}>
              <option value="">cualquiera</option>{["reformer", "mat", "barre", "prenatal"].map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!c.never_bought} onChange={(e) => set("never_bought", e.target.checked || undefined)} />Nunca ha comprado ni ido a clase</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!c.top_decile} onChange={(e) => set("top_decile", e.target.checked || undefined)} />Top 10% por valor</label>
          <label className="text-sm">Grupo de control (%)
            <input type="number" min={0} max={50} className={input} value={c.control_pct ?? ""} onChange={(e) => set("control_pct", num(e.target.value))} />
          </label>
        </div>
        <p className="rounded bg-stone-100 p-2 text-xs text-stone-600">
          No hay casilla para incluir a personas sin consentimiento: el filtro del canal se aplica siempre dentro de la base de datos, no aquí.
        </p>
      </div>

      <div className="space-y-4">
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-4">
          <div className="text-sm text-stone-500">Personas en el segmento ahora mismo {loading && "· contando…"}</div>
          <div className="text-4xl font-semibold tabular-nums">{count?.count ?? "…"}</div>
          {count && (
            <ul className="mt-2 space-y-0.5 text-sm text-stone-600">
              {c.control_pct ? <li>{count.target} reciben la acción · {count.control} en grupo de control</li> : null}
              <li>{count.excluded} cumplen la regla pero quedan fuera por no tener consentimiento o {c.channel === "email" ? "email" : "móvil"}</li>
            </ul>
          )}
        </div>
        <form action={saveSegment} className="space-y-2">
          <input type="hidden" name="criteria" value={JSON.stringify(c)} />
          <label className="block text-sm">Nombre del segmento<input required name="name" className={input} /></label>
          <label className="block text-sm">Fila del menú de activación<input name="activation_row" value={row} onChange={(e) => setRow(e.target.value)} className={input} /></label>
          <label className="block text-sm">Para qué sirve<textarea name="description" rows={2} className={input} /></label>
          <button className="rounded bg-stone-900 px-3 py-1.5 text-sm text-white">Guardar definición</button>
          <p className="text-xs text-stone-500">Se guarda la regla (JSON), no la lista. Al reabrirlo se vuelve a calcular.</p>
        </form>
        <pre className="overflow-x-auto rounded bg-stone-900 p-2 text-xs text-stone-100">{JSON.stringify(c, null, 2)}</pre>
      </div>
    </div>
  );
}
