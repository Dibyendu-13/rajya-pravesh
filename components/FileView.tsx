"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, sfx } from "@/lib/client";
import { STAMPS, STATES } from "@/lib/data";
import { stateArt } from "@/lib/stateArt";
import { drawCard } from "@/lib/shareCard";
import type { Card, PleaFile, Vote } from "@/lib/types";
import { Stamp, Tally, useGame } from "./bits";
import StateArt from "./StateArt";

/** Always in reach at the top, while waiting and after the verdict. */
function Back({ note }: { note?: string }) {
  const { go } = useGame();
  return <div className="backbar"><button onClick={() => go("#")}><svg viewBox="0 0 20 16" aria-hidden="true"><path d="M8 1L1.5 8 8 15M2 8h17" /></svg>Map pe wapas</button>{note && <span>{note}</span>}</div>;
}
const label = (v: Vote) => v.kind === "card" ? "Upar se order hai" : STAMPS[v.yes ? "yes" : "no"][v.stamp];
const who = (v: Vote) => v.kind === "card" ? "Sifarish card" : v.kind === "bot" ? "Bot judge" : v.from ? `${STATES[v.from].name} ka judge` : "Ek judge";

export default function FileView({ id }: { id: number }) {
  const { me, refresh, toast, go, sound } = useGame();
  const [file, setFile] = useState<PleaFile | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const last = useRef<PleaFile | null>(null);
  const load = useCallback(async () => {
    try {
      const f = await api<PleaFile>(`plea?id=${id}`), old = last.current;
      if (old && f.status !== old.status && f.status !== "pending") { sfx(f.status === "approved" ? "win" : "lose", sound); refresh(); }
      else if (old && f.votes.length > old.votes.length) sfx(f.votes.at(-1)!.yes ? "yes" : "no", sound);
      last.current = f; setFile(f); setErr("");
    } catch (x) { if (!last.current) setErr((x as Error).message); }
  }, [id, refresh, sound]);
  const pending = !file || file.status === "pending";
  useEffect(() => { load(); if (!pending) return; const t = setInterval(() => { if (!document.hidden) load(); }, 8000); return () => clearInterval(t); }, [load, pending]);

  async function card(c: Card) { setBusy(true); try { await api("card", { id, card: c }); await Promise.all([load(), refresh()]); } catch (x) { toast((x as Error).message); } setBusy(false); }
  if (err) return <div className="duty"><Back /><h1>{err}</h1></div>;
  if (!file) return <p>File dhoondh rahe hain…</p>;
  if (file.status === "removed") return <div className="duty"><Back /><h1>Yeh file hata di gayi</h1><p>Teen players ne ise report kiya tha. Khaana, traffic, mausam ya cricket pe likho.</p></div>;
  if (file.status !== "pending") return <><Back /><Result file={file} busy={busy} mummy={() => card("mummy")} /></>;

  const votes = file.votes.filter(v => !v.voided), top = votes.at(-1), p = me?.player;
  return <div className="duty"><Back note="File chalti rahegi. Faisla aate hi bata denge." />
    <div className="file"><div className="sheet"><StateArt id={file.state} variant="file" /><h2>{STATES[file.state].name} mein sunwai</h2><p className="small">{file.question}</p><p className="plea">{file.body}</p>
      <Tally yes={file.yes} no={file.no} need={file.need} />
      <div className="pad" aria-live="polite">{top ? <><Stamp key={top.id} yes={top.yes} seed={top.id}>{label(top)}</Stamp><p className="said"><b>{who(top)}</b></p></> : <p className="said">File counter pe pahunch gayi. Judges aate hi stamp yahan dikhega, page band karke baad mein bhi aa sakte ho.</p>}</div>
      <div className="cards">
        <button className="btn alt" disabled={busy || !p?.sifarish} onClick={() => card("sifarish")}>Sifarish<small>{p?.sifarish ? "Ek approval free" : "Aaj use ho gayi"}</small></button>
        <button className="btn alt" disabled={busy || !p?.chai || !file.no} onClick={() => card("chai")}>Chai-paani<small>{p?.chai ? "Ek rejection hatao" : "Aaj use ho gayi"}</small></button></div>
      <div className="row"><button className="btn" onClick={() => go("#duty")}>Tab tak doosron ka faisla karo</button><span className="small">1 ghante mein faisla na ho toh bot judges poora karenge.</span></div></div>
      {votes.length > 0 && <Log votes={votes} />}
    </div></div>;
}
const Log = ({ votes }: { votes: Vote[] }) => <div className="sheet"><h3>Kisne kya stamp lagaya</h3><ul className="log">{[...votes].reverse().map(v => <li key={v.id}><span className={v.yes ? "y" : "n"}>{v.yes ? "✓" : "✗"}</span><span><b>{who(v)}:</b> {label(v)}</span></li>)}</ul></div>;

function Result({ file, busy, mummy }: { file: PleaFile; busy: boolean; mummy: () => void }) {
  const { me, go, toast } = useGame(), cv = useRef<HTMLCanvasElement>(null), ready = useRef<Promise<void>>(undefined);
  const st = STATES[file.state], won = file.status === "approved", name = `rajya-pravesh-${file.state}.png`;
  useEffect(() => { ready.current = drawCard(cv.current!, file); }, [file]);
  const blob = async () => { await ready.current; return new Promise<Blob>((ok, no) => cv.current!.toBlob(b => b ? ok(b) : no(new Error("Card nahi bana.")), "image/png")); };
  const save = (b: Blob) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  async function share() {
    const b = await blob(), f = new File([b], name, { type: "image/png" });
    const text = `${won ? `${st.name} ne mujhe andar bula liya! Tum kaunse rajya mein jaaoge?` : `${st.name} ne mujhe deport kar diya 😭 Tum try karo.`} ${location.origin}`;
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], text }); } catch (e) { if ((e as Error).name !== "AbortError") save(b); } }
    else { save(b); toast("Is browser mein direct share nahi hota, isliye card download kar diya."); }
  }
  const retry = !won && !file.retried && me?.player.mummy && Date.now() - Date.parse(file.decided_at!) < 864e5;
  return <div className="result"><canvas ref={cv} width={1080} height={1350} role="img" aria-label={`${won ? "Approved" : "Deported"} card: ${st.name}. ${stateArt(file.state).alt}`} /><div className="txt">
    <h1>{won ? file.gold ? `Dushmani khatam. ${st.name} ne golden stamp diya` : `${st.name} ne andar bula liya` : `${st.name} se deport`}</h1>
    <p>{file.yes} haan, {file.no} naa.{file.bots > 0 && ` Inmein se ${file.bots} vote bot judges ke hain.`} {won && me && `Passport mein ${Object.keys(me.stamps).length} of 36 stamps.`}</p>
    {!won && <p>Agli baar kisi local cheez ka naam lo, jaise “{st.likes[((me?.lost[file.state] || 1) - 1) % st.likes.length]}”.</p>}
    {retry && <div className="acts"><button className="btn" disabled={busy} onClick={mummy}>Mummy ko bulao</button><p className="small">{Math.ceil(file.need / 2)} rejections cancel, sunwai phir se. Din mein ek baar.</p></div>}
    <div className="acts"><button className={retry ? "btn alt" : "btn"} onClick={share}>Card share karo</button><button className="btn alt" onClick={async () => save(await blob())}>Card download karo</button></div>
    <button className="link" onClick={() => go(won ? "#" : `#state-${file.state}`)}>{won ? "Doosra rajya chuno" : "Phir se try karo"}</button></div></div>;
}
