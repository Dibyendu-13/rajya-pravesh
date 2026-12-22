import { rpc } from "@/lib/server";
import type { World } from "@/lib/types";
export const dynamic = "force-dynamic";

// One database read is shared by everyone for 15 seconds.
let cache: { at: number; data: Promise<World> } | undefined;
export async function GET() {
  if (!cache || Date.now() - cache.at > 15_000) cache = { at: Date.now(), data: rpc<World>("rp_world") };
  const mine = cache;
  try { return Response.json(await mine.data, { headers: { "Cache-Control": "public, max-age=10, s-maxage=15, stale-while-revalidate=30" } }); }
  catch (e) { if (cache === mine) cache = undefined; console.error(e); return Response.json({ error: "Khabar nahi aayi." }, { status: 500 }); }
}
