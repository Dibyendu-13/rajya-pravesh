import { readBody, Refused, route, rpc } from "@/lib/server";
// "I'm here", sent every 30 seconds by each open browser. Replies with how many are online.
export const POST = route(async req => {
  const { id } = await readBody(req);
  if (typeof id !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new Refused("Galat id.");
  return { online: await rpc<number>("rp_here", { v: id }) };
});
