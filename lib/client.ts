import { captcha } from "./captcha";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let sb: SupabaseClient | undefined, joining: Promise<string> | undefined;
const auth = () => (sb ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!)).auth;

export async function hasSession() { return !!(await auth().getSession()).data.session; }

/** Login token. Creates an anonymous player the first time someone acts, not when they only look. */
async function token(): Promise<string> {
  const { data } = await auth().getSession();
  if (data.session) return data.session.access_token;
  return joining ??= captcha().then(captchaToken => auth().signInAnonymously(captchaToken ? { options: { captchaToken } } : undefined)).then(({ data, error }) => {
    if (error || !data.session) throw new Error(error?.status === 429 ? "Counter pe bahut bheed hai. Thodi der mein aana." : "Office mein entry nahi mili. Internet check karke phir try karo.");
    return data.session.access_token;
  }).finally(() => { joining = undefined; });
}

export async function api<T = unknown>(path: string, body?: unknown): Promise<T> {
  const t = await token();
  let res: Response;
  try {
    res = await fetch("/api/" + path, { method: body === undefined ? "GET" : "POST", headers: { Authorization: "Bearer " + t, ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new Error("Internet chala gaya. Wapas aaye toh phir try karo."); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) await auth().signOut({ scope: "local" });
  if (!res.ok) throw new Error(data.error || "Kuch gadbad ho gayi. Phir try karo.");
  return data as T;
}

/* ---------- sound ---------- */
let ac: AudioContext | undefined;
export function sfx(kind: "yes" | "no" | "win" | "lose", on: boolean) {
  if (!on) return;
  try {
    ac ??= new AudioContext();
    const ctx = ac, t = ctx.currentTime;
    const tone = (f: number, f2: number, at: number, d: number, v: number, type: OscillatorType = "sine") => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t + at); o.frequency.exponentialRampToValueAtTime(f2, t + at + d);
      g.gain.setValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(.001, t + at + d);
      o.connect(g).connect(ctx.destination); o.start(t + at); o.stop(t + at + d);
    };
    if (kind === "yes") { tone(170, 55, 0, .16, .5); tone(700, 900, .03, .09, .05, "triangle"); }
    if (kind === "no") { tone(120, 38, 0, .2, .6); tone(90, 60, .02, .1, .12, "square"); }
    if (kind === "win") [392, 494, 587, 784].forEach((f, i) => tone(f, f, i * .11, .28, .14, "triangle"));
    if (kind === "lose") [330, 294, 247, 165].forEach((f, i) => tone(f, f * .97, i * .17, .3, .12, "sawtooth"));
  } catch {}
}
