import { STATES } from "./data";
import { stateArt } from "./stateArt";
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

function loadArt(src: string) {
  return new Promise<HTMLImageElement | null>(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** Draws the 1080x1350 result card. */
export async function drawCard(cv: HTMLCanvasElement, f: Plea) {
  const c = cv.getContext("2d")!, st = STATES[f.state], W = cv.width = 1080, H = cv.height = 1350, won = f.status === "approved";
  const art = loadArt(stateArt(f.state).src);
  try { await Promise.all(["80px 'Rozha One'", "40px Kalam", "600 40px 'Baloo 2'", "400 40px 'Baloo 2'"].map(x => document.fonts.load(x, "Aaअ"))); } catch {}
  const image = await art;
  const box = (col: string, x: number, y: number, w: number, h: number) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  box("#c5dccb", 0, 0, W, H); box("#1e5a4d", 0, 1130, W, 220); box("#7a3b26", 0, 1120, W, 12); box("#171717", 0, 0, W, 158); box("#ffc91f", 0, 12, W, 134);
  c.fillStyle = "#171717"; c.textAlign = "center"; c.font = "70px 'Rozha One'"; c.fillText("राज्य प्रवेश  Rajya Pravesh", W / 2, 103);
  box("#0003", 82, 214, 940, 1000); box("#d9a866", 70, 200, 940, 1000); box("#bf1f2d", 112, 200, 20, 1000); box("#f7fbf4", 94, 226, 892, 958);
  c.textAlign = "left"; c.fillStyle = "#1b2433"; let fs = 76; do { c.font = `${fs}px 'Rozha One'`; fs -= 4; } while (c.measureText(st.name).width > 800); c.fillText(st.name, 140, 326);
  let y = 392;
  if (image) {
    const width = 800, height = 212, crop = image.naturalWidth * height / width;
    c.drawImage(image, 0, (image.naturalHeight - crop) / 2, image.naturalWidth, crop, 140, 350, width, height);
    y = 610;
  }

  c.font = "400 34px 'Baloo 2'";
  c.fillStyle = "#4a5566";
  for (const line of wrap(c, f.question, 800)) { c.fillText(line, 140, y); y += 40; }
  y += 14;

  let pleaSize = 50;
  let lines: string[];
  do {
    c.font = `${pleaSize}px Kalam`;
    lines = wrap(c, f.body, 800);
    if (y + (lines.length - 1) * (pleaSize + 8) <= 825) break;
    pleaSize -= 2;
  } while (pleaSize > 16);
  c.fillStyle = "#1b2433";
  for (const line of lines) { c.fillText(line, 140, y); y += pleaSize + 8; }
  const big = won ? "ANDAR AAO" : "DEPORTED";
  c.save(); c.translate(W / 2, 990); c.rotate(-.09); c.scale(.92, .92); c.globalCompositeOperation = "multiply"; c.strokeStyle = c.fillStyle = won ? (f.gold ? "#a26a00" : "#5a2ca0") : "#bf1f2d"; c.textAlign = "center";
  c.font = "128px 'Rozha One'"; const bw = c.measureText(big).width / 2 + 46; c.lineWidth = 12; c.strokeRect(-bw, -108, bw * 2, 176); c.lineWidth = 4; c.strokeRect(-bw - 16, -124, bw * 2 + 32, 208); c.fillText(big, 0, 26); c.restore();
  c.textAlign = "center"; c.fillStyle = "#1b2433"; c.font = "600 36px 'Baloo 2'"; let ry = 1130;
  for (const l of wrap(c, won ? `${f.yes} haan, ${f.no} naa` : `${f.yes} haan, ${f.no} naa. Wajah: ${st.out}`, 800).slice(0, 2)) { c.fillText(l, W / 2, ry); ry += 40; }
  c.fillStyle = "#dcebe2"; c.font = "600 42px 'Baloo 2'"; c.fillText("Tumhe kaunsi state andar aane degi?", W / 2, 1284);
}
