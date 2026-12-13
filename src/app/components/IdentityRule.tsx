import { connection } from "next/server";
import { passCounts } from "@/lib/data";
import { th, td } from "../ui";

export const PASSES = [
  { pass: 1, rule: "Email normalizado idéntico", conf: "Alta", action: "Se fusiona automáticamente. Excepción: si el nombre Y el móvil son distintos, es un email compartido (familia): contacto aparte y a revisión." },
  { pass: 2, rule: "Sin email: móvil normalizado idéntico a un único contacto", conf: "Alta", action: "Se fusiona automáticamente." },
  { pass: 3, rule: "Mismo móvil en contactos con emails distintos", conf: "Media", action: "Se fusiona y se marca. El contacto perdedor queda apuntando al superviviente (merged_into)." },
  { pass: 4, rule: "Mismo nombre + misma ciudad, sin email ni móvil en común", conf: "Baja", action: "NO se fusiona. Se crea contacto propio y va a la cola de revisión." },
  { pass: 5, rule: "Nada coincide", conf: "—", action: "Contacto propio. Se cuentan: son el tamaño del problema de identidad." },
];

export async function IdentityRule() {
  await connection();
  const c = await passCounts();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr><th className={th}>Pasada</th><th className={th}>Regla</th><th className={th}>Confianza</th><th className={th}>Qué hace</th><th className={`${th} text-right`}>Filas</th></tr></thead>
        <tbody>
          <tr className="text-stone-500"><td className={td}>0</td><td className={td}>Duplicado exacto de otra fila de la misma fuente</td><td className={td}>—</td><td className={td}>Se enlaza al mismo contacto; no cuenta como interacción.</td><td className={`${td} text-right tabular-nums`}>{c.by[0]?.n ?? 0}</td></tr>
          {PASSES.map((p) => (
            <tr key={p.pass}>
              <td className={td}>{p.pass}</td><td className={td}>{p.rule}</td><td className={td}>{p.conf}</td><td className={td}>{p.action}</td>
              <td className={`${td} text-right tabular-nums`}>{c.by[p.pass]?.n ?? 0}</td>
            </tr>
          ))}
          <tr><td className={td}>—</td><td className={td} colSpan={3}>Sin resolver: filas sin ningún identificador usable (ni email, ni móvil, ni nombre)</td><td className={`${td} text-right tabular-nums`}>{c.unresolved}</td></tr>
          <tr className="font-semibold"><td className={td} colSpan={4}>Total de filas de origen</td><td className={`${td} text-right tabular-nums`}>{c.total}</td></tr>
        </tbody>
      </table>
    </div>
  );
}
