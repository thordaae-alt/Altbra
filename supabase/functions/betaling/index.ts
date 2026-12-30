// Tar imot kjøp fra to steder: appen (med brukerens innlogging) og Apple (når noe fornyes, sies opp eller refunderes).
// Ingenting lagres før Apples signatur er kontrollert.
import { createClient } from "npm:@supabase/supabase-js@2";
import { BUNDLE, purchase, verify } from "./apple.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const save = async (p: unknown, user: string | null) => { const { error } = await db.rpc("server_save_purchase", { p, p_user: user }); if (error) throw new Error("lagring: " + error.message); };

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("nei", { status: 405 });
  let body: any; try { body = await req.json(); } catch { return new Response("ugyldig", { status: 400 }); }

  if (body?.signedPayload) {
    let n: any; try { n = await verify(body.signedPayload); if (n.data && n.data.bundleId !== BUNDLE) throw new Error("feil app"); } catch (e) { console.error("apple", String(e)); return new Response("nei", { status: 401 }); }
    if (!n.data?.signedTransactionInfo) return Response.json({ ok: true }); // for eksempel Apples testmelding
    let p: any;
    try { p = purchase(await verify(n.data.signedTransactionInfo), n.data.signedRenewalInfo ? await verify(n.data.signedRenewalInfo) : undefined); }
    catch (e) { console.error("innhold", n.notificationType, String(e)); return new Response("nei", { status: 400 }); }
    try { await save({ ...p, signed: new Date(n.signedDate).toISOString() }, null); } catch (e) { console.error(String(e)); return new Response("feil", { status: 500 }); } // Apple prøver igjen
    return Response.json({ ok: true });
  }

  const jwt = req.headers.get("authorization")?.replace(/^Bearer /i, "");
  const { data } = jwt ? await db.auth.getUser(jwt) : { data: null as any };
  if (!data?.user) return new Response("nei", { status: 401 });
  if (!Array.isArray(body?.jws) || body.jws.length > 20) return new Response("ugyldig", { status: 400 });
  let saved = 0;
  for (const j of body.jws) {
    let p: any; try { p = purchase(await verify(j)); } catch (e) { console.error("kjøp", String(e)); continue; }
    try { await save(p, data.user.id); saved++; } catch (e) { console.error(String(e)); return new Response("feil", { status: 500 }); }
  }
  return Response.json({ saved });
});
