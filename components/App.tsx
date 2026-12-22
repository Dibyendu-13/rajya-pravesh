"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, hasSession } from "@/lib/client";
import { IDS, isState } from "@/lib/data";
import type { Me, World } from "@/lib/types";
import { Dialog, Game, type Ctx } from "./bits";
import Duty from "./Duty";
import FileView from "./FileView";
import MapView from "./MapView";
import Passport from "./Passport";
import StatePicker from "./StatePicker";
import { Ticker, WireProvider } from "./Wire";

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };

export default function App() {
  const [hash, setHash] = useState(""), [me, setMe] = useState<Me | null>(null), [world, setWorld] = useState<World | null>(null);
  const [spice, setSpice] = useState(false), [sound, setSound] = useState(true), [msg, setMsg] = useState(""), [asking, setAsking] = useState<{ then?: () => void } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toast = useCallback((m: string) => { setMsg(m); clearTimeout(timer.current); timer.current = setTimeout(() => setMsg(""), 3500); }, []);
  const refresh = useCallback(async () => { try { if (await hasSession()) setMe(await api<Me>("me")); } catch {} }, []);
  const go = useCallback((h: string) => { location.hash = h; scrollTo(0, 0); }, []);
  const askHome = useCallback((then?: () => void) => setAsking({ then }), []);

  useEffect(() => {
    const on = () => setHash(location.hash); on(); addEventListener("hashchange", on);
    setSpice(get("rp-spice") === "1"); setSound(get("rp-sound") !== "0"); refresh();
    return () => removeEventListener("hashchange", on);
  }, [refresh]);
  useEffect(() => {
    const load = async () => { if (document.hidden) return; try { const r = await fetch("/api/world"); if (r.ok) setWorld(await r.json()); } catch {} };
    load(); const t = setInterval(load, 10_000); return () => clearInterval(t);
  }, []);
  // Notice finished files while the player is on another screen.
  const waiting = me?.files.some(f => f.status === "pending");
  useEffect(() => { if (!waiting) return; const t = setInterval(() => { if (!document.hidden) refresh(); }, 30_000); return () => clearInterval(t); }, [waiting, refresh]);
  const seen = useRef<Record<number, string>>({});
  useEffect(() => { for (const f of me?.files ?? []) { if (seen.current[f.id] === "pending" && f.status !== "pending" && location.hash !== `#file-${f.id}`) toast("Ek file ka faisla aa gaya. Passport mein dekho."); seen.current[f.id] = f.status; } }, [me, toast]);

  const ctx = useMemo<Ctx>(() => ({ me, world, spice, sound, refresh, toast, go, askHome }), [me, world, spice, sound, refresh, toast, go, askHome]);
  const file = /^#file-(\d+)$/.exec(hash)?.[1], state = /^#state-([a-z]{2})$/.exec(hash)?.[1], view = file ? "file" : hash === "#duty" ? "duty" : hash === "#passport" ? "passport" : "map";
  const Tab = ({ to, name, children }: { to: string; name: string; children: React.ReactNode }) => <button aria-current={view === name ? "page" : undefined} onClick={() => go(to)}>{children}</button>;
  return <Game.Provider value={ctx}><WireProvider world={world}>
    <header className="board">
      <button className="name" onClick={() => go("#")} aria-label="Rajya Pravesh, map pe jao"><span lang="hi">राज्य प्रवेश</span><b>Rajya Pravesh</b></button>
      <nav aria-label="Main">{Tab({ to: "#", name: "map", children: "Map" })}{Tab({ to: "#duty", name: "duty", children: "Faisla karo" })}{Tab({ to: "#passport", name: "passport", children: <>Passport {Object.keys(me?.stamps ?? {}).length}/{IDS.length}</> })}</nav>
      <div className="prefs">
        <button aria-pressed={spice} onClick={() => { put("rp-spice", spice ? "0" : "1"); setSpice(!spice); toast(spice ? "Medium: thoda masala, kam aansu." : "Extra teekha: sawaal ab tez honge."); }}>{spice ? "🌶️🌶️ Extra teekha" : "🌶️ Medium"}</button>
        <button aria-label="Sound" aria-pressed={sound} onClick={() => { put("rp-sound", sound ? "0" : "1"); setSound(!sound); }}>{sound ? "🔊 On" : "🔇 Off"}</button>
      </div>
    </header>
    <Ticker />
    <main>{view === "duty" ? <Duty /> : view === "passport" ? <Passport /> : file ? <FileView key={file} id={+file} /> : <MapView key={state} start={isState(state) ? state : ""} />}</main>
    <footer>Yeh ek game hai, asli permit office nahi. Der hone par bot judges files poori karte hain, aur unke vote hamesha bot likh ke dikhte hain.</footer>
    {asking && <HomeDialog current={me?.player.home_state ?? ""} close={() => setAsking(null)} saved={async () => { await refresh(); setAsking(null); asking.then?.(); }} />}
    <div id="toast" role="status">{msg}</div>
  </WireProvider></Game.Provider>;
}

function HomeDialog({ current, close, saved }: { current: string; close: () => void; saved: () => Promise<void> }) {
  const [v, setV] = useState(current), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  return <Dialog onClose={close}><form onSubmit={async e => { e.preventDefault(); setBusy(true); try { await api("profile", { home: v }); await saved(); } catch (x) { setErr((x as Error).message); setBusy(false); } }}>
    <h2>Tumhara apna rajya kaunsa hai?</h2><p>Tumhe pehle isi rajya ki files milengi, kyunki yahan ka faisla local log karte hain.</p><label className="small" htmlFor="hs">Apna rajya</label>
    <StatePicker id="hs" value={v} onChange={setV} placeholder="Apna rajya chuno" />{err && <p className="err" role="alert">{err}</p>}
    <div className="acts" style={{ marginTop: 16 }}><button className="btn" disabled={busy || !v}>Pakka karo</button><button type="button" className="btn alt" onClick={close}>Abhi nahi</button></div></form></Dialog>;
}
