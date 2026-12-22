"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, sfx } from "@/lib/client";
import { ANY_PLEAS, IDS, STAMPS, STATES } from "@/lib/data";
import type { QueueFile } from "@/lib/types";
import { Stamp, useGame } from "./bits";
import StateArt from "./StateArt";

const CHOICES = [...[0, 1, 2].map(s => ({ yes: true, s })), ...[0, 1, 2].map(s => ({ yes: false, s }))];
let nextPractice = -1;
function practice(home: string): QueueFile {
  const rnd = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  const own = Math.random() < .5, state = own ? home : rnd(IDS), st = STATES[state];
  return { id: nextPractice--, state, question: st.q, body: Math.random() < .5 ? rnd(st.pleas) : rnd(ANY_PLEAS).replaceAll("{S}", st.name), from_state: rnd(IDS.filter(i => i !== state)), practice: true };
}

export default function Duty() {
  const { me, askHome, toast, refresh, sound } = useGame(), home = me?.player.home_state;
  const [queue, setQueue] = useState<QueueFile[] | null>(null), [done, setDone] = useState<{ yes: boolean; s: number; note: string } | null>(null), [duty, setDuty] = useState<number | null>(null);
  const busy = useRef(false), next = useRef<HTMLButtonElement>(null);
  const load = useCallback(async () => { try { setQueue(await api<QueueFile[]>("files")); } catch (x) { setQueue([]); toast((x as Error).message); } }, [toast]);
  useEffect(() => { if (home) load(); }, [home, load]);
  // When the counter is empty, offer a practice file and keep looking for real ones.
  const [spare, setSpare] = useState<QueueFile | null>(null);
  useEffect(() => { if (home && queue?.length === 0 && !spare) setSpare(practice(home)); }, [home, queue, spare]);
  const cur = queue?.[0] ?? (queue ? spare : null), filled = duty ?? me?.player.duty ?? 0;

  const judge = useCallback(async (k: number) => {
    if (!cur || done || busy.current) return;
    const { yes, s } = CHOICES[k]; busy.current = true;
    try {
      if (cur.practice) { sfx(yes ? "yes" : "no", sound); setDone({ yes, s, note: "Yeh practice file thi, token mein nahi ginegi." }); }
      else {
        const r = await api<{ yes: number; no: number; duty: number; tokens: number; bonus: boolean }>("vote", { id: cur.id, yes, stamp: s });
        sfx(yes ? "yes" : "no", sound); setDuty(r.bonus ? 5 : r.duty);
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

  if (!home) return <div className="duty"><h1>Border duty</h1><p>Doosron ki files padho aur stamp lagao. Har 5 files pe ek token milta hai.</p><div className="row"><button className="btn" onClick={() => askHome()}>Duty join karo</button></div></div>;
  if (!cur) return <p>Files aa rahi hain…</p>;
  const st = STATES[cur.state];
  return <div className="duty">
    <div className="lead"><div><h1>Border duty: {st.name}</h1><p>{cur.practice ? "Abhi koi asli file nahi hai. Tab tak practice karo." : cur.state === home ? "Tumhara rajya, tumhara faisla." : "Aaj deputation pe ho. Yahan ke local ban ke socho."}</p></div>
      <div className="dots" role="img" aria-label={`Agle token ke liye ${filled} of 5 files`}><span>Agla token</span>{[0, 1, 2, 3, 4].map(i => <i key={i} className={i < filled ? "f" : ""} />)}</div></div>
    <div className="file"><div className="sheet"><StateArt id={cur.state} variant="file" /><p className="small">{cur.practice && <b>Practice file. </b>}{cur.from_state ? `${STATES[cur.from_state].name} se aaya hai.` : "Ek musafir aaya hai."} Sawaal: {cur.question}</p><p className="plea">{cur.body}</p>
      <div className="pad" aria-live="polite">{done ? <><Stamp key={cur.id} yes={done.yes} seed={Math.abs(cur.id)}>{STAMPS[done.yes ? "yes" : "no"][done.s]}</Stamp><p className="said">{done.note}</p></> : <p className="small">Stamp uthao. Keyboard pe 1 se 6 bhi chalega.</p>}</div></div></div>
    <div className="stampset">{CHOICES.map((c, i) => <button key={i} className={c.yes ? "" : "r"} disabled={!!done} onClick={() => judge(i)}>{STAMPS[c.yes ? "yes" : "no"][c.s]}</button>)}</div>
    <div className="row"><span><button className="link" onClick={() => askHome(load)}>Apna rajya badlo ({STATES[home].name})</button>{!cur.practice && !done && <button className="link gap" onClick={report}>Report karo</button>}</span>{done && <button className="btn" ref={next} onClick={advance}>Agli file</button>}</div>
  </div>;
}
