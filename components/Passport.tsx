"use client";
import { IDS, STATES } from "@/lib/data";
import type { Me } from "@/lib/types";
import { useGame } from "./bits";

function Seal({ id, gold, at }: { id: string; gold: boolean; at: string }) {
  const n = id === "dn" ? "DNH & DD" : STATES[id].name.replace(" & Nicobar", ""), a = id.charCodeAt(0), b = id.charCodeAt(1), box = b % 3 === 0;
  const date = new Date(at).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }).replaceAll("/", ".");
  return <svg viewBox="0 0 124 124" className={gold ? "gold" : ""} style={{ "--r": `${(a * 7 + b * 3) % 24 - 12}deg` } as React.CSSProperties} role="img" aria-label={`${STATES[id].name} stamp, ${date}`}>
    <g fill="none" stroke="currentColor">{box ? <><rect x="6" y="24" width="112" height="76" rx="5" strokeWidth="4" /><rect x="11" y="29" width="102" height="66" rx="2" strokeWidth="1.3" /></> : <><circle cx="62" cy="62" r="57" strokeWidth="4" /><circle cx="62" cy="62" r="51" strokeWidth="1.3" /></>}</g>
    <g fill="currentColor" textAnchor="middle"><text x="62" y="48" fontSize="13" fontFamily="Baloo 2" fontWeight="700">{gold ? "Golden" : "Pravesh"}</text><text x="62" y="70" fontSize="17" fontFamily="Rozha One" {...(n.length > 10 ? { textLength: 96, lengthAdjust: "spacingAndGlyphs" as const } : {})}>{n}</text><text x="62" y="87" fontSize="12" fontFamily="Baloo 2" fontWeight="600">{date}</text></g></svg>;
}
function titles(me: Me, denied: number): [string, string][] {
  const n = Object.keys(me.stamps).length, { yes_given: y, no_given: x } = me.player, j = y + x, o: [string, string][] = [];
  if (n >= IDS.length) o.push(["Bharat Bhraman Complete", "Saare 36 stamps"]);
  if (n >= 10) o.push(["Rishta Material", "10 states ne pasand kiya"]); else if (n) o.push(["Naya Musafir", "Pehla stamp lag gaya"]);
  if (denied >= 10) o.push(["Most Rejected Indian", `${denied} deportations`]); else if (denied >= 3) o.push(["Border ka Regular", `${denied} deportations`]);
  if (Object.values(me.stamps).some(s => s.gold)) o.push(["Dushman ka Dost", "3 deport ke baad approval"]);
  if (j >= 10) o.push(x / j >= .65 ? ["Sarkari Babu", `${Math.round(x / j * 100)}% files reject ki`] : y / j >= .65 ? ["Mehmaan Nawaaz", `${Math.round(y / j * 100)}% files approve ki`] : ["Taraazu", "Na zyada sakht, na zyada naram"]);
  return o;
}
const RESULT = { pending: "chal rahi hai", approved: "andar", deported: "deport", removed: "hata di gayi" };

export default function Passport() {
  const { me, go } = useGame(), denied = me ? Object.values(me.lost).reduce((a, b) => a + b, 0) : 0;
  const stats: [string | number, string][] = [[`${Object.keys(me?.stamps ?? {}).length}/${IDS.length}`, "stamps"], [denied, "deportations"], [me ? me.player.yes_given + me.player.no_given : 0, "files judge ki"], [me?.player.tokens ?? 3, "token"]];
  const t = me ? titles(me, denied) : [];
  return <><div className="bookhead"><h1>Tumhara passport</h1><div className="stats">{stats.map(([v, l]) => <div key={l}><b>{v}</b>{l}</div>)}</div></div>
    {t.length > 0 && <div className="titles">{t.map(([a, b]) => <span key={a}>{a}<small>{b}</small></span>)}</div>}
    <div className="pages">{IDS.map(i => { const s = me?.stamps[i], f = me?.files.find(x => x.state === i), l = me?.lost[i]; const inner = s ? <Seal id={i} {...s} /> : <><span>{STATES[i].name}</span>{l ? <em>{l} baar deport</em> : null}</>;
      return f ? <button key={i} className="cell" onClick={() => go(`#file-${f.id}`)}>{inner}</button> : <div key={i} className="cell">{inner}</div>; })}</div>
    {!!me?.files.length && <section className="mine"><h2>Tumhari files</h2><ul className="news">{me.files.map(f => <li key={f.id}><button className="link" onClick={() => go(`#file-${f.id}`)}>{STATES[f.state].name}</button> {RESULT[f.status]}, {f.yes}-{f.no}<br /><span className="hand">{f.body}</span></li>)}</ul></section>}
    <p className="small">Yeh passport isi browser mein hai. Browser ka data mitaya toh passport bhi chala jaayega.</p></>;
}
