(() => {
"use strict";
const S = window.STATES, IDS = Object.keys(S), MAP = window.INDIA_MAP;
const NEED = 10, MAXLEN = 100, DAILY_TOKENS = 3, DUTY_FOR_TOKEN = 5;
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const app = $("#app"), dlg = $("#dlg");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pick = a => a[Math.floor(Math.random() * a.length)];
const tilt = () => (Math.random() * 14 - 7).toFixed(1) + "deg";
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- saved progress (this browser only) ---------- */
const KEY = "rajya-pravesh-v1";
const fresh = () => ({ home: "", spice: false, sound: true, stamps: {}, rej: {}, tries: 0, denied: 0, yesGiven: 0, noGiven: 0, past: [], day: "", tokens: 0, duty: 0, cards: {}, side: "" });
let db = fresh();
try { db = Object.assign(db, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
const today = () => new Date().toLocaleDateString("en-CA");
function newDay() {
  if (db.day === today()) return;
  Object.assign(db, { day: today(), tokens: Math.max(db.tokens, DAILY_TOKENS), cards: { sifarish: 1, chai: 1, mummy: 1 }, side: "" });
  save();
}
const daySeed = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
const war = () => window.RIVALRIES[daySeed() % window.RIVALRIES.length];

/* ---------- sound ---------- */
let ac;
function sfx(kind) {
  if (!db.sound) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const t = ac.currentTime, tone = (f, f2, at, d, v, type = "sine") => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t + at); o.frequency.exponentialRampToValueAtTime(f2, t + at + d);
      g.gain.setValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(.001, t + at + d);
      o.connect(g).connect(ac.destination); o.start(t + at); o.stop(t + at + d);
    };
    if (kind === "yes") { tone(170, 55, 0, .16, .5); tone(700, 900, .03, .09, .05, "triangle"); }
    if (kind === "no") { tone(120, 38, 0, .2, .6); tone(90, 60, .02, .1, .12, "square"); }
    if (kind === "win") [392, 494, 587, 784].forEach((f, i) => tone(f, f, i * .11, .28, .14, "triangle"));
    if (kind === "lose") [330, 294, 247, 165].forEach((f, i) => tone(f, f * .97, i * .17, .3, .12, "sawtooth"));
  } catch (e) {}
}

/* ---------- plea scoring ---------- */
const norm = s => " " + s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() + " ";
const has = (text, w) => text.includes(norm(w));
function blocked(raw) {
  const t = norm(raw), B = window.BLOCKED;
  if (B.abuse.some(w => has(t, w))) return "Gaali counter pe allowed nahi hai. Roast karo, gaali mat do.";
  if (B.topics.some(w => has(t, w))) return "Dharm, jaati, netaji aur rang pe baat yahan nahi hoti. Khaana, traffic, mausam ya cricket pe likho.";
  if (/https?:|www\.|\d{7,}|@\w+\.\w/.test(raw)) return "Link, phone number ya email mat likho.";
  return "";
}
function score(raw, id) {
  const st = S[id], t = norm(raw), words = t.trim().split(" "), uniq = new Set(words).size;
  const r = { p: st.open, likes: st.likes.filter(w => has(t, w)), hates: st.hates.filter(w => has(t, w)), short: false, copy: false, caps: false, city: false };
  if (uniq < 4) { r.p -= .22; r.short = true; } else if (raw.length >= 40) r.p += .05;
  if (r.likes.length && uniq >= 4) r.p += r.likes.length > 1 ? .15 : .1;
  if (r.hates.length) r.p -= .15;
  if (db.past.includes(t)) { r.p -= .25; r.copy = true; }
  const L = raw.replace(/[^A-Za-z]/g, ""); if (L.length > 10 && L === L.toUpperCase()) { r.p -= .08; r.caps = true; }
  if (st.cities.concat(st.name).some(c => has(t, c))) { r.p += .04; r.city = true; }
  if (/ (please|ji|kripya|sir|madam) /.test(t)) r.p += .02;
  if (db.home === id) r.p += .1;
  if (db.spice) r.p -= .04;
  r.p = Math.min(.8, Math.max(.1, r.p));
  return r;
}
function verdict(sc, id) {
  const yes = Math.random() < sc.p, C = window.COMMENTS, pools = [];
  let say;
  if (yes) {
    if (sc.likes.length) pools.push(pick(C.like).replace("{w}", pick(sc.likes)));
    if (sc.city) pools.push(pick(C.city));
    say = pools.length && Math.random() < .5 ? pick(pools) : pick(C.yes);
  } else {
    if (sc.hates.length) pools.push(pick(C.hate).replace("{w}", pick(sc.hates).trim()));
    if (sc.short) pools.push(pick(C.short));
    if (sc.copy) pools.push(pick(C.copy));
    if (sc.caps) pools.push(pick(C.caps));
    say = pools.length && Math.random() < .6 ? pick(pools) : pick(db.spice ? C.hot.concat(C.hot, C.no) : C.no);
  }
  return { yes, say, stamp: pick(window.STAMPS[yes ? "yes" : "no"]), who: pick(window.JUDGES), city: pick(S[id].cities) };
}

/* ---------- shared bits ---------- */
let view = "map", sel = "", hearing = null, newsTimer, toastTimer;
const mood = id => { const o = S[id].open; return o >= .55 ? ["Dil khol ke", "var(--yes)"] : o >= .47 ? ["Mood pe depend", "var(--mid)"] : ["Khadoos", "var(--no)"]; };
function toast(m) { const t = $("#toast"); t.textContent = m; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.textContent = "", 3200); }
const options = (v, first) => `<option value="">${first}</option>` + IDS.slice().sort((a, b) => S[a].name.localeCompare(S[b].name)).map(i => `<option value="${i}"${i === v ? " selected" : ""}>${esc(S[i].name)}</option>`).join("");
function chrome() {
  $$("[data-go]").forEach(b => b.closest("nav") && (b.dataset.go === view ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  $("#navStamps").textContent = `${Object.keys(db.stamps).length}/${IDS.length}`;
  $("#spice").textContent = db.spice ? "🌶️🌶️ Extra teekha" : "🌶️ Medium"; $("#spice").setAttribute("aria-pressed", db.spice);
  $("#sound").textContent = db.sound ? "🔊 On" : "🔇 Off"; $("#sound").setAttribute("aria-pressed", db.sound); $("#sound").setAttribute("aria-label", "Sound");
}
function go(v) {
  if (hearing && !hearing.done) { toast("Sunwai chal rahi hai. Pehle faisla aane do."); return; }
  hearing = null; view = v; clearInterval(newsTimer); newDay();
  ({ map: drawMap, duty: drawDuty, book: drawBook })[v](); chrome(); window.scrollTo(0, 0);
}

/* ---------- map ---------- */
const SMALL = ["ch", "dl", "ga", "py", "ld", "dn", "an", "sk", "tr"];
function drawMap() {
  const w = war();
  app.innerHTML = `<div class="home"><section>
    <div class="lead"><h1>Kaunsi state tumhe andar aane degi?</h1><p>State chuno, wajah likho. 10 locals approve karein toh stamp, 10 reject karein toh deport.</p></div>
    <div class="mapbox"><svg viewBox="${MAP.viewBox}" role="img" aria-label="India ka map. Keyboard se state chunne ke liye neeche wali list use karo.">${IDS.map(i => `<path class="st" data-s="${i}" d="${MAP.paths[i]}"/>`).join("")}<g id="pins"></g></svg><div class="tip" hidden></div></div>
    <div class="key"><span style="--c:var(--yes)">Dil khol ke bulate hain</span><span style="--c:var(--mid)">Mood pe depend</span><span style="--c:var(--no)">Khadoos</span><span style="--c:var(--stamp)">Tumhara stamp lag gaya</span></div>
    <div class="pick"><label for="stSel">State chuno</label><select id="stSel">${options(sel, "List se chuno")}</select></div>
  </section><section id="desk" aria-live="off"></section></div>`;
  const svg = $(".mapbox svg"), tip = $(".tip");
  $("#pins").innerHTML = SMALL.map(i => { const b = $(`path[data-s=${i}]`).getBBox(); let x = b.x + b.width / 2, y = b.y + b.height / 2; if (i === "dn") { x = 128; y = 452; } if (i === "py") { x = 312; y = 672; }
    return `<circle class="st" data-s="${i}" cx="${x}" cy="${y}" r="9"/>`; }).join("");
  $$(".st").forEach(p => { p.style.fill = mood(p.dataset.s)[1]; p.classList.toggle("got", !!db.stamps[p.dataset.s]); p.classList.toggle("war", [w.a, w.b].includes(p.dataset.s) && !calm); });
  svg.onclick = e => { const i = e.target.dataset.s; if (i) choose(i, true); };
  svg.onmousemove = e => { const i = e.target.dataset.s; tip.hidden = !i; if (!i) return; const r = svg.parentNode.getBoundingClientRect(); tip.textContent = `${S[i].name}: ${db.stamps[i] ? "stamp mil gaya" : mood(i)[0]}`; tip.style.left = Math.min(r.width - 90, Math.max(90, e.clientX - r.left)) + "px"; tip.style.top = e.clientY - r.top + "px"; };
  svg.onmouseleave = () => tip.hidden = true;
  $("#stSel").onchange = e => choose(e.target.value, false);
  sel ? choose(sel, false) : deskIdle();
}
function choose(i, jump) {
  if (hearing && !hearing.done) { $("#stSel").value = sel; return toast("Sunwai chal rahi hai. Pehle faisla aane do."); }
  sel = i; $("#stSel").value = i; clearInterval(newsTimer);
  $$(".st").forEach(p => p.classList.toggle("on", p.dataset.s === i));
  const el = $(`path[data-s="${i}"]`); if (el) $("#pins").before(el);
  i ? deskForm(i) : deskIdle();
  if (jump && innerWidth <= 900) $("#desk").scrollIntoView({ behavior: calm ? "auto" : "smooth" });
}
function headline() { let a = pick(IDS), b = pick(IDS.filter(x => x !== a)); return pick(window.NEWS).replaceAll("{A}", S[a].name).replaceAll("{B}", S[b].name); }
function deskIdle() {
  const w = war(), seed = 38 + daySeed() * 7 % 24, a = db.side ? seed + (db.side === w.a ? 2 : -2) : seed;
  $("#desk").innerHTML = `<div class="file"><div class="sheet"><h2>Aaj ki takraar</h2><p class="q">${esc(w.t)}</p>
    ${db.side ? `<div class="bar" role="img" aria-label="${esc(S[w.a].name)} ${a}%, ${esc(S[w.b].name)} ${100 - a}%"><i style="width:${a}%">${a}%</i><i>${100 - a}%</i></div><div class="row small"><span>${esc(S[w.a].name)}</span><span>${esc(S[w.b].name)}</span></div><p class="small">Tum ${esc(S[db.side].name)} ke saath ho. Kal nayi takraar.</p>`
      : `<div class="vs"><button class="btn alt" data-side="${w.a}">${esc(S[w.a].name)}</button><button class="btn alt" data-side="${w.b}">${esc(S[w.b].name)}</button></div>`}</div>
    <div class="sheet"><h3>Taaza khabar</h3><ul class="news">${[0, 1, 2].map(() => `<li>${esc(headline())}</li>`).join("")}</ul></div></div>`;
  $$("[data-side]").forEach(b => b.onclick = () => { db.side = b.dataset.side; save(); sfx("yes"); deskIdle(); });
  clearInterval(newsTimer);
  newsTimer = setInterval(() => { const u = $(".news"); if (!u) return clearInterval(newsTimer); if (document.hidden) return; u.lastElementChild.remove(); u.insertAdjacentHTML("afterbegin", `<li>${esc(headline())}</li>`); }, 7000);
}
const PLACE = ["Yahan apni wajah likho…", "Dil se likho. Judges bored hain…", "Khaane ka zikr hamesha kaam aata hai…"];
let draft = {};
function deskForm(i) {
  const st = S[i], lost = db.rej[i] || 0, hint = lost ? st.likes[(lost - 1) % st.likes.length] : "";
  $("#desk").innerHTML = `<form class="file"><div class="sheet"><h2>${esc(st.name)}</h2><p class="hi">${st.hi}</p>
    <p class="q"><label for="plea">${esc(db.spice ? st.hot : st.q)}</label></p>
    <textarea id="plea" maxlength="${MAXLEN}" placeholder="${pick(PLACE)}">${esc(draft[i] || "")}</textarea>
    <div class="row small"><span>${mood(i)[0]}${lost ? `. Yahan se ${lost} baar deport ho chuke ho` : ""}</span><span id="cnt"></span></div>
    ${hint ? `<p class="small">Peon ne kaan mein bola: "${esc(hint)}" ka zikr kar do.</p>` : ""}
    ${lost >= 3 && !db.stamps[i] ? `<p class="small"><b>Dushmani chal rahi hai.</b> Ab approve hue toh golden stamp milega.</p>` : ""}
    <p class="err" role="alert" hidden></p>
    <div class="row"><button class="btn" ${db.tokens ? "" : "disabled"}>File jama karo</button><span class="small">Aaj ke token: ${db.tokens}</span></div>
    ${db.tokens ? "" : `<p class="small" style="margin-top:10px">Token khatam. ${DUTY_FOR_TOKEN} files pe border duty karo, ek token milega.</p><button type="button" class="link" id="toDuty">Border duty pe jao</button>`}
    </div></form>`;
  const ta = $("#plea"), count = () => { draft[i] = ta.value; $("#cnt").textContent = `${ta.value.length}/${MAXLEN}`; $(".err").hidden = true; };
  ta.oninput = count; count();
  ta.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("#desk form").requestSubmit(); } };
  if ($("#toDuty")) $("#toDuty").onclick = () => go("duty");
  $("#desk form").onsubmit = e => {
    e.preventDefault(); if (!db.tokens) return;
    const v = ta.value.trim(), bad = !v ? "File khaali hai. Ek wajah toh likho." : blocked(v);
    if (bad) { const p = $(".err"); p.textContent = bad; p.hidden = false; ta.focus(); return; }
    startHearing(i, v);
  };
}

/* ---------- hearing: first to 10 ---------- */
function startHearing(id, plea) {
  const sc = score(plea, id);
  db.tokens--; db.tries++; db.past = [norm(plea), ...db.past].slice(0, 40); save();
  hearing = { id, plea, sc, votes: [], done: false, busy: false, retrial: false, timer: 0, q: db.spice ? S[id].hot : S[id].q };
  $("#desk").innerHTML = `<div class="file"><div class="sheet"><h2>${esc(S[id].name)} mein sunwai</h2><p class="plea">${esc(plea)}</p>
    <div class="tally" id="ty"></div><div class="tally" id="tn" style="margin-top:5px"></div>
    <div class="pad" id="pad" aria-live="polite"><p class="small">Pehla judge chashma dhoondh raha hai…</p></div>
    <div class="cards"><button class="btn alt" id="cSif">Sifarish<small>Ek approval free</small></button><button class="btn alt" id="cChai">Chai-paani<small>Ek rejection hatao</small></button></div>
    <div class="row"><button class="link" id="skip">Seedha faisla dikhao</button></div></div>
    <div class="sheet"><h3>Judges ne kya bola</h3><ul class="log"></ul></div></div>`;
  $("#cSif").onclick = () => { if (!db.cards.sifarish || hearing.done) return; db.cards.sifarish = 0; save(); cast({ yes: true, say: "Mausaji ka phone aaya tha. Aage badho.", stamp: "Upar se order hai", who: "Mausaji", city: S[id].cities[0] }); };
  $("#cChai").onclick = () => { const h = hearing, k = h.votes.map(v => v.yes).lastIndexOf(false); if (!db.cards.chai || k < 0 || h.done) return; db.cards.chai = 0; save(); const [v] = h.votes.splice(k, 1); paint(); toast(`${v.who} chai peene chala gaya. Uska rejection cancel.`); };
  $("#skip").onclick = () => { const h = hearing; clearTimeout(h.timer); while (!over()) h.votes.push(verdict(h.sc, id)); finish(); };
  paint(); next(900);
}
const count = y => hearing.votes.filter(v => v.yes === y).length;
const over = () => count(true) >= NEED || count(false) >= NEED;
function next(ms) { clearTimeout(hearing.timer); hearing.timer = setTimeout(() => { if (!hearing || hearing.done) return; cast(verdict(hearing.sc, hearing.id)); }, ms); }
function cast(v) {
  const h = hearing; h.votes.push(v); sfx(v.yes ? "yes" : "no");
  $("#pad").innerHTML = `<div class="stamp thud ${v.yes ? "" : "no"}" style="--r:${tilt()}">${esc(v.stamp)}</div><p class="said"><b>${esc(v.who)}, ${esc(v.city)}</b>${esc(v.say)}</p>`;
  paint();
  if (over()) { clearTimeout(h.timer); h.done = true; paint(); h.timer = setTimeout(finish, 1100); } else next(count(true) === 9 || count(false) === 9 ? 1900 : 1150);
}
function paint() {
  const h = hearing, y = count(true), n = count(false), boxes = (k, c, m) => Array.from({ length: NEED }, (_, j) => j < k ? `<i class="${c}">${m}</i>` : "<i></i>").join("");
  $("#ty").innerHTML = `<span>Haan</span>${boxes(y, "y", "✓")}`; $("#tn").innerHTML = `<span>Naa</span>${boxes(n, "n", "✗")}`;
  $("#cSif").disabled = !db.cards.sifarish || h.done; $("#cChai").disabled = !db.cards.chai || !n || h.done;
  if (!db.cards.sifarish) $("#cSif small").textContent = "Aaj use ho gayi"; if (!db.cards.chai) $("#cChai small").textContent = "Aaj use ho gayi";
  $(".log").innerHTML = h.votes.slice().reverse().map(v => `<li><span class="${v.yes ? "y" : "n"}">${v.yes ? "✓" : "✗"}</span><span><b>${esc(v.who)}:</b> ${esc(v.say)}</span></li>`).join("");
}
function finish() {
  const h = hearing; if (!h || h.ended) return; h.done = h.ended = true;
  const won = count(true) >= NEED, id = h.id;
  if (!won && db.cards.mummy && !h.retrial) return askMummy();
  h.gold = won && (db.rej[id] || 0) >= 3 && !db.stamps[id];
  if (won) { if (!db.stamps[id] || !db.stamps[id].gold) db.stamps[id] = { d: today(), gold: h.gold }; draft[id] = ""; }
  else { db.rej[id] = (db.rej[id] || 0) + 1; db.denied++; }
  save(); sfx(won ? "win" : "lose"); drawResult(won);
}
function askMummy() {
  dlg.innerHTML = `<div class="file"><div class="sheet"><h2>10 rejections. Mummy ko bulaein?</h2><p>Mummy counter pe aayengi, 5 judges sharminda hoke apna "naa" wapas lenge, aur sunwai aage chalegi. Din mein ek hi baar.</p><div class="acts"><button class="btn" value="y">Mummy ko bulao</button><button class="btn alt" value="n">Nahi, deport hone do</button></div></div></div>`;
  let used = false;
  dlg.onclose = () => {
    const h = hearing; if (!h) return; h.ended = false; h.retrial = true;
    if (!used) return finish();
    db.cards.mummy = 0; save(); h.done = false;
    let k = 5; h.votes = h.votes.filter(v => v.yes || k-- <= 0);
    h.sc.p = Math.min(.82, h.sc.p + .08);
    $("#pad").innerHTML = `<p class="said"><b>Mummy</b>Mera bachcha hai. Dhang se file padho.</p>`; paint(); next(1700);
  };
  $$("button", dlg).forEach(b => b.onclick = () => { used = b.value === "y"; dlg.close(); });
  dlg.showModal();
}

/* ---------- result + share card ---------- */
function wrap(c, text, max) { const out = []; let l = ""; for (const w of text.split(/\s+/)) { let word = w; while (c.measureText(word).width > max) { let n = word.length; while (c.measureText(word.slice(0, n)).width > max) n--; if (l) { out.push(l); l = ""; } out.push(word.slice(0, n)); word = word.slice(n); } const t = l ? l + " " + word : word; if (c.measureText(t).width > max) { out.push(l); l = word; } else l = t; } if (l) out.push(l); return out; }
async function card(cv, h, won) {
  const c = cv.getContext("2d"), st = S[h.id], W = cv.width = 1080, H = cv.height = 1350;
  try { await Promise.all(["80px 'Rozha One'", "40px Kalam", "600 40px 'Baloo 2'", "400 40px 'Baloo 2'"].map(f => document.fonts.load(f, "Aaअ"))); } catch (e) {}
  c.fillStyle = "#c5dccb"; c.fillRect(0, 0, W, H); c.fillStyle = "#1e5a4d"; c.fillRect(0, 1130, W, 220); c.fillStyle = "#7a3b26"; c.fillRect(0, 1120, W, 12);
  c.fillStyle = "#171717"; c.fillRect(0, 0, W, 158); c.fillStyle = "#ffc91f"; c.fillRect(0, 12, W, 134);
  c.fillStyle = "#171717"; c.textAlign = "center"; c.font = "70px 'Rozha One'"; c.fillText("राज्य प्रवेश  Rajya Pravesh", W / 2, 103);
  c.fillStyle = "#0003"; c.fillRect(82, 214, 940, 1000); c.fillStyle = "#d9a866"; c.fillRect(70, 200, 940, 1000); c.fillStyle = "#bf1f2d"; c.fillRect(112, 200, 20, 1000);
  c.fillStyle = "#f7fbf4"; c.fillRect(94, 226, 892, 948);
  c.textAlign = "left"; c.fillStyle = "#1b2433"; let fs = 76; do { c.font = `${fs}px 'Rozha One'`; fs -= 4; } while (c.measureText(st.name).width > 800); c.fillText(st.name, 140, 326);
  let y = 392; c.font = "400 36px 'Baloo 2'"; c.fillStyle = "#4a5566"; for (const l of wrap(c, h.q, 800)) { c.fillText(l, 140, y); y += 46; }
  y += 26; c.font = "50px Kalam"; c.fillStyle = "#1b2433"; for (const l of wrap(c, h.plea, 800)) { c.fillText(l, 140, y); y += 62; }
  const col = won ? (h.gold ? "#a26a00" : "#5a2ca0") : "#bf1f2d", big = won ? "ANDAR AAO" : "DEPORTED";
  c.save(); c.translate(W / 2, 880); c.rotate(-.09); c.globalCompositeOperation = "multiply"; c.strokeStyle = c.fillStyle = col; c.textAlign = "center";
  c.font = "128px 'Rozha One'"; const bw = c.measureText(big).width / 2 + 46; c.lineWidth = 12; c.strokeRect(-bw, -108, bw * 2, 176); c.lineWidth = 4; c.strokeRect(-bw - 16, -124, bw * 2 + 32, 208); c.fillText(big, 0, 26); c.restore();
  c.textAlign = "center"; c.fillStyle = "#1b2433"; c.font = "600 40px 'Baloo 2'"; let ry = 1050; for (const l of wrap(c, won ? `${count(true)} haan, ${count(false)} naa` : "Wajah: " + h.why, 800).slice(0, 2)) { c.fillText(l, W / 2, ry); ry += 50; }
  c.fillStyle = "#dcebe2"; c.font = "600 42px 'Baloo 2'"; c.fillText("Tumhe kaunsi state andar aane degi?", W / 2, 1284);
}
function drawResult(won) {
  const h = hearing, st = S[h.id], sc = h.sc, tips = [];
  const roast = h.votes.filter(v => !v.yes).pop();
  h.why = sc.hates.length || Math.random() < .5 ? (sc.hates.length ? `"${sc.hates[0].trim()}" bol diya` : st.out) : roast.say;
  if (sc.likes.length) tips.push(`"${sc.likes[0]}" ka zikr locals ko pasand aaya.`);
  if (sc.hates.length) tips.push(`"${sc.hates[0].trim()}" se log bhadak gaye.`);
  if (sc.short) tips.push("Wajah bahut chhoti thi.");
  if (sc.copy) tips.push("Wahi purani plea chipka di thi.");
  if (sc.caps) tips.push("CAPS LOCK ne kaam kharab kiya.");
  if (!won && !sc.likes.length) tips.push(`Agli baar kisi local cheez ka naam lo, jaise "${st.likes[(db.rej[h.id] - 1) % st.likes.length]}".`);
  view = "result"; chrome();
  app.innerHTML = `<div class="result"><canvas role="img" aria-label="${won ? "Approved" : "Deported"} card: ${esc(st.name)}"></canvas><div class="txt">
    <h1>${won ? (h.gold ? `Dushmani khatam. ${esc(st.name)} ne golden stamp diya` : `${esc(st.name)} ne andar bula liya`) : `${esc(st.name)} se deport`}</h1>
    <p>${count(true)} haan, ${count(false)} naa. ${won ? `Passport mein ${Object.keys(db.stamps).length} of ${IDS.length} stamps.` : esc("Wajah: " + h.why)}</p>
    ${tips.map(t => `<p>${esc(t)}</p>`).join("")}
    <div class="acts"><button class="btn" id="share">Card share karo</button><button class="btn alt" id="dl">Card download karo</button></div>
    <div class="acts">${won ? "" : `<button class="link" id="again">Phir se try karo</button>`}<button class="link" id="other">Doosri state chuno</button></div></div></div>`;
  window.scrollTo(0, 0); app.focus({ preventScroll: true });
  const cv = $("canvas"), ready = card(cv, h, won), file = `rajya-pravesh-${h.id}.png`;
  const blob = async () => { await ready; return new Promise(r => cv.toBlob(r, "image/png")); };
  const down = b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  $("#dl").onclick = async () => down(await blob());
  $("#share").onclick = async () => {
    const b = await blob(), f = new File([b], file, { type: "image/png" });
    const text = won ? `${st.name} ne mujhe andar bula liya! Tumhe kaunsi state lega?` : `${st.name} ne mujhe deport kar diya 😭 Tum try karo.`;
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], text }); } catch (e) { if (e.name !== "AbortError") down(b); } }
    else { down(b); toast("Is browser mein direct share nahi hota, isliye card download kar diya."); }
  };
  if ($("#again")) $("#again").onclick = () => { sel = h.id; go("map"); };
  $("#other").onclick = () => { sel = ""; go("map"); };
}

/* ---------- border duty ---------- */
let deck = [], cur = null;
function deal() {
  if (!deck.length) {
    const home = db.home || pick(IDS);
    const own = S[home].pleas.map(t => ({ s: home, t })), any = window.ANY_PLEAS.map(t => ({ s: home, t: t.replaceAll("{S}", S[home].name) }));
    const away = IDS.filter(i => i !== home).flatMap(i => S[i].pleas.map(t => ({ s: i, t })));
    deck = own.concat(any, away).map(x => [Math.random() - (x.s === home ? .25 : 0), x]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  }
  cur = deck.pop(); cur.from = pick(IDS.filter(i => i !== cur.s));
  const sc = score(cur.t, cur.s); cur.pct = Math.round(Math.min(94, Math.max(6, (sc.p + (Math.random() * .16 - .08) + (sc.likes.length ? .1 : 0) - (sc.hates.length ? .12 : 0)) * 100)));
}
const DUTY = [["Aao ji, chai piyo", 1], ["Chalo, theek hai", 1], ["Aadhaar dikhao", 0], ["Pehli fursat mein nikal", 0]];
function drawDuty() {
  if (!db.home) return askHome(() => go("duty"));
  if (!cur) deal();
  const away = cur.s !== db.home;
  app.innerHTML = `<div class="duty"><div class="lead"><div><h1>Border duty: ${esc(S[cur.s].name)}</h1><p>${away ? "Aaj deputation pe ho. Yahan ke local ban ke socho." : "Tumhari state, tumhara faisla."}</p></div>
    <div class="dots" role="img" aria-label="Agle token ke liye ${db.duty} of ${DUTY_FOR_TOKEN} files"><span>Agla token</span>${Array.from({ length: DUTY_FOR_TOKEN }, (_, i) => `<i class="${i < db.duty ? "f" : ""}"></i>`).join("")}</div></div>
    <div class="file"><div class="sheet"><p class="small">${esc(S[cur.from].name)} se aaya hai. Kehta hai:</p><p class="plea">${esc(cur.t)}</p><div class="pad" id="pad" aria-live="polite"><p class="small">Stamp uthao. Keyboard pe 1 se 4 bhi chalega.</p></div></div></div>
    <div class="stampset">${DUTY.map((d, i) => `<button class="${d[1] ? "" : "r"}" data-k="${i}">${d[0]}</button>`).join("")}</div>
    <div class="row"><button class="link" id="chg">Home state badlo (${esc(S[db.home].name)})</button><button class="btn" id="nx" hidden>Agli file</button></div></div>`;
  $$("[data-k]").forEach(b => b.onclick = () => judge(+b.dataset.k));
  $("#nx").onclick = () => { cur = null; drawDuty(); };
  $("#chg").onclick = () => askHome(() => { deck = []; cur = null; go("duty"); });
}
function judge(k) {
  if (!cur || cur.done) return; cur.done = true;
  const [label, yes] = DUTY[k], agree = yes ? cur.pct : 100 - cur.pct;
  db[yes ? "yesGiven" : "noGiven"]++; db.duty++;
  let bonus = false; if (db.duty >= DUTY_FOR_TOKEN) { db.duty = 0; db.tokens++; bonus = true; }
  save(); sfx(yes ? "yes" : "no");
  $("#pad").innerHTML = `<div class="stamp thud ${yes ? "" : "no"}" style="--r:${tilt()}">${esc(label)}</div><p class="said">${agree}% judges tumhare saath. ${agree >= 65 ? "Janta khush." : agree >= 35 ? "Office mein bahas chhid gayi." : "Tum lagbhag akele pad gaye, par stamp stamp hota hai."}</p>`;
  $$("[data-k]").forEach(b => b.disabled = true); $$(".dots i").forEach((d, i) => d.classList.toggle("f", bonus || i < db.duty));
  $("#nx").hidden = false; $("#nx").focus(); if (bonus) toast("5 files ho gayi. Ek token mila.");
}
addEventListener("keydown", e => { if (view === "duty" && !dlg.open && cur && !cur.done && /^[1-4]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) judge(e.key - 1); });
function askHome(then) {
  dlg.innerHTML = `<form class="file"><div class="sheet"><h2>Tumhari home state kaunsi hai?</h2><p>Border duty pe tum isi state ke officer banoge.</p><label class="small" for="hs">Home state</label><select id="hs" required>${options(db.home, "List se chuno")}</select><div class="acts" style="margin-top:16px"><button class="btn">Duty join karo</button><button type="button" class="btn alt" id="hx">Abhi nahi</button></div></div></form>`;
  dlg.onclose = null; $("#hx").onclick = () => { dlg.close(); if (view === "duty" && !db.home) go("map"); };
  dlg.oncancel = () => { if (view === "duty" && !db.home) go("map"); };
  $("form", dlg).onsubmit = e => { e.preventDefault(); db.home = $("#hs").value; save(); dlg.oncancel = null; dlg.close(); then(); };
  dlg.showModal();
}

/* ---------- passport ---------- */
function seal(i, s) {
  const n = (i === "dn" ? "DNH & DD" : S[i].name.replace(" & Nicobar", "")), r = (i.charCodeAt(0) * 7 + i.charCodeAt(1) * 3) % 24 - 12, box = (i.charCodeAt(1) % 3) === 0;
  const fit = n.length > 10 ? `textLength="${box ? 98 : 96}" lengthAdjust="spacingAndGlyphs"` : "";
  return `<svg viewBox="0 0 124 124" class="${s.gold ? "gold" : ""}" style="--r:${r}deg" role="img" aria-label="${esc(S[i].name)} stamp, ${s.d}"><g fill="none" stroke="currentColor">${box ? `<rect x="6" y="24" width="112" height="76" rx="5" stroke-width="4"/><rect x="11" y="29" width="102" height="66" rx="2" stroke-width="1.3"/>` : `<circle cx="62" cy="62" r="57" stroke-width="4"/><circle cx="62" cy="62" r="51" stroke-width="1.3"/>`}</g>
    <g fill="currentColor" text-anchor="middle"><text x="62" y="48" font-size="13" font-family="Baloo 2" font-weight="700">${s.gold ? "Golden" : "Pravesh"}</text><text x="62" y="70" font-size="17" font-family="Rozha One" ${fit}>${esc(n)}</text><text x="62" y="87" font-size="12" font-family="Baloo 2" font-weight="600">${s.d.split("-").reverse().join(".")}</text></g></svg>`;
}
function titles() {
  const n = Object.keys(db.stamps).length, j = db.yesGiven + db.noGiven, o = [];
  if (n >= IDS.length) o.push(["Bharat Bhraman Complete", "Saare 36 stamps"]);
  if (n >= 10) o.push(["Rishta Material", "10 states ne pasand kiya"]);
  if (n && n < 10) o.push(["Naya Musafir", "Pehla stamp lag gaya"]);
  if (db.denied >= 10) o.push(["Most Rejected Indian", `${db.denied} deportations`]);
  else if (db.denied >= 3) o.push(["Border ka Regular", `${db.denied} deportations`]);
  if (Object.values(db.stamps).some(s => s.gold)) o.push(["Dushman ka Dost", "3 deport ke baad approval"]);
  if (j >= 10) o.push(db.noGiven / j >= .65 ? ["Sarkari Babu", `${Math.round(db.noGiven / j * 100)}% files reject ki`] : db.yesGiven / j >= .65 ? ["Mehmaan Nawaaz", `${Math.round(db.yesGiven / j * 100)}% files approve ki`] : ["Taraazu", "Na zyada sakht, na zyada naram"]);
  return o;
}
function drawBook() {
  const n = Object.keys(db.stamps).length, t = titles();
  app.innerHTML = `<div class="bookhead"><h1>Tumhara passport</h1><div class="stats"><div><b>${n}/${IDS.length}</b>stamps</div><div><b>${db.denied}</b>deportations</div><div><b>${db.yesGiven + db.noGiven}</b>files judge ki</div><div><b>${db.tokens}</b>token</div></div></div>
    ${t.length ? `<div class="titles">${t.map(x => `<span>${x[0]}<small>${x[1]}</small></span>`).join("")}</div>` : ""}
    <div class="pages">${IDS.map(i => `<button class="cell" data-c="${i}" ${db.stamps[i] ? `aria-label="${esc(S[i].name)}, stamp mil gaya"` : ""}>${db.stamps[i] ? seal(i, db.stamps[i]) : `<span>${esc(S[i].name)}</span>${db.rej[i] ? `<em>${db.rej[i]} baar deport</em>` : ""}`}</button>`).join("")}</div>
    <div class="row"><button class="link" id="reset">Sab mita ke naye sire se shuru karo</button></div>`;
  $$("[data-c]").forEach(b => b.onclick = () => { sel = b.dataset.c; go("map"); if (innerWidth <= 900) $("#desk").scrollIntoView(); });
  $("#reset").onclick = () => {
    dlg.innerHTML = `<div class="file"><div class="sheet"><h2>Passport phaad dein?</h2><p>Saare stamps, deportations aur titles hamesha ke liye mit jaayenge.</p><div class="acts"><button class="btn" id="ry">Haan, sab mitao</button><button class="btn alt" id="rn">Rehne do</button></div></div></div>`;
    dlg.onclose = dlg.oncancel = null; dlg.showModal(); $("#rn").onclick = () => dlg.close();
    $("#ry").onclick = () => { db = fresh(); save(); draft = {}; deck = []; cur = null; sel = ""; dlg.close(); go("map"); };
  };
}

/* ---------- start ---------- */
$$("[data-go]").forEach(b => b.onclick = () => { if (b.classList.contains("name")) sel = hearing && !hearing.done ? sel : ""; go(b.dataset.go); });
$("#spice").onclick = () => { db.spice = !db.spice; save(); chrome(); toast(db.spice ? "Extra teekha: sawaal aur roasts dono tez." : "Medium: thoda masala, kam aansu."); if (view === "map" && sel && !hearing) deskForm(sel); };
$("#sound").onclick = () => { db.sound = !db.sound; save(); chrome(); sfx("yes"); };
go("map");
})();
