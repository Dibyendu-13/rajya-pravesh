// Cloudflare Turnstile. Runs once, when a new player is created, and stays invisible for most people.
// Off until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set. Supabase checks the answer, so also turn it on there.
type Turnstile = { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void };
const KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
let script: Promise<Turnstile> | undefined;

function load(): Promise<Turnstile> {
  return script ??= new Promise<Turnstile>((ok, no) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; s.async = true;
    s.onload = () => ok((window as unknown as { turnstile: Turnstile }).turnstile);
    s.onerror = () => { script = undefined; s.remove(); no(new Error("Insaan-check load nahi hua. Ad blocker band karke phir try karo.")); };
    document.head.append(s);
  });
}

export async function captcha(): Promise<string | undefined> {
  if (!KEY) return undefined;
  const t = await load(), box = document.createElement("div");
  box.className = "captcha"; document.body.append(box);
  let id: string | undefined;
  try {
    return await new Promise<string>((ok, no) => {
      const fail = () => no(new Error("Insaan-check poora nahi hua. Phir try karo."));
      id = t.render(box, { sitekey: KEY, appearance: "interaction-only", callback: ok, "error-callback": () => { fail(); return true; }, "timeout-callback": fail, "expired-callback": fail });
    });
  } finally { if (id) t.remove(id); box.remove(); }
}
