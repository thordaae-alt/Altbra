import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { api, DEMO } from './api';
import NameChoice from './NameChoice';
import Overview from './Overview';
import Pay, { Legal, useStore } from './Pay';
import Scene from './Scene';
import Start from './Start';
import { manage, SKU } from './shop';
import Calendar, { longDate, plusDays } from './Calendar';
import { Btn, C, Card, Check, Err, Field, H, Link, Screen, T } from './ui';
import Page, { Group, Item, Line } from './Page';
import Times, { TimeIcon } from './Times';

const DAYS = ['sø', 'ma', 'ti', 'on', 'to', 'fr', 'lø'];
const Row = ({ a, b, last }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderColor: C.line }}><T size={18}>{a}</T><T bold size={18}>{b}</T></View>;

function Settings({ st, refresh, close, first, onAdd, onLeft }) {
  const [code, setCode] = useState(null); const [err, setErr] = useState(null); const [page, setPage] = useState(first ?? null);
  const [callBtn, setCallBtn] = useState(st.callButton); const [times, setTimes] = useState(st.times); const wait = useRef(null); const latest = useRef(null);
  // Lagres når man har sluttet å trykke, og alltid når siden lukkes.
  const save = () => { clearTimeout(wait.current); const t = latest.current; latest.current = null; return t ? act(() => api.setTimes(t)) : null; };
  const change = (t) => { setTimes(t); latest.current = t; clearTimeout(wait.current); wait.current = setTimeout(save, 1200); };
  const done = async () => { if (await save() !== false) close(); };
  const act = async (fn) => { setErr(null); try { await fn(); await refresh(); return true; } catch (e) { setErr(e?.code ? 'Det ble ikke lagret. Prøv igjen.' : 'Det ble ikke lagret. Sjekk nettet og prøv igjen.'); return false; } };
  const back = async () => { if (await save() !== false) { setErr(null); setPage(null); } };
  const short = (iso) => `${Number(iso.slice(8))}.${Number(iso.slice(5, 7))}.`;
  const name = st.seniorName;
  const pages = {
    tider: ['Tidspunkter', <><T>Velg tidene som passer dere.</T><Times name={name} value={times} onChange={change} />{st.timesPending ? <T size={17}>De nye tidene er lagret, og gjelder når {name} har svart i dag. Til da gjelder de gamle, så dere ikke får falsk alarm.</T> : null}</>],
    pause: [`Pause når ${name} er bortreist`, <Pause st={st} act={act} />],
    navn: ['Navn', <Names st={st} act={act} done={back} />],
    telefon: ['Telefonnumre', <Phones st={st} act={act} done={back} />],
    familie: ['Hvem får varsel?', <><View>{st.family.map((n, i) => <Item key={i} icon="navn" label={n} value={i === st.family.indexOf(st.me) ? 'Deg' : null} right={<View />} last={i === st.family.length - 1} />)}</View>
      {code ? <Card bg={C.sky}><T bold size={40} style={{ letterSpacing: 4 }}>{code.slice(0, 3)} {code.slice(3)}</T><T size={18}>Velg «Bli med i en familie som er i gang» på den andre telefonen. Koden gjelder i 15 minutter.</T></Card>
        : <Btn label="Legg til en i familien" onPress={() => act(async () => setCode(await api.createCode('family')))} />}</>],
    sms: ['SMS til søsken og naboer', <SmsContacts st={st} act={act} />],
    ny: [`Ny telefon til ${name}`, <NewPhone st={st} auto />],
    slutt: ['Vil du koble deg fra?', <><T>{st.family.length > 1 ? `Du får ikke lenger beskjed hvis ${name} ikke svarer. De andre fortsetter som før.` : `Du er den eneste som får varsel. Alt slettes, og ingen får beskjed hvis ${name} ikke svarer.`}</T>
      {st.pay?.mine ? <T>Du betaler abonnementet. Det stopper ikke av seg selv, så si det opp i App Store hvis du ikke skal bruke det mer.{st.family.length > 1 ? ' Da må en annen i familien ta over.' : ''}</T> : null}
      <Btn label="Ja, koble meg fra" onPress={() => act(async () => { await api.leave(); api.setCircle(null); onLeft(); })} /></>],
    abonnement: ['Abonnement', <Subscription st={st} refresh={refresh} />],
    flere: ['Følg flere', <><T>Har du for eksempel både mormor og farmor? Du kan følge begge.</T>
      <T>Hver av dem får sine egne tider og pårørende. Den ene siden av familien ser ikke den andre.</T>
      {st.pay?.on && st.pay.owner && !st.pay.flere ? <Unlock refresh={refresh} /> : <Btn kind="sun" label="Legg til en til" onPress={() => onAdd('familie')} />}<Btn label="Jeg har fått en kode av familien" onPress={() => onAdd('kode')} /></>],
  };
  if (page) return <Page key={page} title={pages[page][0]} back="Innstillinger" onBack={back} tone={page === 'slutt' ? C.alarm : C.sun}
    foot={page === 'slutt' ? <Btn big kind="dark" label="Nei, fortsett" onPress={back} /> : page === 'tider' ? <Btn big kind="dark" label="Ferdig" onPress={back} /> : null}>
    {err ? <Err>{err}</Err> : null}{pages[page][1]}</Page>;
  const pause = !st.pausedUntil ? 'Ingen pause' : st.pausedFrom === st.pausedUntil ? longDate(st.pausedFrom) : `${short(st.pausedFrom)} til ${short(st.pausedUntil)}`;
  const others = st.family.filter((n, i) => i !== st.family.indexOf(st.me)); const numbers = [st.seniorPhone && name, st.neighbourPhone && st.neighbourName].filter(Boolean);
  return <Page title="Innstillinger" back="Tilbake" onBack={done} band={<Day times={times} name={name} onPress={() => setPage('tider')} />}>
    {err ? <Err>{err}</Err> : null}
    <Group title={name}>
      <Item icon="pause" label="Pause" value={pause} onPress={() => setPage('pause')} />
      <Item icon="navn" label="Navn" value={name === st.ownName ? name : `${st.ownName}, dere sier ${name}`} onPress={() => setPage('navn')} />
      <Item icon="telefon" label="Telefonnumre" value={and(numbers) || 'Ikke lagt inn'} onPress={() => setPage('telefon')} />
      <Item icon="ny" label="Ny telefon" value={`Når ${name} har byttet telefon`} onPress={() => setPage('ny')} />
      <Item icon="ring" last label="«Kan noen ringe meg?»" value={`En ekstra knapp hos ${name}`} right={<Switch accessibilityLabel="Vis knappen Kan noen ringe meg" value={callBtn} trackColor={{ true: C.deep, false: '#6B828B' }} thumbColor={C.white} activeThumbColor={C.white}
        onValueChange={async (v) => { setCallBtn(v); if (!await act(() => api.setCallButton(v))) setCallBtn(!v); }} />} />
    </Group>
    <Group title="Familien">
      <Item icon="varsel" label="Hvem får varsel?" value={!others.length ? 'Bare du' : others.length < 3 ? `Du${others.length > 1 ? ', ' : ' og '}${and(others)}` : `Du og ${others.length} andre`} onPress={() => setPage('familie')} />
      {st.smsReady ? <Item icon="sms" label="SMS til andre" value={and(st.smsContacts.map((x) => x.name)) || 'Ingen lagt til'} onPress={() => setPage('sms')} /> : null}
      {st.pay?.on ? <Item icon="kort" label="Abonnement" value={payText(st.pay)} onPress={() => setPage('abonnement')} /> : null}
      <Item icon="flere" last label="Følg flere" value="Legg til for eksempel farmor" onPress={() => setPage('flere')} />
    </Group>
    <Link label="Koble meg fra" onPress={() => setPage('slutt')} />
  </Page>;
}
const date = (iso) => longDate(iso).replace(/^\S+ /, ''); // uten ukedag
const and = (a) => a.length > 1 ? `${a.slice(0, -1).join(', ')} og ${a.at(-1)}` : a[0] ?? '';
const payText = (p) => !p.covered ? 'Ikke startet' : p.ended ? 'Avsluttet' : p.until && p.trial ? `Gratis til ${date(p.until)}` : p.mine ? 'Du betaler for familien' : 'Betalt av en annen i familien';
// Dagen slik familien har satt den opp. Det viktigste i innstillingene, så det står øverst og viser tidene direkte.
const Day = ({ times, name, onPress }) => <Pressable accessibilityRole="button" accessibilityLabel={`Tidspunkter. Spørsmål klokken ${times.morning}, påminnelse klokken ${times.deadline}, varsel til dere klokken ${times.alert}. Trykk for å endre`} onPress={onPress} style={({ pressed }) => ({ paddingTop: 12, gap: 8, opacity: pressed ? 0.6 : 1 })}>
  <View style={{ flexDirection: 'row' }}>
    <View style={{ position: 'absolute', left: '16%', right: '16%', top: 19, height: 3, backgroundColor: C.ink }} />
    {[['morning', `${name} får spørsmålet`], ['deadline', 'Påminnelse'], ['alert', 'Dere får varsel']].map(([k, text]) => <View key={k} style={{ flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: 3 }}>
      <View style={{ borderRadius: 24, borderWidth: 3, borderColor: C.ink }}><TimeIcon k={k} bg={C.white} /></View>
      <T bold size={26} center maxFontSizeMultiplier={1.25}>{times[k]}</T><T size={16} center maxFontSizeMultiplier={1.3} style={{ lineHeight: 20 }}>{text}</T></View>)}</View>
  <T bold size={18} center style={{ textDecorationLine: 'underline', paddingVertical: 6 }}>Endre tidene</T></Pressable>;
function Unlock({ refresh }) {
  const s = useStore(refresh);
  return <View style={{ gap: 8 }}><Err>{s.err}</Err>
    {s.p?.flere ? <Btn kind="sun" busy={s.busy === SKU.flere} disabled={!!s.busy} label={`Lås opp for ${s.p.flere}`} onPress={() => s.buy(SKU.flere)} /> : <Btn busy={!s.err && !s.p} label="Prøv igjen" onPress={s.load} />}
    <T size={17} color={C.soft}>Du betaler én gang. Etterpå kan du følge opptil fire personer, og abonnementet dekker alle.</T><Legal s={s} /></View>;
}
function Subscription({ st, refresh }) {
  const s = useStore(refresh); const { mine, covered, ended, until, trial, renews, yearly, stops } = st.pay;
  const price = yearly ? s.p?.year && `${s.p.year} i året` : s.p?.month && `${s.p.month} i måneden`;
  // Ingen har betalt, eller det er helt slutt. Da kan man starte herfra.
  if (!covered) return <><T bold size={28}>{s.p?.trial ? 'Prøv gratis i 14 dager' : 'Ikke startet'}</T>
    <T>{`Dere får ikke beskjed hvis ${st.seniorName} ikke svarer før abonnementet er i gang.`}</T>
    {s.p?.month ? <View><Line a={s.p.trial ? 'Pris etter prøvetiden' : 'Pris'} b={`${s.p.month} i måneden`} /><Line a="Gjelder" b="Hele familien" last /></View> : null}
    {s.p?.month ? <Btn big kind="dark" busy={s.busy === SKU.month} disabled={!!s.busy} label={s.p.trial ? 'Start gratis' : 'Start abonnementet'} onPress={() => s.buy(SKU.month)} /> : <Btn big kind="dark" busy={!s.err && !s.p} label="Prøv igjen" onPress={s.load} />}
    <Err>{s.err}</Err><T size={17} color={C.soft}>Fornyes til du sier opp i App Store.</T><Legal s={s} /></>;
  return <><T bold size={28}>{ended ? 'Avsluttet' : trial && until ? `Gratis til ${date(until)}` : 'Abonnementet er i gang'}</T>
    {ended ? <T>{`Varslene om ${st.seniorName} stopper ${longDate(stops)}.`}</T> : null}
    <View>
      <Line a="Betales av" b={mine ? 'Deg' : 'En annen i familien'} />
      {mine && price ? <Line a={trial ? 'Pris etterpå' : 'Pris'} b={price} /> : null}
      {mine && until && !ended ? <Line a={!renews ? 'Avsluttes' : trial ? 'Første betaling' : 'Fornyes'} b={date(until)} /> : null}
      <Line a="Gjelder" b={and(st.family.map((n) => n === st.me ? 'deg' : n)).replace(/^deg/, 'Deg')} last /></View>
    {mine || ended ? <Btn label="Endre eller si opp" onPress={() => manage().catch(() => {})} /> : <T size={17} color={C.soft}>Du bruker appen gratis.</T>}<Err>{s.err}</Err><Legal s={s} /></>;
}
function Names({ st, act, done }) {
  const [own, setOwn] = useState(st.ownName); const [label, setLabel] = useState(st.seniorName); const [greet, setGreet] = useState(st.greetLabel);
  return <><Field label="Hva heter den som bor alene?" value={own} onChangeText={setOwn} maxLength={40} />
    <Field label="Hva kaller dere henne eller ham?" value={label} onChangeText={setLabel} maxLength={40} />
    <NameChoice own={own} label={label} useLabel={greet} onChange={setGreet} />
    <Btn kind="sun" disabled={!own.trim()} label="Lagre navn" onPress={async () => { if (await act(() => api.setNames(own.trim(), label.trim(), greet))) done(); }} /></>;
}
function Phones({ st, act, done }) {
  const [f, setF] = useState({ s: st.seniorPhone ?? '', n: st.neighbourName ?? '', p: st.neighbourPhone ?? '' }); const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  return <><Field label={`Nummeret til ${st.seniorName}`} value={f.s} onChangeText={set('s')} keyboardType="phone-pad" maxLength={20} hint="Så dere kan ringe rett fra varselet." />
    <Field label="Nabo eller venn (kan hoppes over)" placeholder="Navn" value={f.n} onChangeText={set('n')} maxLength={40} />
    {f.n ? <Field label={`Nummeret til ${f.n}`} value={f.p} onChangeText={set('p')} keyboardType="phone-pad" maxLength={20} /> : null}
    <Btn kind="sun" label="Lagre numrene" onPress={async () => { if (await act(() => api.setPhones(f.s, f.n, f.n ? f.p : ''))) done(); }} /></>;
}
function Pause({ st, act }) {
  const [open, setOpen] = useState(!st.pausedUntil); const [d, setD] = useState({}); const [busy, setBusy] = useState(false);
  const save = async (a, b) => { setBusy(true); if (await act(() => api.setPause(a, b))) setOpen(false); setBusy(false); };
  const show = () => { setD({ from: st.pausedFrom, until: st.pausedUntil }); setOpen(true); };
  const until = d.until ?? d.from;
  return <View style={{ gap: 12 }}>
    {open ? <><T size={18}>{!d.from ? 'Trykk på første dag.' : !d.until ? `Fra ${longDate(d.from)}. Trykk på siste dag.` : `Fra ${longDate(d.from)} til og med ${longDate(d.until)}. ${st.seniorName} får spørsmålet igjen ${longDate(plusDays(d.until, 1))}.`}</T>
      <Calendar today={st.day} from={d.from} until={d.until} onChange={(from, u) => setD({ from, until: u })} />
      <Btn kind="sun" busy={busy} disabled={!d.from} label={d.from && until === d.from ? 'Pause denne ene dagen' : 'Lagre pausen'} onPress={() => save(d.from, until)} /></>
      : st.pausedUntil ? <Card bg={C.sky} gap={10}><T bold size={19}>{st.pausedFrom === st.pausedUntil ? `Pause ${longDate(st.pausedFrom)}` : `Pause fra ${longDate(st.pausedFrom)} til og med ${longDate(st.pausedUntil)}`}</T>
        <Btn label="Endre dagene" onPress={show} /><Link label={st.pausedFrom <= st.day ? 'Avslutt pausen nå' : 'Avlys pausen'} onPress={async () => { if (await act(() => api.setPause(null, null))) { setD({}); setOpen(true); } }} /></Card>
        : <Btn label="Velg dager" onPress={show} />}
    <T size={17} color={C.soft}>Dere får ingen varsler de dagene.</T></View>;
}
const SMS_ERR = { ugyldig_nummer: 'Skriv et norsk mobilnummer med åtte siffer.', finnes: 'Nummeret er allerede lagt til.', for_mange: 'Dere kan ha fire på SMS. Fjern en først.', ikke_koblet: 'Koble til telefonen først.', prov_senere: 'For mange er lagt til i dag. Prøv igjen i morgen.' };
function SmsContacts({ st, act }) {
  const [open, setOpen] = useState(false); const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const add = async () => {
    setErr(null); setBusy(true);
    const ok = await act(async () => { const r = await api.addSms(name.trim(), phone); if (r !== 'ok') { setErr(SMS_ERR[r] ?? 'Det gikk ikke. Prøv igjen.'); return; } setName(''); setPhone(''); setOpen(false); });
    if (!ok) setErr('Det gikk ikke. Sjekk nettet.'); setBusy(false);
  };
  return <View style={{ gap: 12 }}><T size={17} color={C.soft}>Valgfritt. De trenger ikke appen.</T>
    {st.smsContacts.map((k) => <View key={k.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1 }}><T bold size={19}>{k.name}</T><T size={17} color={C.soft}>{k.phone.replace(/^\+47(\d{3})(\d{2})(\d{3})$/, '$1 $2 $3')}</T></View>
      <Link label="Fjern" onPress={() => act(() => api.removeSms(k.id))} /></View>)}
    {open ? <Card bg={C.sky} gap={14}><Field label="Navn" value={name} onChangeText={setName} maxLength={40} /><Field label="Mobilnummer" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={16} hint={`Får en SMS nå, og hvis ${st.seniorName} ikke svarer en dag.`} />
      <Err>{err}</Err><Btn kind="dark" busy={busy} disabled={!name.trim() || !phone.trim()} label="Legg til" onPress={add} /><Link label="Avbryt" onPress={() => setOpen(false)} /></Card>
      : st.smsContacts.length < 4 ? <Btn label="Legg til søsken eller nabo" onPress={() => setOpen(true)} /> : null}</View>;
}
function NewPhone({ st, auto }) {
  const [code, setCode] = useState(null); const [err, setErr] = useState(null);
  const make = async () => { setErr(null); try { setCode(await api.createCode('senior')); } catch { setErr('Fikk ikke laget kode. Sjekk nettet.'); } };
  useEffect(() => { if (auto || st.status === 'ikke_koblet') make(); }, [st.status]);
  return <Card bg={C.sky} gap={10}><T bold size={20}>Koble til telefonen til {st.seniorName}</T>
    {code ? <T bold size={42} style={{ letterSpacing: 4 }}>{code.slice(0, 3)} {code.slice(3)}</T> : null}
    <T size={18}>Last ned Alt bra? på telefonen, velg «Jeg bor alene» og skriv koden. Den gjelder i 15 minutter.</T><Err>{err}</Err>
    <Link label="Lag ny kode" onPress={make} /></Card>;
}

export default function Family({ st, stale, refresh, settle, select, notifOk }) {
  const [view, setView] = useState(null); const [adding, setAdding] = useState(null);
  const many = st.people?.length > 1;
  if (adding) return <Start key={adding} first={adding} me={st.me} onCancel={() => setAdding(null)} onDone={async () => { await settle(); setView(api.circle()); setAdding(null); }} />;
  if (many && !view) return <Overview people={st.people} onOpen={(id) => { setView(id); select(id); }}
    warn={<>{stale ? <Err>{stale === 'nei' ? 'Får ikke oppdatert.' : `Ikke oppdatert siden klokken ${stale}.`} Telefonen din har ikke kontakt.</Err> : null}{!notifOk ? <Err>Varsler er slått av. Du får ikke beskjed hvis noen ikke svarer.</Err> : null}</>} />;
  // Vis aldri den ene personens tall mens den andre hentes.
  if (many && view !== st.circleId) return <Screen><View style={{ gap: 20 }}><H>{stale ? 'Får ikke kontakt' : 'Henter'}</H><T>{stale ? 'Sjekk nettet og prøv igjen.' : 'Et øyeblikk.'}</T></View><Btn big label="Tilbake til alle" onPress={() => setView(null)} /></Screen>;
  return <Person key={st.circleId} st={st} stale={stale} refresh={refresh} notifOk={notifOk} onAll={many ? () => setView(null) : null} onAdd={setAdding} onLeft={async () => { await settle(); setView(null); }} />;
}
const All = ({ onPress, bg = C.white }) => <Pressable accessibilityRole="button" accessibilityLabel="Tilbake til alle" onPress={onPress} style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, paddingHorizontal: 14, borderRadius: 24, backgroundColor: bg, opacity: pressed ? 0.6 : 1 })}>
  <Svg width={10} height={17} viewBox="0 0 12 20"><Path d="M10 2 L2 10 L10 18" fill="none" stroke={C.ink} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" /></Svg><T bold size={17}>Alle</T></Pressable>;

function Person({ st, stale, refresh, notifOk, onAll, onAdd, onLeft }) {
  const [settings, setSettings] = useState(null); const [sel, setSel] = useState(null); const [later, setLater] = useState(false); const [again, setAgain] = useState(false); const inset = useSafeAreaInsets(); const [msg, setMsg] = useState(''); const [sent, setSent] = useState(null);
  if (settings) return <Settings st={st} refresh={refresh} first={settings === 'meny' ? null : settings} close={() => setSettings(null)} onAdd={onAdd} onLeft={onLeft} />;
  // Åpner Meldinger med ferdig tekst. Den sendes fra egen telefon, og først når man trykker på send.
  const sms = (n, text) => DEMO ? null : Linking.openURL(`sms:${n.replace(/[^\d+]/g, '')}${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(text)}`);
  const call = (n) => DEMO ? null : Linking.openURL(`tel:${n.replace(/[^\d+]/g, '')}`);
  const pay = st.pay; const stops = pay?.stops ? longDate(pay.stops) : '';
  if (pay?.on && !pay.covered && !later) return <Pay key={st.status} name={st.seniorName} mode={st.status === 'av' ? 'av' : 'start'} refresh={refresh} onLater={() => setLater(true)} />;
  if (pay?.ended && again) return <Pay name={st.seniorName} mode="slutt" stops={stops} refresh={refresh} onLater={() => setAgain(false)} />;
  const warn = <>{stale ? <Err>{stale === 'nei' ? 'Får ikke oppdatert.' : `Ikke oppdatert siden klokken ${stale}.`} Telefonen din har ikke kontakt.</Err> : null}
    {!notifOk ? <Err>Varsler er slått av. Du får ikke beskjed hvis {st.seniorName} ikke svarer.</Err> : null}</>;

  if (st.status === 'ikke_svart') return <Screen bg={C.alarm}>
    <View style={{ gap: 20 }}>{onAll ? <All onPress={onAll} /> : null}{stale || !notifOk ? <Card>{warn}</Card> : null}
      <H size={44}>{st.seniorName} har ikke svart</H>
      <T>Det kan være så enkelt som at telefonen ligger i et annet rom. Ring først.</T>
      <Card gap={0}><Row a="Sist svar" b={st.lastAnswer ?? 'Ingen ennå'} /><Row a="Skulle svart før" b={`kl. ${st.deadline}`} /><Row a="Appen sist i bruk" b={st.phone?.seen ?? 'Ukjent'} /><Row last a="Batteri da" b={st.phone?.battery != null ? `Ca. ${st.phone.battery} %` : 'Ukjent'} /></Card>
      <T bold size={19}>{st.handledBy ? (st.handledBy === st.me ? 'Du følger opp.' : `${st.handledBy} følger opp.`) : 'Ingen følger opp ennå.'}</T></View>
    <View style={{ gap: 12 }}>
      {st.seniorPhone ? <Btn big kind="dark" label={`Ring ${st.seniorName}`} onPress={() => call(st.seniorPhone)} /> : <Btn big kind="dark" label="Legg inn telefonnummeret" onPress={() => setSettings('telefon')} />}
      {st.neighbourPhone ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <View style={{ flexGrow: 1, flexBasis: 130 }}><Btn label={`Ring ${st.neighbourName}`} onPress={() => call(st.neighbourPhone)} /></View>
        <View style={{ flexGrow: 1, flexBasis: 130 }}><Btn label="Send SMS" a11y={`Send SMS til ${st.neighbourName}`} onPress={() => sms(st.neighbourPhone, `Hei, ${st.neighbourName}! ${st.ownName} har ikke svart i Alt bra-appen i dag. Har du mulighet til å stikke innom og se om alt er bra? Hilsen ${st.me}`)} /></View></View> : null}
      {!st.handledBy ? <Btn label="Jeg følger opp" onPress={async () => { try { await api.takeAlert(); } finally { refresh(); } }} /> : null}
      <Link label={`Er ${st.seniorName} bortreist? Sett på pause`} onPress={() => setSettings('pause')} />
      <T size={18}>Ring 113 hvis du tror det er fare for liv. Appen varsler ikke nødetatene.</T></View>
  </Screen>;

  const [title, sub] = {
    ok: ['Alt bra', `Svarte klokken ${st.checkedAt}`],
    venter: ['Ikke svart ennå', st.timesPending && st.times.deadline !== st.deadline ? `I dag er fristen klokken ${st.deadline}. Den nye, klokken ${st.times.deadline}, gjelder når ${st.seniorName} har svart.` : `Fristen er klokken ${st.deadline}`],
    paminnet: ['Ikke svart ennå', `Fristen gikk ut kl. ${st.deadline}. Dere får varsel kl. ${st.alertAt}.`],
    pause: st.pausedUntil && st.pausedFrom <= st.day ? ['På pause', `Til og med ${longDate(st.pausedUntil)}`] : ['Klar til i morgen', `Første svar ventes i morgen før kl. ${st.deadline}`],
    ikke_koblet: ['Ikke koblet til', 'Dere får ingen varsler før telefonen er koblet til.'],
    av: ['Varslene er av', 'Ingen i familien har et aktivt abonnement.'],
  }[st.status];
  const send = async () => { setSent('venter'); try { await api.sendGreeting(msg); setMsg(''); setSent('ok'); refresh(); } catch { setSent('feil'); } };
  const ok = st.status === 'ok'; const day = st.days.find((d) => d.day === sel) ?? st.days[st.days.length - 1];
  const said = (d) => d.at ? `svarte klokken ${d.at}` : d.day === st.day ? 'ikke svart ennå' : 'ikke svart';
  return <ScrollView bounces={false} automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" style={{ backgroundColor: C.sky }} contentContainerStyle={{ flexGrow: 1, paddingBottom: inset.bottom + 24 }}>
    <View style={{ backgroundColor: ok ? C.sun : C.white, paddingTop: inset.top + 16 }}>
      <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 24 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>{onAll ? <All onPress={onAll} bg={ok ? C.white : C.sky} /> : <T bold size={21}>{st.seniorName} i dag</T>}
          <Pressable accessibilityRole="button" onPress={() => setSettings('meny')} style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 24, backgroundColor: ok ? C.white : C.sky, opacity: pressed ? 0.6 : 1 })}><T bold size={17}>Innstillinger</T></Pressable></View>
        {onAll ? <T bold size={21} style={{ marginTop: 14 }}>{st.seniorName} i dag</T> : null}
        <H size={50} accessibilityLiveRegion="polite" style={{ marginTop: onAll ? 2 : 14 }}>{title}</H><T size={20}>{sub}</T></View>
      <Scene answered={ok} hill={ok ? undefined : '#E3E9EB'} /></View>
    <View style={{ flexGrow: 1, justifyContent: 'space-between', gap: 24, paddingHorizontal: 20, paddingTop: 4, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <View style={{ gap: 16 }}>{warn}
        {st.pausedFrom && st.pausedFrom > st.day ? <Card><T bold size={19}>Pause er lagt inn</T><T size={18}>Fra {longDate(st.pausedFrom)} til og med {longDate(st.pausedUntil)}.</T></Card> : null}
        {pay?.ended && pay.covered ? <Card bg={C.alarm} gap={12}><T bold size={20}>Abonnementet er avsluttet</T><T size={18}>Varslene stopper {stops}.</T><Btn kind="dark" label="Fortsett" onPress={() => setAgain(true)} /></Card> : null}
        {pay?.on && !pay.covered ? <Btn big kind="dark" label={st.status === 'av' ? 'Start igjen' : 'Start gratis'} onPress={() => setLater(false)} /> : null}
        {st.status === 'ikke_koblet' ? pay?.on && !pay.covered ? null : <NewPhone st={st} /> : <>
          <Card gap={12}><T bold size={20}>Siste sju dager</T>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{st.days.map((d) => { const on = d.day === day.day; return <Pressable key={d.day} accessibilityRole="button" accessibilityLabel={`${longDate(d.day)}: ${said(d)}`} accessibilityState={{ selected: on }} onPress={() => setSel(d.day)} style={{ flex: 1, alignItems: 'center', gap: 4, minHeight: 64 }}>
              <T bold={on} size={16} color={on ? C.ink : C.soft} maxFontSizeMultiplier={1.2}>{DAYS[new Date(d.day + 'T12:00:00Z').getUTCDay()]}</T>
              <View style={{ width: 31, height: 31, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: d.at ? C.sun : C.white, borderWidth: on ? 3 : d.at ? 0 : 2, borderColor: on ? C.ink : '#6B828B' }}>{d.at ? <Check size={20} /> : null}</View></Pressable>; })}</View>
            <T size={18}>{day.day === st.day ? 'I dag' : longDate(day.day).replace(/^./, (x) => x.toUpperCase())}: {said(day)}</T></Card>
          <Card gap={12}><Field label={`Hilsen til ${st.seniorName}`} placeholder="Skriv noe hyggelig" value={msg} onChangeText={(v) => { setMsg(v); setSent(null); }} maxLength={200} hint={sent === 'ok' ? 'Hilsenen er lagret.' : sent === 'feil' ? 'Ikke sendt. Prøv igjen.' : `Vises når ${st.seniorName} har svart.`} />
            {msg.trim() ? <Btn kind="sun" busy={sent === 'venter'} label="Send hilsen" onPress={send} /> : null}</Card></>}
      </View>
      {st.seniorPhone ? <Btn big kind="dark" label={`Ring ${st.seniorName}`} onPress={() => call(st.seniorPhone)} /> : null}
    </View>
  </ScrollView>;
}
