// Runs on the server only for real pleas: the word filter, and how much bot judges will like a plea.
import { BLOCKED, STATES } from "./data";

export const norm = (s: string) => " " + s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() + " ";
const has = (text: string, w: string) => text.includes(norm(w));

export function blocked(raw: string): string {
  const t = norm(raw);
  // Also catch s t r e t c h e d and repeeeated spellings.
  const joined = t.replace(/\b(\p{L}) (?=\p{L} )/gu, "$1"), squeezed = t.replace(/(\p{L})\1{2,}/gu, "$1");
  const forms = [t, joined, squeezed];
  if (BLOCKED.abuse.some(w => forms.some(f => has(f, w)))) return "Gaali counter pe allowed nahi hai. Roast karo, gaali mat do.";
  if (BLOCKED.topics.some(w => forms.some(f => has(f, w)))) return "Dharm, jaati, netaji aur rang pe baat yahan nahi hoti. Khaana, traffic, mausam ya cricket pe likho.";
  if (/https?:|www\.|(\d[\s-]?){7,}|@\w+/i.test(raw)) return "Link, phone number, email ya @username mat likho.";
  return "";
}

export function score(raw: string, id: string, repeated: boolean): number {
  const st = STATES[id], t = norm(raw), uniq = new Set(t.trim().split(" ")).size;
  const likes = st.likes.filter(w => has(t, w)).length;
  let p = st.open;
  if (uniq < 4) p -= .22; else if (raw.length >= 40) p += .05;
  if (likes && uniq >= 4) p += likes > 1 ? .15 : .1;
  if (st.hates.some(w => has(t, w))) p -= .15;
  if (repeated) p -= .25;
  const letters = raw.replace(/[^A-Za-z]/g, "");
  if (letters.length > 10 && letters === letters.toUpperCase()) p -= .08;
  if ([...st.cities, st.name].some(c => has(t, c))) p += .04;
  return Math.min(.8, Math.max(.1, p));
}
