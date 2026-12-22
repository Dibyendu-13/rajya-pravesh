import { fileId, playerId, readBody, Refused, route, rpc } from "@/lib/server";
export const POST = route(async req => {
  const p = await playerId(req), { id, card } = await readBody(req);
  if (card !== "sifarish" && card !== "chai" && card !== "mummy") throw new Refused("Aisa koi card nahi hai.");
  await rpc("rp_card", { p, pid: fileId(id), card });
});
