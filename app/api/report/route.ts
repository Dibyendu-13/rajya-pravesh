import { connection, fileId, playerId, readBody, route, rpc } from "@/lib/server";
export const POST = route(async req => {
  const p = await playerId(req), { id } = await readBody(req);
  await rpc("rp_report", { p, pid: fileId(id), p_net: connection(req) });
});
