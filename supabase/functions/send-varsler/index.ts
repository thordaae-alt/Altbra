// Alt bra? Kjøres hvert minutt. Finner manglende svar og sender push-varsler rett til Apple (APNs).
// Hemmeligheter i Supabase-prosjektet Altbra: APNS_KEY_ID, APNS_TEAM_ID, APNS_KEY (innholdet i .p8-filen), ELKS_USER, ELKS_PASS.
import { createClient } from "npm:@supabase/supabase-js@2";

const BUNDLE_ID = "no.altbra.app";
const b64url = (b: ArrayBuffer | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  let s = ""; for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
let jwt: { t: string; until: number } | null = null;
async function appleToken(): Promise<string | null> {
  const kid = Deno.env.get("APNS_KEY_ID")?.trim(), team = Deno.env.get("APNS_TEAM_ID")?.trim(), pem = Deno.env.get("APNS_KEY");
  if (!kid || !team || !pem) return null;
  if (jwt && jwt.until > Date.now()) return jwt.t;
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\\n|\s+/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const data = b64url(JSON.stringify({ alg: "ES256", kid })) + "." + b64url(JSON.stringify({ iss: team, iat: Math.floor(Date.now() / 1000) }));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(data));
  jwt = { t: data + "." + b64url(sig), until: Date.now() + 40 * 60000 };
  return jwt.t;
}

Deno.serve(async (req) => {
  const secret = req.headers.get("x-cron-secret");
  if (!secret) return new Response("nei", { status: 401 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const check = await db.rpc("server_check_secret", { p_secret: secret });
  if (check.error) return new Response("feil", { status: 500 });
  if (check.data !== true) return new Response("nei", { status: 401 });

  const tick = await db.rpc("server_tick");
  if (tick.error) console.error("tick", tick.error); // send likevel det som ligger i kø

  // SMS og push sendes hver for seg, så den ene virker selv om den andre feiler.
  const [push, sms, stille] = await Promise.all([sendPush(db), sendSms(db), sendNudges(db)]);
  return Response.json({ tickOk: !tick.error, push, sms, stille });
});

async function sendSms(db: any) {
  const user = Deno.env.get("ELKS_USER")?.trim(), pass = Deno.env.get("ELKS_PASS")?.trim();
  if (!user || !pass) return "mangler nøkkel";
  const { data: rows, error } = await db.rpc("server_claim_sms");
  if (error) { console.error("sms-kø", error); return "feil"; }
  const sent: number[] = [];
  for (const r of rows ?? []) {
    try {
      const res = await fetch("https://api.46elks.com/a1/sms", {
        method: "POST", headers: { Authorization: "Basic " + btoa(`${user}:${pass}`) },
        body: new URLSearchParams({ from: "Altbra", to: r.phone, message: r.body }),
      });
      if (res.ok) { await res.body?.cancel(); sent.push(r.id); } else console.error("46elks", res.status, await res.text());
    } catch (e) { console.error("46elks", e); }
  }
  if (sent.length) await db.rpc("server_sms_sent", { p_ids: sent });
  return sent.length;
}

async function sendPush(db: any) {
  let token: string | null = null;
  try { token = await appleToken(); } catch (e) { console.error("APNS_KEY kan ikke leses", e); }
  // Uten nøkkel hentes ikke køen, så ingen sendeforsøk brukes opp.
  if (!token) return "mangler nøkkel";

  const { data: rows, error } = await db.rpc("server_claim");
  if (error) { console.error("push-kø", error); return "feil"; }
  const sent = new Set<number>();
  await Promise.all((rows ?? []).map(async (r: any) => {
    try {
      const res = await fetch(`https://api.push.apple.com/3/device/${r.token}`, {
        method: "POST",
        headers: { authorization: `bearer ${token}`, "apns-topic": BUNDLE_ID, "apns-push-type": "alert", "apns-priority": "10", "apns-expiration": String(Math.floor(Date.now() / 1000) + 7200) },
        body: JSON.stringify({ aps: { alert: { title: r.title, body: r.body }, sound: "default" } }),
      });
      if (res.ok) { await res.body?.cancel(); sent.add(r.id); return; }
      const reason = (await res.json().catch(() => ({}))).reason;
      console.error("apns", res.status, reason);
      if (res.status === 410 || reason === "BadDeviceToken" || reason === "Unregistered") await db.rpc("server_drop_token", { p_token: r.token });
      if (reason === "ExpiredProviderToken" || reason === "InvalidProviderToken") jwt = null;
    } catch (e) { console.error(e); } // prøves igjen om et minutt
  }));
  if (sent.size) await db.rpc("server_sent", { p_ids: [...sent] });
  return sent.size;
}

// Stille signal: ber telefonen til den som bor alene om å hente nye tider og navn. Ingen lyd, ingenting vises.
async function sendNudges(db: any) {
  let token: string | null = null;
  try { token = await appleToken(); } catch { /* meldt fra om i sendPush */ }
  if (!token) return "mangler nøkkel";
  const { data: rows, error } = await db.rpc("server_claim_nudges");
  if (error) { console.error("stille", error); return "feil"; }
  await Promise.all((rows ?? []).map(async (r: any) => {
    try {
      const res = await fetch(`https://api.push.apple.com/3/device/${r.token}`, {
        method: "POST",
        headers: { authorization: `bearer ${token}`, "apns-topic": BUNDLE_ID, "apns-push-type": "background", "apns-priority": "5", "apns-expiration": String(Math.floor(Date.now() / 1000) + 86400) },
        body: JSON.stringify({ aps: { "content-available": 1 } }),
      });
      if (res.ok) { await res.body?.cancel(); return; }
      const reason = (await res.json().catch(() => ({}))).reason;
      console.error("apns stille", res.status, reason);
      if (res.status === 410 || reason === "BadDeviceToken" || reason === "Unregistered") await db.rpc("server_drop_token", { p_token: r.token });
    } catch (e) { console.error(e); } // går det ikke, hentes endringen neste gang appen åpnes
  }));
  return (rows ?? []).length;
}
