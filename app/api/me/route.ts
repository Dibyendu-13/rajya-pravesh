import { playerId, route, rpc } from "@/lib/server";
export const GET = route(async req => rpc("rp_me", { p: await playerId(req) }));
