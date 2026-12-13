// Piezas visuales compartidas (sin librerías de componentes).
import type { ReactNode } from "react";

export function Badge({ ok, children, title }: { ok: boolean; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${ok ? "bg-emerald-100 text-emerald-800" : "bg-stone-100 text-stone-500 line-through"}`}>
      {children}
    </span>
  );
}

const LC: Record<string, string> = {
  prospecto: "bg-sky-100 text-sky-800",
  nueva: "bg-violet-100 text-violet-800",
  recurrente: "bg-emerald-100 text-emerald-800",
  inactiva: "bg-amber-100 text-amber-800",
};
export function Lifecycle({ stage }: { stage: string }) {
  return <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${LC[stage] ?? "bg-stone-100"}`}>{stage}</span>;
}

export function H1({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
      {sub && <p className="mt-1 text-sm text-stone-600 max-w-3xl">{sub}</p>}
    </div>
  );
}

export function Card({ title, children, className = "" }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-stone-200 bg-white p-4 ${className}`}>
      {title && <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">{title}</h2>}
      {children}
    </section>
  );
}

export function Loading() {
  return <p className="text-sm text-stone-500">Cargando datos…</p>;
}

export const th = "px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-stone-500 border-b border-stone-200";
export const td = "px-2 py-1.5 border-b border-stone-100 align-top";
