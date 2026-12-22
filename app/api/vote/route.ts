import { STAMPS } from "@/lib/data";
import { connection, fileId, playerId, readBody, Refused, route, rpc } from "@/lib/server";
export const POST = route(async req => {
  const p = await playerId(req), { id, yes, stamp } = await readBody(req);
  if (typeof yes !== "boolean" || !Number.isInteger(stamp) || !STAMPS[yes ? "yes" : "no"][stamp as number]) throw new Refused("Yeh stamp office mein nahi hai.");
  return rpc("rp_vote", { p, pid: fileId(id), p_yes: yes, p_stamp: stamp, p_net: connection(req) });
});
