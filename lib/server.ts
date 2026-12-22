import "server-only";
import { createHmac } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;
function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY");
  return client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export class Refused extends Error { constructor(message: string, readonly status = 400) { super(message); } }

// What the player reads when the database refuses an action.
const REASONS: Record<string, string> = {
  no_tokens: "Token khatam. 5 logon ka faisla karo, ek token milega.",
  already_open: "Is rajya mein tumhari ek file pehle se chal rahi hai.",
  no_home_state: "Pehle apna rajya chuno.",
  closed: "Is file ka faisla ho chuka hai.",
  own_plea: "Apni hi file pe stamp nahi laga sakte.",
  already_voted: "Is file pe tum stamp laga chuke ho.",
  card_used: "Yeh card aaj use ho chuka hai.",
  no_rejections: "Abhi koi rejection hai hi nahi.",
  net_daily: "Is internet se aaj 15 files jama ho chuki hain. Kal phir aana.",
  same_net: "Yeh file tumhare hi internet se aayi hai. Iska faisla koi aur karega.",
  net_votes: "Is file pe tumhare internet se 2 stamp lag chuke hain.",
  not_found: "Yeh file nahi mili."
};

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await admin().rpc(fn, args);
  if (error) {
    if (Object.hasOwn(REASONS, error.message)) throw new Refused(REASONS[error.message], 409);
    throw new Error(`${fn}: ${error.message}`);
  }
  return data as T;
}

/** Checks the login token's signature and returns the player's id. */
export async function playerId(req: Request): Promise<string> {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) throw new Refused("Session nahi mila. Page refresh karo.", 401);
  const { data, error } = await admin().auth.getClaims(token);
  if (error || !data?.claims?.sub || data.claims.role !== "authenticated") throw new Refused("Session expire ho gaya. Page refresh karo.", 401);
  return data.claims.sub;
}

/**
 * A keyed hash of the player's internet connection, for the fair-play limits. The address itself is never stored.
 * Null on your own computer, so you can test with a private window.
 */
export function connection(req: Request): string | null {
  if (process.env.NODE_ENV !== "production") return null;
  // Set by the host, so visitors can't fake it: Vercel first, then Netlify.
  const ip = (process.env.VERCEL ? req.headers.get("x-real-ip") : req.headers.get("x-nf-client-connection-ip"))?.trim().toLowerCase();
  if (!ip) return null;
  let net = ip.replace(/^::ffff:(?=\d+\.)/, "");
  if (net.includes(":")) { // One home or phone gets a whole IPv6 block, so compare its first half.
    const [a, b = ""] = net.split("::"), left = a.split(":").filter(Boolean), right = b.split(":").filter(Boolean);
    const all = net.includes("::") ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left;
    net = all.slice(0, 4).map(x => x.replace(/^0+(?=.)/, "")).join(":");
  }
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update("rajya-net:" + net).digest("hex").slice(0, 32);
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > 2000) throw new Refused("Bahut lamba hai.", 413);
  try { const v = JSON.parse(text); if (v && typeof v === "object" && !Array.isArray(v)) return v; } catch {}
  throw new Refused("Request samajh nahi aayi.");
}
export function fileId(v: unknown): number {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 1) throw new Refused("Yeh file nahi mili.", 404);
  return n;
}

/** Wraps a route: sends JSON, and hides internal errors from the browser. */
export function route(fn: (req: Request) => Promise<unknown>) {
  return async (req: Request) => {
    try { return Response.json(await fn(req) ?? { ok: true }, { headers: { "Cache-Control": "no-store" } }); }
    catch (e) {
      if (e instanceof Refused) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: "Office ka server so gaya. Thodi der mein phir try karo." }, { status: 500 });
    }
  };
}
