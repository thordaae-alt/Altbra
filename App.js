import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from '@expo-google-fonts/schibsted-grotesk/useFonts';
import { SchibstedGrotesk_400Regular } from '@expo-google-fonts/schibsted-grotesk/400Regular';
import { SchibstedGrotesk_700Bold } from '@expo-google-fonts/schibsted-grotesk/700Bold';
import { api, canLeaveDemo, CONFIGURED, DEMO, setDemo } from './src/api';
import { sync } from './src/shop';
import { battery, onQuickAnswer, planReminders, setupNotifications } from './src/phone';
import Start from './src/Start';
import Senior from './src/Senior';
import Family from './src/Family';
import { Btn, C, H, Screen, T } from './src/ui';

const clock = () => new Date().toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');
const store = {
  get: async (k) => { if (DEMO) return null; try { return JSON.parse(await AsyncStorage.getItem(k)); } catch { return null; } },
  set: async (k, v) => { if (!DEMO) await AsyncStorage.setItem(k, JSON.stringify(v)); },
};

function Main() {
  const [st, setSt] = useState(undefined);
  const [pending, setPending] = useState(null); // dagen et svar gjelder, til serveren har bekreftet det
  const [stale, setStale] = useState(null); const [notifOk, setNotifOk] = useState(true);
  const lastOk = useRef(null); const pend = useRef(null); const busy = useRef(false); const asked = useRef(null);
  const markPending = async (d) => { pend.current = d; setPending(d); await store.set('pending', d); };

  const refresh = useCallback(async () => {
    if (busy.current) return; busy.current = true;
    try {
      const level = await battery();
      if (pend.current) {
        if (pend.current !== api.today()) await markPending(null);
        else {
          // «ikke_tilgang» betyr at familien har slettet koblingen. Da hjelper det ikke å prøve igjen.
          const r = await api.checkIn(pend.current, level).catch((e) => { if (e?.message === 'ikke_tilgang') return 'feil_dag'; throw e; });
          if (r === 'ok' || r === 'feil_dag') await markPending(null);
        }
      }
      let s = await api.getState();
      // Hent nye tidspunkter fra familien før påminnelsene planlegges.
      // I bakgrunnen (stille signal) skal det ikke telle som at appen er brukt.
      const bg = AppState.currentState === 'background';
      if (s.role === 'senior' && s.timesPending) s = await api.syncTimes();
      setSt(s); setStale(null); lastOk.current = clock(); await store.set('state', s);
      if (s.role === 'senior' && !bg) api.heartbeat(level).catch(() => {});
      if (s.role) {
        if (!bg && asked.current !== s.role) { asked.current = s.role; setupNotifications(s.role === 'family' ? 'viktig' : 'tillegg').then(setNotifOk).catch(() => { asked.current = null; setNotifOk(false); }); }
        planReminders(s, level);
        if (s.role === 'family' && s.pay?.on) sync(refresh);
      }
    } catch {
      const c = await store.get('state');
      setSt((x) => {
        const y = x ?? c; if (!y) return y === undefined ? null : y;
        // Gårsdagens «alt bra» skal aldri vises som dagens.
        return y.role && y.day !== api.today() ? { ...y, day: api.today(), status: 'venter', checkedAt: null, canUndo: false } : y;
      });
      setStale(lastOk.current ?? 'nei');
    } finally { busy.current = false; }
  }, []);

  useEffect(() => {
    (async () => { const p = await store.get('pending');
      // Et svar rett fra varselet kan ha kommet først. Det skal aldri overskrives.
      if (!pend.current) { pend.current = p; setPending(p); } refresh(); })();
    const t = setInterval(refresh, 20000);
    const a = AppState.addEventListener('change', (x) => { if (x === 'active') { asked.current = null; refresh(); } });
    return () => { clearInterval(t); a.remove(); };
  }, [refresh]);

  // Bytter hvem man ser på, og venter til riktig person er hentet.
  const settle = async () => { while (busy.current) await new Promise((r) => setTimeout(r, 50)); await refresh(); };
  const select = async (id) => { api.setCircle(id); await settle(); };
  // Inn og ut av prøveversjonen. Ingenting derfra blir lagret eller sendt.
  const tryIt = async (on) => { while (busy.current) await new Promise((r) => setTimeout(r, 50)); setDemo(on); asked.current = null; pend.current = null; setPending(null); setStale(null); setNotifOk(true); setSt(undefined); await settle(); };
  const check = async () => { await markPending(api.today()); await settle(); };
  const undo = async () => { try { await api.undo(); } catch {} refresh(); };
  const [sending, setSending] = useState(false);
  const answer = useRef(null);
  const onCheck = async () => { setSending(true); try { await check(); if (!pend.current) AccessibilityInfo.announceForAccessibility('Takk. Svaret er sendt.'); } finally { setSending(false); } };

  answer.current = onCheck;
  useEffect(() => onQuickAnswer(async () => { const c = await store.get('state'); if (c?.role === 'senior') answer.current(); }), []);

  if (st === undefined || sending) return <View style={{ flex: 1, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center', gap: 16 }}><ActivityIndicator size="large" color={C.ink} /><T bold size={24}>{sending ? 'Sender svaret' : 'Alt bra?'}</T></View>;
  if (st === null) return <Screen><H>Får ikke kontakt</H><T size={21}>Sjekk at telefonen har nett, og prøv igjen.</T><Btn big kind="sun" label="Prøv igjen" onPress={refresh} /></Screen>;
  const page = <View key={DEMO ? 'prøve' : 'ekte'} style={{ flex: 1 }}>{!st.role ? <Start onDone={refresh} onTry={DEMO ? null : () => tryIt(true)} />
    : st.role === 'senior' ? <Senior st={st} pending={pending} onCheck={onCheck} onUndo={undo} onLeft={refresh} notifOk={notifOk} />
      : <Family st={st} stale={stale} refresh={refresh} settle={settle} select={select} notifOk={notifOk} />}</View>;
  return DEMO ? <Demo s={api.demo} refresh={refresh} leave={canLeaveDemo ? () => tryIt(false) : null}>{page}</Demo> : page;
}
function Demo({ s, refresh, leave, children }) {
  const inset = useSafeAreaInsets();
  if (globalThis.REN) { globalThis.sett = (o) => { Object.assign(s, o); refresh(); }; return children; } // bare for skjermbildene til App Store
  const pick = (k, v) => () => { s[k] = v; if (k === 'now') { s.at = null; s.handled = null; } refresh(); };
  const B = ({ on, l, onPress }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress} style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.sun : C.white }}><T bold size={15} maxFontSizeMultiplier={1.2}>{l}</T></Pressable>;
  return <View style={{ flex: 1 }}><View style={{ backgroundColor: '#5B6B72', padding: 8, paddingTop: inset.top + 8, gap: 6 }}>
    {leave ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><T bold size={17} color={C.white} style={{ flex: 1 }}>Prøveversjon</T><View style={{ width: 110, flexDirection: 'row' }}><B l="Avslutt" onPress={leave} /></View></View> : null}
    <View style={{ flexDirection: 'row', gap: 6 }}>{[['senior', 'Mammas mobil'], ['family', 'Din mobil']].map(([v, l]) => <B key={v} on={s.role === v} l={l} onPress={pick('role', v)} />)}</View>
    <View style={{ flexDirection: 'row', gap: 6 }}>{['08.12', '10.05', '10.31'].map((t) => <B key={t} on={s.now === t} l={`Kl. ${t}`} onPress={pick('now', t)} />)}</View>
  </View><SafeAreaInsetsContext.Provider value={{ ...inset, top: 0 }}>{children}</SafeAreaInsetsContext.Provider></View>;
}
export default function App() {
  const [ok] = useFonts({ SchibstedGrotesk_400Regular, SchibstedGrotesk_700Bold });
  if (!ok) return null;
  return <SafeAreaProvider><StatusBar style="dark" />{CONFIGURED ? <Main /> : <Screen><H>Appen mangler oppsett</H><T>Databaseadressen er ikke satt. Se LESMEG.</T></Screen>}</SafeAreaProvider>;
}
