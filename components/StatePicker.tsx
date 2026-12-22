"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { IDS, STATES } from "@/lib/data";
import { mood, useGame } from "./bits";

const SORTED = [...IDS].sort((a, b) => STATES[a].name.localeCompare(STATES[b].name));
const plain = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const SHORT: Record<string, string> = { jk: "j&k jandk kashmir", an: "andaman islands", dn: "daman diu dnh", od: "orissa", py: "pondicherry pondy", uk: "uttaranchal", tg: "ts", ka: "bangalore", mh: "bombay poona", wb: "calcutta bengal", tn: "madras" };

/** Matches a state by name, short code, city or its own script. Returns the city when that is what matched. */
function find(query: string): { id: string; city?: string }[] {
  const q = plain(query);
  if (!q) return SORTED.map(id => ({ id }));
  const hits: { id: string; city?: string; rank: number }[] = [];
  for (const id of SORTED) {
    const s = STATES[id], n = plain(s.name), city = s.cities.find(c => plain(c).startsWith(q));
    if (id === q || n.startsWith(q)) hits.push({ id, rank: id === q ? 0 : 1 });
    else if (n.split(" ").some(w => w.startsWith(q)) || plain(s.hi).startsWith(q)) hits.push({ id, rank: 2 });
    else if (city) hits.push({ id, city, rank: 3 });
    else if (plain(SHORT[id] ?? "").split(" ").some(w => w.startsWith(q))) hits.push({ id, rank: 3 });
  }
  return hits.sort((a, b) => a.rank - b.rank);
}

export default function StatePicker({ id, value, onChange, onPoint, placeholder }: { id: string; value: string; onChange: (v: string) => void; onPoint?: (v: string) => void; placeholder: string }) {
  const { me, world } = useGame();
  const [open, setOpen] = useState(false), [text, setText] = useState<string | null>(null), [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null), list = useRef<HTMLUListElement>(null);
  const found = useMemo(() => find(text ?? ""), [text]);
  function show() { if (open) return; setOpen(true); setText(null); setAt(Math.max(0, SORTED.indexOf(value))); }
  function hide() { setOpen(false); setText(null); }
  function choose(v: string) { onChange(v); hide(); }
  useEffect(() => { if (open) list.current?.querySelector('[data-on="true"]')?.scrollIntoView({ block: "nearest" }); }, [open, at, found]);

  // Tells the map which name is highlighted, once the player starts moving through the list.
  const [moved, setMoved] = useState(false), pointed = open && moved ? found[at]?.id ?? "" : "";
  useEffect(() => { if (!open) setMoved(false); }, [open]);
  useEffect(() => { onPoint?.(pointed); }, [pointed]); // eslint-disable-line react-hooks/exhaustive-deps

  function keys(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); if (!open) return show(); setMoved(true);
      if (found.length) setAt((at + (e.key === "ArrowDown" ? 1 : -1) + found.length) % found.length);
    } else if (e.key === "Enter" && open) { e.preventDefault(); if (found[at]) choose(found[at].id); }
    else if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); hide(); }
  }
  return <div className={`picker ${open ? "open" : ""}`}>
    <input id={id} ref={input} type="text" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && found[at] ? `${id}-${found[at].id}` : undefined}
      autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={open && value ? STATES[value].name : placeholder} value={open ? text ?? "" : value ? STATES[value].name : ""}
      onFocus={show} onClick={show} onBlur={hide} onKeyDown={keys} onChange={e => { setOpen(true); setText(e.target.value); setAt(0); setMoved(!!e.target.value.trim()); }} />
    <svg className="arrow" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>
    {open && <div className="drop" onMouseDown={e => e.preventDefault()}>
      <ul id={`${id}-list`} ref={list} role="listbox" aria-label="Rajya">
        {found.map((f, i) => <li key={f.id} id={`${id}-${f.id}`} role="option" aria-selected={f.id === value} data-on={i === at} onMouseMove={() => { if (at !== i) setAt(i); if (!moved) setMoved(true); }} onClick={() => choose(f.id)}>
          <i style={{ background: me?.stamps[f.id] ? "var(--stamp)" : mood(f.id, world)[1] }} /><span>{STATES[f.id].name}</span><small className={f.city ? "city" : ""}>{f.city ?? STATES[f.id].hi}</small></li>)}
      </ul>
      {!found.length && <p role="status">“{text}” naam ka koi rajya nahi mila. Sheher ka naam bhi likh sakte ho.</p>}
    </div>}
  </div>;
}
