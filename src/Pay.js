// Vises bare til pårørende. Den som bor alene, ser aldri noe om penger.
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Scene from './Scene';
import { buy, products, restore, SKU } from './shop';
import { Btn, C, Err, H, Link, T } from './ui';

export const PRIVACY = 'https://altbra.netlify.app/personvern'; export const TERMS = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
export const FAIL = { butikk: 'Kjøpet gikk ikke gjennom. Du er ikke trukket. Prøv igjen.', ikke_bekreftet: 'Vi fikk ikke bekreftet kjøpet ennå. Åpne appen igjen om litt, så ordner det seg.' };

// Felles for alle kjøp: henter prisene fra Apple og holder styr på hva som skjer.
export function useStore(refresh) {
  const [p, setP] = useState(null); const [err, setErr] = useState(null); const [busy, setBusy] = useState(null);
  const load = async () => { setErr(null); try { setP(await products()); } catch { setErr('Fikk ikke kontakt med App Store. Sjekk nettet og prøv igjen.'); } };
  useEffect(() => { load(); }, []);
  const go = async (what, fn) => { setErr(null); setBusy(what); try { await fn(); } catch (e) { setErr(FAIL[e?.message] ?? FAIL.butikk); } setBusy(null); };
  return { p, err, busy, load,
    buy: (sku) => go(sku, async () => { const r = await buy(sku); if (r === 'venter') setErr('Kjøpet venter på godkjenning. Vi starter så snart det er klart.'); if (r === 'ok') await refresh(); }),
    restore: () => go('gjenopprett', async () => { if (await restore()) await refresh(); else setErr('Vi fant ingen kjøp på denne Apple-kontoen.'); }) };
}
const Small = ({ label, onPress }) => <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}><T size={16} style={{ textDecorationLine: 'underline' }}>{label}</T></Pressable>;
export const Legal = ({ s }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 10 }}>
  <Small label="Gjenopprett kjøp" onPress={s.restore} /><Small label="Vilkår" onPress={() => Linking.openURL(TERMS)} /><Small label="Personvern" onPress={() => Linking.openURL(PRIVACY)} /></View>;

export default function Pay({ name, mode, stops, refresh, onLater }) {
  const i = useSafeAreaInsets(); const s = useStore(refresh); const { p } = s; const trial = mode !== 'slutt' && p?.trial; // Apple avgjør om kontoen har prøvetid igjen
  const [title, text] = { start: [`Alt er klart for ${name}`, null], av: [`Varslene om ${name} er stoppet`, `Dere får ikke beskjed hvis ${name} ikke svarer. Alt annet er lagret.`], slutt: ['Abonnementet er avsluttet', `Varslene om ${name} stopper ${stops}.`] }[mode];
  return <ScrollView bounces={false} style={{ backgroundColor: C.sky }} contentContainerStyle={{ flexGrow: 1, paddingBottom: i.bottom + 16 }}>
    <View style={{ backgroundColor: mode === 'start' ? C.sun : C.alarm, paddingTop: i.top + 24 }}>
      <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 24 }}><H size={42} center>{title}</H></View>
      <Scene answered={mode === 'start'} hill={mode === 'start' ? undefined : '#F0843C'} /></View>
    <View style={{ flexGrow: 1, justifyContent: 'space-between', gap: 18, paddingHorizontal: 20, paddingTop: 2, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <View style={{ gap: 10 }}>
        {text ? <T center size={20}>{text}</T> : null}
        {p?.month ? <>{trial ? <T bold center size={28}>Prøv gratis i 14 dager</T> : null}
          <T center bold={!trial} size={trial ? 21 : 26}>{trial ? 'Deretter ' : ''}{p.month} i måneden{'\n'}for hele familien</T></> : null}
        <Err>{s.err}</Err>
      </View>
      <View style={{ gap: 6 }}>
        {p?.month ? <><Btn big kind="dark" busy={s.busy === SKU.month} disabled={!!s.busy} label={trial ? 'Start gratis' : 'Start igjen'} onPress={() => s.buy(SKU.month)} />
          <T center size={16} color={C.soft} style={{ marginTop: 6 }}>{trial ? `Du betaler ingenting i dag. Vi sier fra før prøvetiden er over. Etter det fornyes abonnementet til du sier opp i App Store.` : 'Fornyes hver måned til du sier opp i App Store.'}</T>
          {p.year ? <View style={{ alignItems: 'center' }}><Link label={`Eller ${p.year} i året`} onPress={() => { if (!s.busy) s.buy(SKU.year); }} /></View> : null}</>
          : <Btn big kind="dark" busy={!s.err && !p} label="Prøv igjen" onPress={s.load} />}
        {onLater ? <View style={{ alignItems: 'center' }}><Small label="Ikke nå" onPress={onLater} /></View> : null}
        <Legal s={s} /></View>
    </View>
  </ScrollView>;
}
