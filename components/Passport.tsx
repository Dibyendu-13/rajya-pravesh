"use client";
import { IDS, STATES } from "@/lib/data";
import type { Me } from "@/lib/types";
import { MOODS, mood, useGame } from "./bits";
import StateArt from "./StateArt";

function Seal({ id, gold, at }: { id: string; gold: boolean; at: string }) {
  const name = id === "dn" ? "DNH, Daman & Diu" : STATES[id].name;
  const date = new Date(at).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }).replaceAll("/", ".");
  return <span className={gold ? "ring earned gold" : "ring earned"}>
    <StateArt id={id} variant="stamp" />
    <span className="stamp-caption"><b>{name}</b><small>{date}</small>{gold && <span className="sr-only">Golden stamp</span>}</span>
  </span>;
}
function titles(me: Me, denied: number): [string, string][] {
  const n = Object.keys(me.stamps).length, { yes_given: y, no_given: x } = me.player, j = y + x, o: [string, string][] = [];
  if (n >= IDS.length) o.push(["Bharat Bhraman Complete", "Saare 36 stamps"]);
  if (n >= 10) o.push(["Rishta Material", "10 rajyon ne pasand kiya"]); else if (n) o.push(["Naya Musafir", "Pehla stamp lag gaya"]);
  if (denied >= 10) o.push(["Most Rejected Indian", `${denied} deportations`]); else if (denied >= 3) o.push(["Border ka Regular", `${denied} deportations`]);
  if (Object.values(me.stamps).some(s => s.gold)) o.push(["Dushman ka Dost", "3 deport ke baad approval"]);
  if (j >= 10) o.push(x / j >= .65 ? ["Sarkari Babu", `${Math.round(x / j * 100)}% files reject ki`] : y / j >= .65 ? ["Mehmaan Nawaaz", `${Math.round(y / j * 100)}% files approve ki`] : ["Taraazu", "Na zyada sakht, na zyada naram"]);
  return o;
}
const RESULT = { pending: "chal rahi hai", approved: "andar", deported: "deport", removed: "hata di gayi" };
// Six pages of six, so every page is full. "Regions" here are passport pages, not official zones.
const PAGES: [string, string[]][] = [
  ["Pahaad", ["jk", "la", "hp", "uk", "sk", "ar"]], ["Maidaan", ["pb", "ch", "hr", "dl", "up", "br"]], ["Purvottar", ["as", "ml", "nl", "mn", "mz", "tr"]],
  ["Purab aur Deccan", ["wb", "jh", "od", "cg", "tg", "ap"]], ["Pashchim aur Madhya", ["rj", "mp", "gj", "dn", "mh", "ga"]], ["Dakshin aur dweep", ["ka", "kl", "tn", "py", "ld", "an"]]
];

export default function Passport() {
  const { me, world, go } = useGame(), denied = me ? Object.values(me.lost).reduce((a, b) => a + b, 0) : 0;
  const n = Object.keys(me?.stamps ?? {}).length, home = me?.player.home_state, t = me ? titles(me, denied) : [];
  const easy = IDS.filter(i => !me?.stamps[i] && mood(i, world) === MOODS.open).sort((a, b) => STATES[b].open - STATES[a].open).slice(0, 3);
  const stats: [string | number, string][] = [[denied, "deportations"], [me ? me.player.yes_given + me.player.no_given : 0, "files judge ki"], [me?.player.tokens ?? 3, "token bache"]];
  const code = `RAJYA<PRAVESH<<MUSAFIR<<${home ? STATES[home].name.toUpperCase().replace(/[^A-Z]+/g, "<") : "GHAR<PATA<NAHI"}<<${String(n).padStart(2, "0")}<OF<36`.padEnd(60, "<");
  return <div className="book">
    <section className="cover" aria-label="Passport details">
      <div className="front" aria-hidden="true"><span>पासपोर्ट</span><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" /><circle cx="32" cy="32" r="24" /><path d="M20 33l8 8 17-19" /></svg><b>Rajya Pravesh</b></div>
      <div className="details"><h1>Tumhara passport</h1>
        <p>{home ? `${STATES[home].name} ka musafir` : "Musafir"}{t[0] && `, ${t[0][0]}`}</p>
        <div className="progress"><div role="progressbar" aria-label="Stamps" aria-valuemin={0} aria-valuemax={36} aria-valuenow={n}><i style={{ width: `${n / 36 * 100}%` }} /></div><b>{n} of 36 stamps</b></div>
        <div className="stats">{stats.map(([v, l]) => <div key={l}><b>{v}</b>{l}</div>)}</div>
        <p className="code" aria-hidden="true">{code}</p></div>
    </section>
    {easy.length > 0 && <p className="tryit">{n ? "Agla stamp yahan aasaan hai:" : "Pehla stamp yahan aasaan hai:"} {easy.map(i => <button key={i} className="link" onClick={() => go(`#state-${i}`)}>{STATES[i].name}</button>)}</p>}
    {t.length > 0 && <div className="titles">{t.map(([a, b]) => <span key={a}>{a}<small>{b}</small></span>)}</div>}
    <div className="leaves">{PAGES.map(([name, ids]) => <section className="leaf" key={name}><h2>{name}<small>{ids.filter(i => me?.stamps[i]).length}/6</small></h2>
      <div className="slots">{ids.map(i => {
        const s = me?.stamps[i], l = me?.lost[i], f = me?.files.find(x => x.state === i), live = f?.status === "pending", label = i === "dn" ? "DNH, Daman & Diu" : STATES[i].name;
        return <button key={i} className={s ? "slot" : "slot empty"} onClick={() => go(f && (s || live) ? `#file-${f.id}` : `#state-${i}`)}>
          {s ? <Seal id={i} {...s} /> : <span className="ring"><StateArt id={i} variant="stamp" /><span className="stamp-caption"><b>{label}</b><small>{live ? `${f.yes} haan, ${f.no} naa` : l ? `${l} baar deport` : "Try karo"}</small></span></span>}</button>; })}</div></section>)}</div>
    {!!me?.files.length && <section className="mine"><h2>Tumhari files</h2><ul className="news">{me.files.map(f => <li key={f.id}><button className="link" onClick={() => go(`#file-${f.id}`)}>{STATES[f.state].name}</button> {RESULT[f.status]}, {f.yes}-{f.no}<br /><span className="hand">{f.body}</span></li>)}</ul></section>}
    <p className="small keep">Yeh passport isi browser mein hai. Browser ka data mitaya toh passport bhi chala jaayega.</p></div>;
}
