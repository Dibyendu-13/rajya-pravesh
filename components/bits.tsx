"use client";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { STATES } from "@/lib/data";
import type { Me, World } from "@/lib/types";

export type Ctx = {
  me: Me | null; world: World | null; spice: boolean; sound: boolean;
  refresh: () => Promise<void>; toast: (m: string) => void; go: (hash: string) => void; askHome: (then?: () => void) => void;
};
export const Game = createContext<Ctx>(null!);
export const useGame = () => useContext(Game);

export const MOODS = { open: ["Dil khol ke bulate hain", "var(--yes)"], mixed: ["Mood pe depend", "var(--mid)"], strict: ["Khadoos", "var(--no)"] } as const;
/** Real votes decide a state's mood once it has 20 in a week. Until then, its starting mood is used. */
export function mood(id: string, world: World | null) {
  const s = world?.states[id], n = s ? s.yes + s.no : 0;
  const rate = s && n >= 20 ? s.yes / n : STATES[id].open;
  return MOODS[rate >= .55 ? "open" : rate >= .47 ? "mixed" : "strict"];
}

export function Tally({ yes, no, need }: { yes: number; no: number; need: number }) {
  return <>{([["Haan", yes, "y", "✓"], ["Naa", no, "n", "✗"]] as const).map(([label, n, c, m]) =>
    <div className="tally" key={label} style={{ "--need": need } as React.CSSProperties} role="img" aria-label={`${label}: ${n} of ${need}`}><span>{label}</span>{Array.from({ length: need }, (_, i) => <i key={i} className={i < n ? c : ""}>{i < n ? m : ""}</i>)}</div>)}</>;
}
export function Stamp({ yes, seed, children }: { yes: boolean; seed: number; children: ReactNode }) {
  return <div className={`stamp thud ${yes ? "" : "no"}`} style={{ "--r": `${(seed * 37 % 13) - 6}deg` } as React.CSSProperties}>{children}</div>;
}
export function Dialog({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} onCancel={e => { e.preventDefault(); onClose(); }}><div className="file"><div className="sheet">{children}</div></div></dialog>;
}
