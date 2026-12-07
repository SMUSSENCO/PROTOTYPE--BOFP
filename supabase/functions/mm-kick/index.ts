// Wakes the market maker right after a trade: the trade trigger calls this URL (pg_net),
// and this calls public.mm_kick() with the service key, which re-quotes the queued stocks.
// No JWT check on purpose: the call only processes the queue the database itself filled; it takes no input.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async () => {
  const t0 = Date.now();
  // the bot answers 0.5 s after the trade: the bought volume leaves the book first, then the new orders appear
  await new Promise((r) => setTimeout(r, 550));
  const r = await fetch(`${url}/rest/v1/rpc/mm_kick`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: "{}",
  });
  const body = await r.text();
  return new Response(JSON.stringify({ status: r.status, processed: body, ms: Date.now() - t0 }), {
    status: r.ok ? 200 : 502,
    headers: { "Content-Type": "application/json" },
  });
});
