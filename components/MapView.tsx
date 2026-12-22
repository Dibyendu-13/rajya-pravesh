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
  const { me, world } = useGame(), need = world?.need ?? 5;
  const [sel, setSel] = useState(start), [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const desk = useRef<HTMLElement>(null), box = useRef<HTMLDivElement>(null), war = rivalry();
  const [pointed, setPointed] = useState("");
  const [centers, setCenters] = useState<Record<string, [number, number]>>({});
  useEffect(() => { setCenters(Object.fromEntries([...box.current!.querySelectorAll<SVGPathElement>("path[data-s]")].map(p => { const b = p.getBBox(); return [p.dataset.s!, PINS[p.dataset.s!] ?? NUDGE[p.dataset.s!] ?? [b.x + b.width / 2, b.y + b.height / 2]]; }))); }, []);
  // The raised tiles: the chosen state, and the one under the pointer on top.
  const raised = [...new Set([sel, pointed, tip?.id ?? ""])].filter(Boolean);
  // The preview waits a moment, so sweeping across the map doesn't flicker through every state.
  const [seen, setSeen] = useState("");
  const look = tip?.id || pointed;
  useEffect(() => { if (!look) return; const t = setTimeout(() => setSeen(look), 90); return () => clearTimeout(t); }, [look]); // eslint-disable-line react-hooks/exhaustive-deps
  const cls = (i: string) => `st ${me?.stamps[i] ? "got" : ""} ${i === war.a || i === war.b ? "war" : ""}`;
  useEffect(() => { if (start && innerWidth <= 900) desk.current?.scrollIntoView(); }, [start]);
  function choose(i: string, jump: boolean) {
    setSel(i);
    if (jump && innerWidth <= 900) desk.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  return <div className="home">
    <section className="headside">
      <div className="lead"><h1>Kaunse rajya mein jaaoge?</h1><p>Rajya chuno, wajah likho. {need} log haan bolein toh stamp, {need} naa bolein toh deport.</p></div>
    </section>
    <div className="pick"><label htmlFor="stSel" className="sr-only">Rajya chuno</label><StatePicker id="stSel" value={sel} onChange={v => choose(v, true)} onPoint={setPointed} placeholder="Apna rajya chuno" /></div>
    <section className="mapside">
      <div className="mapbox" ref={box}>
        <svg viewBox={INDIA_MAP.viewBox} role="img" aria-label="India ka map. Keyboard se rajya chunne ke liye upar wali list use karo."
          onClick={e => { const i = (e.target as SVGElement).dataset.s; if (i) choose(i, true); }}
          onMouseMove={e => { const i = (e.target as SVGElement).dataset.s; if (i === tip?.id) return; if (!i) return setTip(null);
            // The label sits above the state, clear of the raised tile.
            const r = box.current!.getBoundingClientRect(), t = (PINS[i] ? e.currentTarget.querySelector(`circle[data-s="${i}"]`)! : e.currentTarget.querySelector(`path[data-s="${i}"]`)!).getBoundingClientRect();
            setTip({ id: i, x: Math.min(r.width - 100, Math.max(100, t.left + t.width / 2 - r.left)), y: t.top - r.top - 14 * r.width / 780 }); }}
          onMouseLeave={() => setTip(null)}>
          {IDS.map(i => <path key={i} className={cls(i)} data-s={i} d={INDIA_MAP.paths[i]} style={{ fill: mood(i, world)[1] }} />)}
          {Object.entries(PINS).map(([i, [x, y]]) => <circle key={i} className={cls(i)} data-s={i} cx={x} cy={y} r="9" style={{ fill: mood(i, world)[1] }} />)}
          {raised.map(i => <g key={i} className={`tile ${i === sel ? "chosen" : ""}`}>
            <path className="base" data-s={i} d={INDIA_MAP.paths[i]} />
            <g className="top"><path className={cls(i)} data-s={i} d={INDIA_MAP.paths[i]} style={{ fill: mood(i, world)[1] }} />{PINS[i] && <circle className={cls(i)} data-s={i} cx={PINS[i][0]} cy={PINS[i][1]} r="11" style={{ fill: mood(i, world)[1] }} />}</g>
          </g>)}
          <MapLive centers={centers} />
        </svg>
        {tip && <div className="tip" style={{ left: tip.x, top: tip.y }}><StateArt id={tip.id} variant="thumb" /><span><b>{STATES[tip.id].name}</b><br />{me?.stamps[tip.id] ? "stamp mil gaya" : mood(tip.id, world)[0]}</span></div>}
      </div>
      <div className="key">{Object.values(MOODS).map(([t, c]) => <span key={t} style={{ "--c": c } as React.CSSProperties}>{t}</span>)}<span style={{ "--c": "var(--stamp)" } as React.CSSProperties}>Tumhara stamp lag gaya</span></div>
    </section>
    <section ref={desk} className="desk">{sel ? <PleaForm key={sel} id={sel} /> : <Notice seen={seen} choose={i => choose(i, true)} />}</section>
    <Rivalry />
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
    try { const { id: made } = await api<{ id: number }>("plea", { state: id, body: text, hot: spice }); drafts[id] = ""; await refresh(); if (location.hash) location.replace("#"); /* so the browser's Back goes to the map, not this form */ go(`#file-${made}`); }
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
      {!tokens && <><p className="small">Token khatam. 5 logon ka faisla karo, ek token milega.</p><button type="button" className="link" onClick={() => go("#duty")}>Faisla karne jao</button></>}
    </>}
  </div></form>;
}

/** Card for the state under the pointer. Before any hover, it suggests one state a day. */
function Preview({ seen, choose }: { seen: string; choose: (i: string) => void }) {
  const { me, world, spice } = useGame(), left = IDS.filter(i => !me?.stamps[i]), pool = left.length ? left : IDS;
  const id = seen || pool[Math.floor((Date.now() + 19_800_000) / 864e5) * 7 % pool.length], st = STATES[id], s = world?.states[id], [label, colour] = mood(id, world);
  return <div className="sheet preview"><div className="scene-in" key={id}>
    <StateArt id={id} variant="plea" />
    <div><p className="small">{seen ? st.hi : "Aaj yahan try karo"}</p><h3>{st.name}</h3>
      <p className="mood" style={{ "--c": colour } as React.CSSProperties}>{me?.stamps[id] ? "Tumhara stamp lag gaya" : label}{s && s.yes + s.no > 0 && `. Is hafte ${s.yes} haan, ${s.no} naa`}</p>
      <p className="ask">{spice ? st.hot : st.q}</p><button className="btn" onClick={() => choose(id)}>Yahan try karo</button></div></div></div>;
}

function Notice({ seen, choose }: { seen: string; choose: (i: string) => void }) {
  const { me, go } = useGame(), live = me?.files.filter(f => f.status === "pending") || [];
  return <div className="file">
    {live.length > 0 && <div className="sheet mini"><h3>Tumhari files</h3><ul className="running">{live.map(f => <li key={f.id}><button onClick={() => go(`#file-${f.id}`)}><b>{STATES[f.state].name}</b><span className="y">{f.yes} haan</span><span className="n">{f.no} naa</span></button></li>)}</ul></div>}
    <Preview seen={seen} choose={choose} />
    <div className="sheet"><h3 className="live">Taaza khabar <small>live</small></h3><Feed />
    </div></div>;
}

/** The daily question, beside the map. */
function Rivalry() {
  const { me, world, refresh, toast, sound } = useGame(), w = rivalry();
  const [busy, setBusy] = useState(false), [mine, setMine] = useState<{ side: string; count: number } | null>(null);
  const votes = (i: string) => Math.max(world?.rivalry[i] || 0, mine?.side === i ? mine.count : 0, me?.side === i ? 1 : 0), all = votes(w.a) + votes(w.b), pct = all ? Math.round(votes(w.a) / all * 100) : 50;
  async function vote(s: string) { setBusy(true); try { await api("side", { side: s }); setMine({ side: s, count: votes(s) + 1 }); sfx("yes", sound); await refresh(); } catch (x) { toast((x as Error).message); } setBusy(false); }
  const side = me?.side || mine?.side;
  return <section className="rivalry"><div><h2>Aaj ki takraar</h2><p>{w.t}</p></div>
    <div>{side ? <><div className="bar" role="img" aria-label={`${STATES[w.a].name} ${votes(w.a)} vote, ${STATES[w.b].name} ${votes(w.b)} vote`}>
          {/* Real proportions. Percentages only once there are enough votes to mean something. */}
          {pct > 0 && <i style={{ width: `${pct}%` }}>{all >= 10 && pct >= 12 && `${pct}%`}</i>}{pct < 100 && <i className="b">{all >= 10 && pct <= 88 && `${100 - pct}%`}</i>}</div>
        <div className="row small sides"><span><b>{STATES[w.a].name}</b> {votes(w.a)} vote</span><span><b>{STATES[w.b].name}</b> {votes(w.b)} vote</span></div>
        <p className="small">{all < 2 ? `Pehla vote tumhara, ${STATES[side].name} aage. Doston ko bulao, takraar badhao.` : `Tum ${STATES[side].name} ke saath ho.`} Kal nayi takraar.</p></>
        : <div className="vs">{[w.a, w.b].map(s => <button key={s} className="btn alt" disabled={busy} onClick={() => vote(s)}>{STATES[s].name}</button>)}</div>}</div></section>;
}
