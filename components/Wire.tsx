"use client";
// The live scene: one shared story at a time, told by the ticker, the map and the feed together.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { STATES } from "@/lib/data";
import type { WireEvent, World } from "@/lib/types";
import { Dialog } from "./bits";

const MIN_ONLINE = 5; // below this the count stays hidden, so a quiet game doesn't look empty
const key = (e: WireEvent) => `${e.kind}-${e.id}`;
type Wire = { events: WireEvent[]; now: WireEvent | null; fresh: Set<string>; online: number; ready: boolean; hold: (v: boolean) => void };
const WireCtx = createContext<Wire>(null!);
export const useWire = () => useContext(WireCtx);

function visitor() {
  try { let id = localStorage.getItem("rp-visitor"); if (!id) localStorage.setItem("rp-visitor", id = crypto.randomUUID()); return id; }
  catch { return null; }
}

export function WireProvider({ world, children }: { world: World | null; children: ReactNode }) {
  const incoming = world?.events;
  const [events, setEvents] = useState<WireEvent[]>([]), [now, setNow] = useState<WireEvent | null>(null), [fresh, setFresh] = useState<Set<string>>(new Set()), [online, setOnline] = useState(0), [held, hold] = useState(false);
  const known = useRef<Set<string> | null>(null), queue = useRef<WireEvent[]>([]), turn = useRef(0), shown = useRef<WireEvent[]>([]);
  useEffect(() => { shown.current = events; }, [events]);

  useEffect(() => {
    if (!incoming) return;
    if (!known.current) { known.current = new Set(incoming.map(key)); setEvents(incoming); setNow(incoming[0] ?? null); return; }
    const added = incoming.filter(e => !known.current!.has(key(e)));
    added.forEach(e => known.current!.add(key(e)));
    queue.current = [...queue.current, ...added.reverse()].slice(-12); // oldest first, told one by one
    const live = new Set(incoming.map(key)), waiting = new Set(queue.current.map(key));
    setEvents(incoming.filter(e => !waiting.has(key(e)) && live.has(key(e))));
  }, [incoming]);

  useEffect(() => {
    const t = setInterval(() => {
      if (document.hidden) return;
      const next = queue.current.shift();
      if (next) { setEvents(list => [next, ...list.filter(e => key(e) !== key(next))].slice(0, 24)); setFresh(new Set([key(next)])); setNow(next); turn.current = 0; }
      else if (!held && shown.current.length) { turn.current = (turn.current + 1) % Math.min(8, shown.current.length); setNow(shown.current[turn.current]); }
    }, 4500);
    return () => clearInterval(t);
  }, [held]);

  useEffect(() => {
    const id = visitor(); if (!id) return;
    const ping = async () => { if (document.hidden) return; try { const r = await fetch("/api/here", { method: "POST", body: JSON.stringify({ id }) }); if (r.ok) setOnline((await r.json()).online); } catch {} };
    ping(); const t = setInterval(ping, 30_000); document.addEventListener("visibilitychange", ping);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", ping); };
  }, []);
  const value = useMemo(() => ({ events, now, fresh, online, ready: !!incoming, hold }), [events, now, fresh, online, incoming]);
  return <WireCtx.Provider value={value}>{children}</WireCtx.Provider>;
}

const LABEL = { filed: "Nayi file", close: "Kaante ki takkar", approved: "Andar", deported: "Deport" };
function headline(e: WireEvent): string {
  const s = STATES[e.state].name, f = e.from && STATES[e.from] ? `${STATES[e.from].name} wala` : "Ek musafir", pick = (a: string[]) => a[e.id % a.length];
  if (e.kind === "filed") return pick([`${f} ${s} ke counter pe line mein lag gaya`, `${f} file leke ${s} pahunch gaya`, `${s} ke counter pe nayi file. ${f} paseena pochh raha hai`]);
  if (e.kind === "close") return `${s} counter pe bahas chhid gayi: ${e.yes} haan, ${e.no} naa`;
  if (e.kind === "approved") return pick([`${f} ${s} mein ghus gaya. Chai ka order ho chuka hai`, `${s} ne darwaza khol diya. ${f} andar`, `${f} ab ${s} ka mehmaan hai`]);
  return pick([`${f} ${s} se deport. Mummy ko phone lag raha hai`, `${s} ne bola "kal aana". ${f} wapas`, `${f} ${s} ke border se seedha ghar`]);
}
function ago(at: string) {
  const m = Math.floor((Date.now() - Date.parse(at)) / 60_000);
  return m < 1 ? "abhi abhi" : m < 60 ? `${m} min pehle` : m < 1440 ? `${Math.floor(m / 60)} ghante pehle` : `${Math.floor(m / 1440)} din pehle`;
}
const Badge = ({ kind }: { kind: WireEvent["kind"] }) => <b className={`tag ${kind}`}>{LABEL[kind]}</b>;
function Online() {
  const { online } = useWire();
  return online >= MIN_ONLINE || (process.env.NODE_ENV === "development" && online > 0) ? <span className="online">{online} online</span> : null;
}

/** News strip under the header, on every screen. */
export function Ticker() {
  const { now, ready, hold } = useWire(), [open, setOpen] = useState(false);
  return <div className="ticker" onMouseEnter={() => hold(true)} onMouseLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)}>
    <span className="flash">Taaza khabar</span>
    <button className="line" onClick={() => setOpen(true)} aria-label="Saari taaza khabar kholo">{now ? <span key={key(now)}><Badge kind={now.kind} />{headline(now)}<small>{ago(now.at)}</small></span> : <span>{ready ? "Border shaant hai. Pehli file tum jama karo." : "Border se sampark ho raha hai…"}</span>}</button>
    <Online />
    {open && <Dialog onClose={() => setOpen(false)}><div className="feedhead"><h2>Taaza khabar</h2><button className="btn alt" onClick={() => setOpen(false)}>Band karo</button></div><Feed /></Dialog>}
  </div>;
}

/** Full feed, with the plea once its verdict is out. */
export function Feed() {
  const { events, fresh, ready } = useWire(), [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 30_000); return () => clearInterval(t); }, []);
  if (!events.length) return <p>{ready ? "Border shaant hai. Pehli file tum jama karo, khabar tumhari banegi." : "Khabar aa rahi hai…"}</p>;
  return <ul className="feed" tabIndex={0} aria-label="Taaza khabar">{events.map(e => <li key={key(e)} className={fresh.has(key(e)) ? "new" : ""}>
    <div><Badge kind={e.kind} /><small>{ago(e.at)}</small></div><p>{headline(e)}.</p>
    {e.body && <p className="hand">“{e.body}”</p>}
    {(e.kind === "approved" || e.kind === "deported") && <small>{e.yes} haan, {e.no} naa{e.bots > 0 && `, inmein ${e.bots} bot`}</small>}</li>)}</ul>;
}

/** Acts out the current headline on the map. Place inside the map's svg, after the states. */
export function MapLive({ centers }: { centers: Record<string, [number, number]> }) {
  const { now } = useWire();
  if (!now || !centers[now.state]) return null;
  const to = centers[now.state], from = now.from && now.from !== now.state ? centers[now.from] : null, out = now.kind === "deported";
  const [a, b] = from ? out ? [to, from] : [from, to] : [to, to], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - Math.hypot(a[0] - b[0], a[1] - b[1]) * .28;
  const path = `M${a[0]} ${a[1]}Q${mx} ${my} ${b[0]} ${b[1]}`, colour = { filed: "var(--stamp)", close: "#b35c00", approved: "var(--yes)", deported: "var(--no)" }[now.kind];
  return <g key={key(now)} className={`scene ${from ? "" : "still"}`} style={{ color: colour }} pointerEvents="none" aria-hidden="true">
    {from && <><path className="trail under" d={path} pathLength={1} /><path className="trail" d={path} pathLength={1} />
      <g className="flyer" style={{ offsetPath: `path("${path}")` }}><rect x="-11" y="-8" width="22" height="16" rx="2" /><path d="M-6-2.5H6M-6 2.5H2" /></g></>}
    <g transform={`translate(${to[0]} ${to[1]})`}><circle className="ripple" r="15" /><g className="pop"><circle r="15" />
      <path d={now.kind === "approved" ? "M-6 0l4 5 8-10" : out ? "M-5-5L5 5M5-5L-5 5" : now.kind === "close" ? "M-3-6v12M3-6v12" : "M0-6V6M-6 0H6"} /></g></g></g>;
}
