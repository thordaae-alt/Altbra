import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { createDemo } from './demo';

const WEB_DEMO = process.env.EXPO_PUBLIC_DEMO === '1';
export let DEMO = WEB_DEMO; // også på mens noen ser på «Se hvordan appen virker» i den vanlige appen
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;
// Sperre: appen nekter å starte mot noe annet enn Supabase-prosjektet Altbra.
const ALTBRA_URL = 'https://scnizxmjlcqhovzrocis.supabase.co';
export const CONFIGURED = WEB_DEMO || (url === ALTBRA_URL && !!key);

export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' });

const times = (t) => ({ p_morning: t.morning.replace('.', ':'), p_deadline: t.deadline.replace('.', ':'), p_alert: t.alert.replace('.', ':') });

function createLive() {
  const db = createClient(url, key, {
    auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    global: { fetch: (u, o = {}) => {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), 10000);
      return fetch(u, { ...o, signal: c.signal }).finally(() => clearTimeout(t));
    } },
  });
  // Ingen passord: telefonen får sin egen anonyme bruker første gang.
  let signing = null;
  const session = async () => {
    const { data } = await db.auth.getSession();
    if (data.session) return;
    signing ??= db.auth.signInAnonymously().finally(() => { signing = null; });
    const { error } = await signing;
    if (error) throw error;
  };
  // Hvem det gjelder når man følger flere. Databasen sjekker at man faktisk er pårørende til den personen.
  let circle = null;
  const call = async (fn, args) => {
    await session();
    const q = db.rpc(fn, args); if (circle) q.setHeader('x-circle', circle);
    const { data, error } = await q;
    if (error) throw error;
    return data;
  };
  return {
    today,
    setCircle: (id) => { circle = id; },
    circle: () => circle,
    getState: () => call('get_state'),
    uid: async () => { await session(); return (await db.auth.getSession()).data.session.user.id; },
    // Sender Apples signerte kvitteringer til serveren, som kontrollerer dem.
    sendPurchases: async (jws) => { await session(); const { data, error } = await db.functions.invoke('betaling', { body: { jws } }); if (error) throw error; return data; },
    createCircle: async (f) => { circle = await call('create_circle', { p_my_name: f.me, p_own_name: f.own, p_senior_name: f.senior, p_greet_label: !!f.greetLabel, ...times(f.times), p_senior_phone: f.phone, p_neighbour_name: f.nName, p_neighbour_phone: f.nPhone }); return 'ok'; },
    createCode: (role) => call('create_code', { p_role: role }),
    join: async (code, name, consent) => {
      const r = await call('join_with_code', { p_code: code, p_name: name, p_consent: consent });
      if (r === 'ok' && !consent) { const s = await call('get_state').catch(() => null); circle = s?.people?.at(-1)?.id ?? circle; }
      return r;
    },
    checkIn: (day, battery) => call('check_in', { p_day: day, p_battery: battery }),
    undo: () => call('undo_check_in'),
    heartbeat: (battery) => call('heartbeat', { p_battery: battery }),
    syncTimes: () => call('sync_times'),
    requestCall: () => call('request_call'),
    takeAlert: () => call('take_alert'),
    setTimes: (t) => call('set_times', times(t)),
    setNames: (own, label, greet) => call('set_names', { p_own_name: own, p_senior_name: label, p_greet_label: greet }),
    setPhones: (senior, nName, nPhone) => call('set_phones', { p_senior_phone: senior, p_neighbour_name: nName, p_neighbour_phone: nPhone }),
    setCallButton: (on) => call('set_call_button', { p_on: on }),
    addSms: (name, phone) => call('add_sms_contact', { p_name: name, p_phone: phone }),
    removeSms: (id) => call('remove_sms_contact', { p_id: id }),
    setPause: (from, until) => call('set_pause', { p_from: from, p_until: until }),
    sendGreeting: (t) => call('send_greeting', { p_text: t }),
    savePushToken: (t) => call('save_push_token', { p_token: t }),
    leave: () => call('leave_circle'),
  };
}
const live = WEB_DEMO ? null : CONFIGURED ? createLive() : null;
export let api = WEB_DEMO ? createDemo() : live;
// Prøveversjonen ligger bare i minnet og snakker aldri med serveren.
export function setDemo(on) { if (WEB_DEMO) return; DEMO = on; api = on ? createDemo() : live; }
export const canLeaveDemo = !WEB_DEMO;
