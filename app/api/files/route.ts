import { connection, playerId, route, rpc } from "@/lib/server";
export const GET = route(async req => rpc("rp_files", { p: await playerId(req), n: 10, p_net: connection(req) }));
