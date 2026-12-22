import { isState } from "@/lib/data";
import { playerId, readBody, Refused, route, rpc } from "@/lib/server";
export const POST = route(async req => {
  const p = await playerId(req), { home } = await readBody(req);
  if (!isState(home)) throw new Refused("List se state chuno.");
  await rpc("rp_set_profile", { p, p_home: home, p_nick: null });
});
