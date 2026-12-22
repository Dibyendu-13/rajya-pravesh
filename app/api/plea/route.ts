import { isState, STATES } from "@/lib/data";
import { blocked, norm, score } from "@/lib/score";
import { connection, fileId, playerId, readBody, Refused, route, rpc } from "@/lib/server";
import type { Me, Plea, PleaFile } from "@/lib/types";

export const GET = route(async req => {
  const p = await playerId(req), file = await rpc<PleaFile | null>("rp_file", { p, pid: fileId(new URL(req.url).searchParams.get("id")) });
  if (!file) throw new Refused("Yeh file nahi mili.", 404);
  return file;
});

export const POST = route(async req => {
  const p = await playerId(req), { state, body, hot } = await readBody(req);
  if (!isState(state)) throw new Refused("List se rajya chuno.");
  const text = typeof body === "string" ? body.normalize("NFC").replace(/\s+/g, " ").trim() : "";
  if (!norm(text).trim()) throw new Refused("File khaali hai. Ek wajah toh likho.");
  if ([...text].length > 100) throw new Refused("100 letters se zyada nahi.");
  const bad = blocked(text);
  if (bad) throw new Refused(bad);
  const me = await rpc<Me>("rp_me", { p });
  const repeated = me.files.some(f => norm(f.body) === norm(text));
  const made = await rpc<Plea>("rp_submit", { p, p_state: state, p_question: hot === true ? STATES[state].hot : STATES[state].q, p_body: text, p_score: score(text, state, repeated), p_net: connection(req) });
  return { id: made.id };
});
