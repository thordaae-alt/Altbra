import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { makeSession } from '../src/session.mjs';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function setup() {
  const mem = new Map(); const w = { net: true, made: 0, refreshed: 0, bg: false, mem };
  const sess = (id, n) => ({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 })}.x`, refresh_token: `r-${id}-${n}`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id, aud: 'authenticated' } });
  const fetchFake = async (u) => {
    await new Promise((r) => setTimeout(r, 5));
    if (!w.net && String(u).includes('/token')) throw new TypeError('Network request failed');
    const body = String(u).includes('/signup') ? sess(`bruker${++w.made}`, 0) : sess('bruker1', ++w.refreshed);
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  w.start = () => { // som når appen åpnes på nytt
    const db = createClient('http://x.test', 'k', { auth: { storage: { getItem: async (k) => mem.get(k) ?? null, setItem: async (k, v) => { mem.set(k, v); }, removeItem: async (k) => { mem.delete(k); } }, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: fetchFake } });
    w.session = makeSession(db.auth, () => w.bg); w.id = async () => (await db.auth.getSession()).data.session?.user.id;
  };
  w.expire = () => { for (const [k, v] of mem) { const s = JSON.parse(v); s.expires_at = 1; mem.set(k, JSON.stringify(s)); } };
  w.start(); return w;
}
test('uten nett når innloggingen skal fornyes, beholdes den samme brukeren', { timeout: 120000 }, async () => {
  const w = setup(); await w.session(); assert.equal(await w.id(), 'bruker1');
  w.expire(); w.net = false; w.start();
  // Fornyelsen gir opp, og nettet er tilbake i samme øyeblikk. Slik mistet en telefon koblingen 1. januar 2027.
  const r = await Promise.allSettled([w.session(), w.session(), w.session()]);
  assert.equal(w.made, 1, 'ingen ny bruker'); assert.ok(r.every((x) => x.status === 'rejected')); w.net = true;
  w.start(); await w.session(); assert.equal(await w.id(), 'bruker1'); assert.equal(w.made, 1);
});
test('mange kall samtidig første gang gir én bruker', async () => { const w = setup(); await Promise.all([1, 2, 3, 4].map(() => w.session())); assert.equal(w.made, 1); });
test('lager aldri bruker i bakgrunnen', async () => { const w = setup(); w.bg = true; await assert.rejects(w.session()); assert.equal(w.made, 0); w.bg = false; await w.session(); assert.equal(w.made, 1); });
