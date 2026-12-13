import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "CRM · Núcleo Pilates",
  description: "CRM de un estudio de pilates: una única fuente de verdad sobre cada clienta (datos inventados).",
};

const NAV = [
  ["/", "Inicio"],
  ["/contactos", "Contactos"],
  ["/segmentos", "Segmentos"],
  ["/calidad", "Calidad de datos"],
  ["/modelo", "Modelo y regla"],
] as const;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full bg-stone-50 text-stone-900">
        <header className="border-b border-stone-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
            <Link href="/" className="font-semibold">Núcleo Pilates <span className="font-normal text-stone-500">· CRM</span></Link>
            <nav className="flex flex-wrap gap-4 text-sm">
              {NAV.map(([href, label]) => (
                <Link key={href} href={href} className="text-stone-600 hover:text-stone-900">{label}</Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 pb-8 text-xs text-stone-500">
          Proyecto académico. Todos los datos son inventados: ningún nombre, email ni teléfono pertenece a una persona real.
        </footer>
      </body>
    </html>
  );
}
