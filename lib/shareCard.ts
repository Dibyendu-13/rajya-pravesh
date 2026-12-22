import { STATES } from "./data";
import type { Plea } from "./types";

function wrap(c: CanvasRenderingContext2D, text: string, max: number) {
  const out: string[] = []; let line = "";
  for (let word of text.split(/\s+/)) {
    while (c.measureText(word).width > max) { let n = word.length; while (n > 1 && c.measureText(word.slice(0, n)).width > max) n--; if (line) { out.push(line); line = ""; } out.push(word.slice(0, n)); word = word.slice(n); }
    const t = line ? line + " " + word : word;
    if (c.measureText(t).width > max) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

/** Draws the 1080x1350 result card. */
export async function drawCard(cv: HTMLCanvasElement, f: Plea) {
  const c = cv.getContext("2d")!, st = STATES[f.state], W = cv.width = 1080, H = cv.height = 1350, won = f.status === "approved";
  try { await Promise.all(["80px 'Rozha One'", "40px Kalam", "600 40px 'Baloo 2'", "400 40px 'Baloo 2'"].map(x => document.fonts.load(x, "Aaअ"))); } catch {}
  const box = (col: string, x: number, y: number, w: number, h: number) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  box("#c5dccb", 0, 0, W, H); box("#1e5a4d", 0, 1130, W, 220); box("#7a3b26", 0, 1120, W, 12); box("#171717", 0, 0, W, 158); box("#ffc91f", 0, 12, W, 134);
  c.fillStyle = "#171717"; c.textAlign = "center"; c.font = "70px 'Rozha One'"; c.fillText("राज्य प्रवेश  Rajya Pravesh", W / 2, 103);
  box("#0003", 82, 214, 940, 1000); box("#d9a866", 70, 200, 940, 1000); box("#bf1f2d", 112, 200, 20, 1000); box("#f7fbf4", 94, 226, 892, 948);
  c.textAlign = "left"; c.fillStyle = "#1b2433"; let fs = 76; do { c.font = `${fs}px 'Rozha One'`; fs -= 4; } while (c.measureText(st.name).width > 800); c.fillText(st.name, 140, 326);
  let y = 392; c.font = "400 36px 'Baloo 2'"; c.fillStyle = "#4a5566"; for (const l of wrap(c, f.question, 800)) { c.fillText(l, 140, y); y += 46; }
  y += 26; c.font = "50px Kalam"; c.fillStyle = "#1b2433"; for (const l of wrap(c, f.body, 800)) { c.fillText(l, 140, y); y += 62; }
  const big = won ? "ANDAR AAO" : "DEPORTED";
  c.save(); c.translate(W / 2, 880); c.rotate(-.09); c.globalCompositeOperation = "multiply"; c.strokeStyle = c.fillStyle = won ? (f.gold ? "#a26a00" : "#5a2ca0") : "#bf1f2d"; c.textAlign = "center";
  c.font = "128px 'Rozha One'"; const bw = c.measureText(big).width / 2 + 46; c.lineWidth = 12; c.strokeRect(-bw, -108, bw * 2, 176); c.lineWidth = 4; c.strokeRect(-bw - 16, -124, bw * 2 + 32, 208); c.fillText(big, 0, 26); c.restore();
  c.textAlign = "center"; c.fillStyle = "#1b2433"; c.font = "600 40px 'Baloo 2'"; let ry = 1050;
  for (const l of wrap(c, won ? `${f.yes} haan, ${f.no} naa` : `${f.yes} haan, ${f.no} naa. Wajah: ${st.out}`, 800).slice(0, 2)) { c.fillText(l, W / 2, ry); ry += 50; }
  c.fillStyle = "#dcebe2"; c.font = "600 42px 'Baloo 2'"; c.fillText("Tumhe kaunsi state andar aane degi?", W / 2, 1284);
}
