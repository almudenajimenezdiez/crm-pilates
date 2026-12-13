import { connection } from "next/server";
import { passCounts } from "@/lib/data";
import { th, td } from "../ui";

export const PASSES = [
  { pass: 1, rule: "Identical normalised email", conf: "High", action: "Merged automatically. Exception: if the name AND the mobile differ, it is a shared (family) email: separate contact, sent to review." },
  { pass: 2, rule: "No email: normalised mobile identical to exactly one contact", conf: "High", action: "Merged automatically." },
  { pass: 3, rule: "Same mobile on contacts with different emails", conf: "Medium", action: "Merged and flagged. The losing contact stays, pointing at the survivor (merged_into)." },
  { pass: 4, rule: "Same name + same city, no email or mobile in common", conf: "Low", action: "NOT merged. Gets its own contact and goes to the review queue." },
  { pass: 5, rule: "Nothing matched", conf: "—", action: "Own contact. Counted: these are the size of the identity problem." },
];

export async function IdentityRule() {
  await connection();
  const c = await passCounts();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr><th className={th}>Pass</th><th className={th}>Rule</th><th className={th}>Confidence</th><th className={th}>What it does</th><th className={`${th} text-right`}>Rows</th></tr></thead>
        <tbody>
          <tr className="text-stone-500"><td className={td}>0</td><td className={td}>Exact duplicate of another row in the same source</td><td className={td}>—</td><td className={td}>Linked to the same contact; not counted as an interaction.</td><td className={`${td} text-right tabular-nums`}>{c.by[0]?.n ?? 0}</td></tr>
          {PASSES.map((p) => (
            <tr key={p.pass}>
              <td className={td}>{p.pass}</td><td className={td}>{p.rule}</td><td className={td}>{p.conf}</td><td className={td}>{p.action}</td>
              <td className={`${td} text-right tabular-nums`}>{c.by[p.pass]?.n ?? 0}</td>
            </tr>
          ))}
          <tr><td className={td}>—</td><td className={td} colSpan={3}>Unresolved: rows with no usable identifier at all (no email, no mobile, no name)</td><td className={`${td} text-right tabular-nums`}>{c.unresolved}</td></tr>
          <tr className="font-semibold"><td className={td} colSpan={4}>Total source rows</td><td className={`${td} text-right tabular-nums`}>{c.total}</td></tr>
        </tbody>
      </table>
    </div>
  );
}
