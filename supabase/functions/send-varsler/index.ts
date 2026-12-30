// Kjøres hvert minutt. Finner manglende svar og sender push-varsler via Expo.
import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req) => {
  const secret = req.headers.get("x-cron-secret");
  if (!secret) return new Response("nei", { status: 401 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const check = await db.rpc("server_check_secret", { p_secret: secret });
  if (check.error) return new Response("feil", { status: 500 });
  if (check.data !== true) return new Response("nei", { status: 401 });

  const tick = await db.rpc("server_tick");
  if (tick.error) console.error("tick", tick.error); // send likevel det som ligger i kø
  const { data: rows, error } = await db.rpc("server_claim");
  if (error) return new Response(error.message, { status: 500 });

  const sent = new Set<number>();
  for (let i = 0; i < (rows ?? []).length; i += 100) {
    const batch = rows!.slice(i, i + 100);
    try {
      const res = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(batch.map((r: any) => ({
          to: r.token, title: r.title, body: r.body, sound: "default", priority: "high", channelId: "varsler",
        }))),
      });
      if (!res.ok) { console.error("expo", res.status); continue; } // prøves igjen neste minutt
      const { data } = await res.json();
      for (let j = 0; j < batch.length; j++) {
        if (data?.[j]?.status === "ok") sent.add(batch[j].id);
        else if (data?.[j]?.details?.error === "DeviceNotRegistered") await db.rpc("server_drop_token", { p_token: batch[j].token });
        else console.error("push", data?.[j]);
      }
    } catch (e) { console.error(e); }
  }
  if (sent.size) await db.rpc("server_sent", { p_ids: [...sent] });
  return Response.json({ sent: sent.size, tickOk: !tick.error });
});
