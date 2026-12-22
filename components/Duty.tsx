"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, sfx } from "@/lib/client";
import { ANY_PLEAS, IDS, STAMPS, STATES } from "@/lib/data";
import type { QueueFile } from "@/lib/types";
import { Stamp, useGame } from "./bits";
import StateArt from "./StateArt";

const CHOICES = [...[0, 1, 2].map(s => ({ yes: true, s })), ...[0, 1, 2].map(s => ({ yes: false, s }))];
let nextPractice = -1;
const MAX_PRACTICE = 3; // in a row, then an honest "nobody is waiting"
function practice(home: string): QueueFile {
  const rnd = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  const own = Math.random() < .5, state = own ? home : rnd(IDS), st = STATES[state];
  return { id: nextPractice--, state, question: st.q, body: Math.random() < .5 ? rnd(st.pleas) : rnd(ANY_PLEAS).replaceAll("{S}", st.name), from_state: rnd(IDS.filter(i => i !== state)), practice: true };
}

export default function Duty() {
  const { me, askHome, toast, refresh, sound, go } = useGame(), home = me?.player.home_state;
  const [queue, setQueue] = useState<QueueFile[] | null>(null), [done, setDone] = useState<{ yes: boolean; s: number; note: string } | null>(null), [duty, setDuty] = useState<number | null>(null);
  const busy = useRef(false), next = useRef<HTMLButtonElement>(null);
  const load = useCallback(async () => { try { setQueue(await api<QueueFile[]>("files")); } catch (x) { setQueue([]); toast((x as Error).message); } }, [toast]);
  useEffect(() => { if (home) load(); }, [home, load]);
  // When the counter is empty, offer a practice file and keep looking for real ones.
  const [spare, setSpare] = useState<QueueFile | null>(null), [practised, setPractised] = useState(0);
  useEffect(() => { if (home && queue?.length === 0 && !spare && practised < MAX_PRACTICE) setSpare(practice(home)); }, [home, queue, spare, practised]);
  // Real files take over by themselves.
  const idle = !!home && queue?.length === 0 && !done;
  useEffect(() => {
    if (!idle) return;
    const t = setInterval(async () => {
      if (document.hidden || busy.current) return;
      try { const q = await api<QueueFile[]>("files"); if (q.length && !busy.current) { setQueue(q); setSpare(null); setPractised(0); toast("Asli file aa gayi!"); } } catch {}
    }, 8000);
    return () => clearInterval(t);
  }, [idle, toast]);
  const cur = queue?.[0] ?? (queue ? spare : null), filled = duty ?? me?.player.duty ?? 0;

  const judge = useCallback(async (k: number) => {
    if (!cur || done || busy.current) return;
    const { yes, s } = CHOICES[k]; busy.current = true;
    try {
      if (cur.practice) { sfx(yes ? "yes" : "no", sound); setPractised(n => n + 1); setDone({ yes, s, note: "Practice thi, isliye token mein nahi ginegi." }); }
      else {
        const r = await api<{ yes: number; no: number; duty: number; tokens: number; bonus: boolean }>("vote", { id: cur.id, yes, stamp: s });
        setPractised(0); sfx(yes ? "yes" : "no", sound); setDuty(r.bonus ? 5 : r.duty);
        const same = (yes ? r.yes : r.no) - 1;
        setDone({ yes, s, note: `Ab tak ${r.yes} haan, ${r.no} naa. ${same ? `${same} aur log tumhare saath.` : "Tum is taraf pehle ho."}` });
        if (r.bonus) toast("5 files ho gayi. Ek token mila."); refresh();
      }
    } catch (x) { toast((x as Error).message); if (!cur.practice) setQueue(q => q!.slice(1)); }
    busy.current = false;
  }, [cur, done, sound, toast, refresh]);
  function advance() {
    if (duty === 5) setDuty(0);
    setDone(null);
    if (cur?.practice) { setSpare(null); load(); } else { const rest = queue!.slice(1); setQueue(rest.length ? rest : null); if (!rest.length) load(); }
  }
  async function report() { try { await api("report", { id: cur!.id }); toast("Report ho gaya. Yeh file ab tumhe nahi dikhegi."); advance(); } catch (x) { toast((x as Error).message); } }
  useEffect(() => { if (done) next.current?.focus(); }, [done]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (/^[1-6]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey && !document.querySelector("dialog[open]")) judge(+e.key - 1); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [judge]);

  if (!home) return <div className="duty intro"><h1>Faisla karo: haan ya naa?</h1>
    <p>Doosre log kisi rajya mein andar aana chahte hain. Unki wajah padho aur decide karo.</p>
    <ol><li><b>Wajah padho</b><span>“Biryani mein aloo ke liye aa raha hoon.”</span></li><li><b>Stamp lagao</b><span>Haan bolo toh andar, naa bolo toh wapas.</span></li><li><b>Token kamao</b><span>5 faisle karo, apne liye ek aur file jama karo.</span></li></ol>
    <button className="btn" onClick={() => askHome()}>Shuru karo</button></div>;
  if (!cur && queue?.length === 0) return <div className="duty"><h1>Counter khaali hai</h1><p>Abhi kisi ki file line mein nahi hai. Yeh page khula rakho, asli file aate hi yahan dikhegi.</p>
    <div className="acts" style={{ marginTop: 16 }}><button className="btn" onClick={() => go("#")}>Apni file jama karo</button><button className="btn alt" onClick={() => setPractised(0)}>Thodi aur practice</button></div>
    <p className="small" style={{ marginTop: 18 }}>Tumhare hi internet se aayi files yahan nahi dikhti, taaki koi khud ko approve na kare.</p></div>;
  if (!cur) return <p>Files aa rahi hain…</p>;
  const st = STATES[cur.state];
  const group = (yes: boolean) => <div className={`choice ${yes ? "" : "r"}`} role="group" aria-label={yes ? "Haan" : "Naa"}><h2>{yes ? "Haan, aane do" : "Naa, wapas bhejo"}</h2>
    {CHOICES.map((c, i) => c.yes === yes && <button key={i} disabled={!!done} onClick={() => judge(i)}>{STAMPS[yes ? "yes" : "no"][c.s]}</button>)}</div>;
  return <div className="duty">
    <div className="lead"><div><h1>{st.name}: aane dein?</h1><p>{cur.practice ? "Abhi line khaali hai. Asli file aate hi yahan dikhegi, tab tak haath saaf karo." : cur.state === home ? "Tumhara rajya, tumhara faisla." : "Aaj yahan ke local ban ke socho."}</p></div>
      <div className="dots" role="img" aria-label={`Agle token ke liye ${filled} of 5 faisle`}><span>Agla token</span>{[0, 1, 2, 3, 4].map(i => <i key={i} className={i < filled ? "f" : ""} />)}</div></div>
    <div className="file"><div className="sheet"><StateArt id={cur.state} variant="file" />{cur.practice && <b className="practice">Practice</b>}
      <p className="small">{cur.from_state ? `${STATES[cur.from_state].name} se koi aaya hai.` : "Ek musafir aaya hai."} Usse poocha: {cur.question}</p><p className="plea">{cur.body}</p>
      {done && <div className="pad" aria-live="polite"><Stamp key={cur.id} yes={done.yes} seed={Math.abs(cur.id)}>{STAMPS[done.yes ? "yes" : "no"][done.s]}</Stamp><p className="said">{done.note}</p></div>}</div></div>
    {done ? <div className="row"><span /><button className="btn" ref={next} onClick={advance}>Agli file</button></div> : <div className="choices">{group(true)}{group(false)}</div>}
    <div className="row"><button className="link" onClick={() => askHome(load)}>Apna rajya badlo ({STATES[home].name})</button>{!cur.practice && !done && <button className="link" onClick={report}>Report karo</button>}</div>
  </div>;
}
