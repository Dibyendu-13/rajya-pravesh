import { rivalry } from "@/lib/rivalry";
import { playerId, readBody, Refused, route, rpc } from "@/lib/server";
export const POST = route(async req => {
  const p = await playerId(req), { side } = await readBody(req), r = rivalry();
  if (side !== r.a && side !== r.b) throw new Refused("Aaj ki takraar badal gayi. Page refresh karo.");
  await rpc("rp_side", { p, p_side: side });
});
