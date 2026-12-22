"use client";
import { useEffect, useRef, useState } from "react";
import { api, sfx } from "@/lib/client";
import { IDS, STATES } from "@/lib/data";
import { INDIA_MAP } from "@/lib/map";
import { rivalry } from "@/lib/rivalry";
import { MOODS, mood, useGame } from "./bits";
import StatePicker from "./StatePicker";
import StateArt from "./StateArt";
import { Feed, MapLive } from "./Wire";

// Places too small to tap get a round pin.
const PINS: Record<string, [number, number]> = { ch: [211, 146], dl: [230, 206], ga: [148, 578], py: [312, 672], ld: [124, 704], dn: [128, 452], an: [650, 660], sk: [536, 260], tr: [618, 360] };

// Better centres for states whose shape is lopsided.
const NUDGE: Record<string, [number, number]> = { kl: [225, 700], wb: [520, 370], as: [640, 290], ap: [330, 575], mh: [205, 480], gj: [85, 375] };

export default function MapView({ start }: { start: string }) {
  const { me, world } = useGame();
  const [sel, setSel] = useState(start), [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const desk = useRef<HTMLElement>(null), box = useRef<HTMLDivElement>(null), war = rivalry();
  const [centers, setCenters] = useState<Record<string, [number, number]>>({});
  useEffect(() => { setCenters(Object.fromEntries([...box.current!.querySelectorAll<SVGPathElement>("path[data-s]")].map(p => { const b = p.getBBox(); return [p.dataset.s!, PINS[p.dataset.s!] ?? NUDGE[p.dataset.s!] ?? [b.x + b.width / 2, b.y + b.height / 2]]; }))); }, []);
  const order = sel ? [...IDS.filter(i => i !== sel), sel] : IDS;
  const cls = (i: string) => `st ${me?.stamps[i] ? "got" : ""} ${sel === i ? "on" : ""} ${i === war.a || i === war.b ? "war" : ""}`;
  useEffect(() => { if (start && innerWidth <= 900) desk.current?.scrollIntoView(); }, [start]);
  function choose(i: string, jump: boolean) {
    setSel(i);
    if (jump && innerWidth <= 900) desk.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  return <div className="home">
    <section>
      <div className="lead"><h1>Kaunsi state tumhe andar aane degi?</h1><p>State chuno, wajah likho. 10 log approve karein toh stamp, 10 reject karein toh deport.</p></div>
      <div className="pick"><label htmlFor="stSel">State chuno</label><StatePicker id="stSel" value={sel} onChange={v => choose(v, true)} placeholder="Naam ya sheher likho" /></div>
      <div className="mapbox" ref={box}>
        <svg viewBox={INDIA_MAP.viewBox} role="img" aria-label="India ka map. Keyboard se state chunne ke liye upar wali list use karo."
          onClick={e => { const i = (e.target as SVGElement).dataset.s; if (i) choose(i, true); }}
          onMouseMove={e => { const i = (e.target as SVGElement).dataset.s, r = box.current!.getBoundingClientRect(); setTip(i ? { id: i, x: Math.min(r.width - 100, Math.max(100, e.clientX - r.left)), y: e.clientY - r.top } : null); }}
          onMouseLeave={() => setTip(null)}>
          {order.map(i => <path key={i} className={cls(i)} data-s={i} d={INDIA_MAP.paths[i]} style={{ fill: mood(i, world)[1] }} />)}
          {Object.entries(PINS).map(([i, [x, y]]) => <circle key={i} className={cls(i)} data-s={i} cx={x} cy={y} r="9" style={{ fill: mood(i, world)[1] }} />)}
          <MapLive centers={centers} />
        </svg>
        {tip && <div className="tip" style={{ left: tip.x, top: tip.y }}><StateArt id={tip.id} variant="thumb" /><span><b>{STATES[tip.id].name}</b><br />{me?.stamps[tip.id] ? "stamp mil gaya" : mood(tip.id, world)[0]}</span></div>}
      </div>
      <div className="key">{Object.values(MOODS).map(([t, c]) => <span key={t} style={{ "--c": c } as React.CSSProperties}>{t}</span>)}<span style={{ "--c": "var(--stamp)" } as React.CSSProperties}>Tumhara stamp lag gaya</span></div>
    </section>
    <section ref={desk}>{sel ? <PleaForm key={sel} id={sel} /> : <Notice />}</section>
  </div>;
}

const drafts: Record<string, string> = {};
function PleaForm({ id }: { id: string }) {
  const { me, world, spice, go, refresh } = useGame(), st = STATES[id];
  const [text, setText] = useState(drafts[id] || ""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const lost = me?.lost[id] || 0, open = me?.files.find(f => f.state === id && f.status === "pending"), tokens = me ? me.player.tokens : 3;
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    if (!text.trim()) return setErr("File khaali hai. Ek wajah toh likho.");
    setBusy(true);
    try { const { id: made } = await api<{ id: number }>("plea", { state: id, body: text, hot: spice }); drafts[id] = ""; await refresh(); go(`#file-${made}`); }
    catch (x) { setErr((x as Error).message); setBusy(false); refresh(); }
  }
  return <form className="file" onSubmit={submit}><div className="sheet">
    <StateArt id={id} variant="plea" />
    <h2>{st.name}</h2><p className="hi">{st.hi}</p>
    {open ? <><p className="q">Tumhari ek file yahan pehle se chal rahi hai.</p><button type="button" className="btn" onClick={() => go(`#file-${open.id}`)}>File dekho</button></> : <>
      <p className="q"><label htmlFor="plea">{spice ? st.hot : st.q}</label></p>
      <textarea id="plea" maxLength={100} value={text} placeholder="Yahan apni wajah likho…" onChange={e => { setText(drafts[id] = e.target.value); setErr(""); }}
        onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} />
      <div className="row small"><span>{mood(id, world)[0]}{lost ? `. Yahan se ${lost} baar deport ho chuke ho` : ""}</span><span>{text.length}/100</span></div>
      {lost > 0 && <p className="small">Peon ne kaan mein bola: “{st.likes[(lost - 1) % st.likes.length]}” ka zikr kar do.</p>}
      {lost >= 3 && !me?.stamps[id] && <p className="small"><b>Dushmani chal rahi hai.</b> Ab approve hue toh golden stamp milega.</p>}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row"><button className="btn" disabled={busy || !tokens}>{busy ? "Jama ho rahi hai…" : "File jama karo"}</button><span className="small">Aaj ke token: {tokens}</span></div>
      {!tokens && <><p className="small">Token khatam. 5 files pe border duty karo, ek token milega.</p><button type="button" className="link" onClick={() => go("#duty")}>Border duty pe jao</button></>}
    </>}
  </div></form>;
}

function Notice() {
  const { me, world, go, refresh, toast, sound } = useGame(), w = rivalry();
  const [busy, setBusy] = useState(false), [mine, setMine] = useState("");
  const side = me?.side || mine, live = me?.files.filter(f => f.status === "pending") || [];
  const votes = (i: string) => (world?.rivalry[i] || 0) + (mine === i ? 1 : 0), all = votes(w.a) + votes(w.b), pct = all ? Math.round(votes(w.a) / all * 100) : 50;
  async function vote(s: string) { setBusy(true); try { await api("side", { side: s }); setMine(s); sfx("yes", sound); await refresh(); } catch (x) { toast((x as Error).message); } setBusy(false); }
  return <div className="file">
    {live.length > 0 && <div className="sheet"><h3>Tumhari files chal rahi hain</h3><ul className="news">{live.map(f => <li key={f.id}><button className="link" onClick={() => go(`#file-${f.id}`)}>{STATES[f.state].name}</button> {f.yes} haan, {f.no} naa</li>)}</ul></div>}
    <div className="sheet"><h2>Aaj ki takraar</h2><p className="q">{w.t}</p>
      {side ? <><div className="bar" role="img" aria-label={`${STATES[w.a].name} ${pct}%, ${STATES[w.b].name} ${100 - pct}%`}><i style={{ width: `${Math.min(85, Math.max(15, pct))}%` }}>{pct}%</i><i>{100 - pct}%</i></div>
        <div className="row small"><span>{STATES[w.a].name}</span><span>{STATES[w.b].name}</span></div><p className="small">Tum {STATES[side].name} ke saath ho. Kul {all} vote. Kal nayi takraar.</p></>
        : <div className="vs">{[w.a, w.b].map(s => <button key={s} className="btn alt" disabled={busy} onClick={() => vote(s)}>{STATES[s].name}</button>)}</div>}
    </div>
    <div className="sheet"><h3 className="live">Taaza khabar <small>live</small></h3><Feed />
    </div></div>;
}
