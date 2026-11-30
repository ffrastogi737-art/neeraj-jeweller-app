import type { ReactNode } from "react";
import { supabase } from "../supabase";
import { onLinkClick } from "../route";
import { GROUPS, MODULES } from "../modules";
import type { Workspace } from "../lib";
import BusinessSwitcher from "./BusinessSwitcher";
import Icon from "./Icon";

// Reference: exactly four tabs. "Create" opens Add product (a real action).
const TABS = [
  { label: "Home", path: "/", icon: "home" },
  { label: "Products", path: "/products", icon: "layers" },
  { label: "Create", path: "/products/new", icon: "plus-square" },
  { label: "More", path: "/more", icon: "grid" },
];

const isActive = (path: string, current: string) =>
  path === "/" ? current === "/"
    : path === "/products" ? current === "/products" || (current.startsWith("/products/") && current !== "/products/new")
    : path === "/more" ? current === "/more" || current.startsWith("/m/") || current.startsWith("/posts")
      || ["/memory", "/categories", "/calendar", "/brand", "/approvals"].includes(current)
    : current.startsWith(path);

export function SoonBadge() {
  return <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-500">Soon</span>;
}

/** Lotus emblem between two thin gold lines, as in the reference header. */
function Emblem() {
  return (
    <div aria-hidden="true" className="flex items-center justify-center gap-2 text-gold">
      <span className="h-px w-14 bg-gold/60" />
      <svg viewBox="0 0 32 20" className="h-5 w-8" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinejoin="round">
        <path d="M16 2c3 3.5 3 9 0 13-3-4-3-9.5 0-13z" />
        <path d="M16 15c-2.5-4-7-6-11-5.5 1 4 5.5 6.5 11 5.5zM16 15c2.5-4 7-6 11-5.5-1 4-5.5 6.5-11 5.5z" />
        <path d="M6 17.5h20" />
      </svg>
      <span className="h-px w-14 bg-gold/60" />
    </div>
  );
}

export function Brand({ size = "text-[28px]" }: { size?: string }) {
  return (
    <div className="flex flex-col items-center">
      <Emblem />
      <p className={`font-serif ${size} leading-tight tracking-tight text-forest`}>Jewellery Studio</p>
    </div>
  );
}

export default function Shell({ ws, path, children }: { ws: Workspace; path: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh md:flex">
      {/* Sidebar: tablets and desktop */}
      <aside className="hidden w-72 shrink-0 border-r border-gold/20 bg-white/50 md:block">
        <div className="sticky top-0 flex max-h-dvh flex-col overflow-y-auto p-4">
          <div className="pb-5 pt-2"><Brand size="text-2xl" /></div>
          <nav aria-label="Modules" className="flex flex-col gap-4">
            {GROUPS.map((g) => (
              <div key={g}>
                <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">{g}</p>
                {MODULES.filter((m) => m.group === g).map((m) => (
                  <a key={m.id} href={m.path} onClick={onLinkClick}
                     aria-current={(m.path === "/" ? path === "/" : path.startsWith(m.path)) ? "page" : undefined}
                     className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm ${
                       (m.path === "/" ? path === "/" : path.startsWith(m.path)) ? "bg-forest text-white" : "text-stone-700 hover:bg-gold-soft/50"}`}>
                    <span className="truncate">{m.label}</span>
                    {m.status === "soon" && <SoonBadge />}
                  </a>
                ))}
              </div>
            ))}
          </nav>
          <button onClick={() => supabase.auth.signOut()} className="mt-6 rounded-lg px-2 py-2 text-left text-sm text-stone-600 underline">
            Sign out
          </button>
        </div>
      </aside>

      {/* pb clears the fixed bottom bar on phones (bar height + safe area). */}
      <div className="min-w-0 flex-1 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-8">
        {/* Not sticky on phones: it scrolls away instead of covering content. */}
        <header className="z-10 bg-cream/95 px-4 pb-2 pt-5 md:sticky md:top-0 md:border-b md:border-gold/20 md:pt-3 md:backdrop-blur">
          <div className="mx-auto flex max-w-5xl flex-col gap-4">
            <div className="md:hidden"><Brand /></div>
            <div className="w-full md:ml-auto md:max-w-xl">
              <BusinessSwitcher businesses={ws.businesses} value={ws.selected} onChange={ws.choose} />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-4">{children}</main>
      </div>

      {/* Bottom navigation: phones */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 rounded-t-3xl border-t border-gold/25 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(42,38,32,0.06)] backdrop-blur md:hidden">
        {TABS.map((t) => {
          const active = isActive(t.path, path);
          return (
            <a key={t.path} href={t.path} onClick={onLinkClick} aria-current={active ? "page" : undefined}
               className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[13px] ${active ? "font-semibold text-forest" : "text-stone-500"}`}>
              <Icon name={t.icon} className="h-6 w-6" filled={active && t.icon !== "plus-square"} />
              {t.label}
              <span aria-hidden="true" className={`h-0.5 w-12 rounded-full ${active ? "bg-forest" : "bg-transparent"}`} />
            </a>
          );
        })}
      </nav>
    </div>
  );
}
