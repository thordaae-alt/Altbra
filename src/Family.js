import { useEffect, useRef, useState } from 'react';
import { Linking, Switch, View } from 'react-native';
import { api, DEMO } from './api';
import NameChoice from './NameChoice';
import Calendar, { longDate, plusDays } from './Calendar';
import { Btn, C, Card, Err, Field, H, Link, Screen, T, Times } from './ui';

const DAYS = ['sø', 'ma', 'ti', 'on', 'to', 'fr', 'lø'];
const Row = ({ a, b, last }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderColor: C.line }}><T size={18}>{a}</T><T bold size={18}>{b}</T></View>;

function Settings({ st, refresh, close }) {
  const [code, setCode] = useState(null); const [err, setErr] = useState(null); const [sure, setSure] = useState(false);
  const [callBtn, setCallBtn] = useState(st.callButton); const [times, setTimes] = useState(st.times); const wait = useRef(null); const latest = useRef(null);
  // Lagres når man har sluttet å trykke, og alltid når siden lukkes.
  const save = () => { clearTimeout(wait.current); const t = latest.current; latest.current = null; return t ? act(() => api.setTimes(t)) : null; };
  const change = (t) => { setTimes(t); latest.current = t; clearTimeout(wait.current); wait.current = setTimeout(save, 1200); };
  const done = async () => { if (await save() !== false) close(); };
  const act = async (fn) => { setErr(null); try { await fn(); await refresh(); return true; } catch { setErr('Det ble ikke lagret. Sjekk nettet og prøv igjen.'); return false; } };
  return <Screen bg={C.white}>
    <View style={{ gap: 28 }}>
      <H>Innstillinger</H><Err>{err}</Err>
      <View style={{ gap: 10 }}><T bold size={20}>Tidspunkter</T><Times name={st.seniorName} value={times} onChange={change} />
        {st.timesPending ? <T size={17}>Nye tider gjelder fra neste gang {st.seniorName} åpner appen.</T> : null}</View>
      <Pause st={st} act={act} />
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}><T bold size={20} style={{ flex: 1 }}>Vis «Kan noen ringe meg?»</T>
          <Switch accessibilityLabel="Vis knappen Kan noen ringe meg" value={callBtn} trackColor={{ true: C.deep, false: '#6B828B' }} thumbColor={C.white} activeThumbColor={C.white}
            onValueChange={async (v) => { setCallBtn(v); if (!await act(() => api.setCallButton(v))) setCallBtn(!v); }} /></View>
        <T size={17} color={C.soft}>En ekstra knapp hos {st.seniorName}. Uten den ser {st.seniorName} bare «Alt bra», og det er enklest.</T></View>
      <View style={{ gap: 10 }}><T bold size={20}>Hvem får varsel?</T><T>{st.family.join(', ')}</T>
        {code ? <Card bg={C.sky}><T bold size={40} style={{ letterSpacing: 4 }}>{code.slice(0, 3)} {code.slice(3)}</T><T size={18}>Velg «Bli med i en familie som er i gang» på den andre telefonen. Koden gjelder i 15 minutter.</T></Card>
          : <Btn label="Legg til en i familien" onPress={() => act(async () => setCode(await api.createCode('family')))} />}</View>
      {st.smsReady ? <SmsContacts st={st} act={act} /> : null}
      <Names st={st} act={act} />
      <Phones st={st} act={act} />
      <NewPhone st={st} />
      {sure ? <Card bg={C.sky} gap={12}><T bold size={20}>Vil du koble deg fra?</T>
        <T size={18}>{st.family.length > 1 ? `Du får ikke lenger beskjed hvis ${st.seniorName} ikke svarer. De andre fortsetter som før.` : `Du er den eneste som får varsel. Alt slettes, og ingen får beskjed hvis ${st.seniorName} ikke svarer.`}</T>
        <Btn kind="dark" label="Nei, fortsett" onPress={() => setSure(false)} /><Btn label="Ja, koble meg fra" onPress={() => act(async () => { await api.leave(); close(); })} /></Card> : <Link label="Koble meg fra" onPress={() => setSure(true)} />}
    </View>
    <Btn big kind="dark" label="Ferdig" onPress={done} />
  </Screen>;
}
function Names({ st, act }) {
  const [open, setOpen] = useState(false); const [own, setOwn] = useState(st.ownName); const [label, setLabel] = useState(st.seniorName); const [greet, setGreet] = useState(st.greetLabel);
  return <View style={{ gap: 10 }}><T bold size={20}>Navn</T>
    {open ? <Card bg={C.sky} gap={14}><Field label="Heter" value={own} onChangeText={setOwn} maxLength={40} />
      <Field label="Dere kaller henne eller ham" value={label} onChangeText={setLabel} maxLength={40} />
      <NameChoice own={own} label={label} useLabel={greet} onChange={setGreet} />
      <Btn kind="dark" disabled={!own.trim()} label="Lagre navn" onPress={async () => { if (await act(() => api.setNames(own.trim(), label.trim(), greet))) setOpen(false); }} /><Link label="Avbryt" onPress={() => setOpen(false)} /></Card>
      : <><T>{st.seniorName === st.ownName ? st.ownName : `${st.ownName}. Dere kaller henne eller ham ${st.seniorName}.`}</T><Btn label="Endre navn" onPress={() => { setOwn(st.ownName); setLabel(st.seniorName); setGreet(st.greetLabel); setOpen(true); }} /></>}</View>;
}
function Phones({ st, act }) {
  const [open, setOpen] = useState(false); const [f, setF] = useState({}); const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const show = () => { setF({ s: st.seniorPhone ?? '', n: st.neighbourName ?? '', p: st.neighbourPhone ?? '' }); setOpen(true); };
  return <View style={{ gap: 10 }}><T bold size={20}>Telefonnumre</T>
    {open ? <Card bg={C.sky} gap={14}><Field label={`Nummeret til ${st.seniorName}`} value={f.s} onChangeText={set('s')} keyboardType="phone-pad" maxLength={20} />
      <Field label="Nabo eller venn (kan hoppes over)" placeholder="Navn" value={f.n} onChangeText={set('n')} maxLength={40} />
      {f.n ? <Field label={`Nummeret til ${f.n}`} value={f.p} onChangeText={set('p')} keyboardType="phone-pad" maxLength={20} /> : null}
      <Btn kind="dark" label="Lagre numrene" onPress={async () => { if (await act(() => api.setPhones(f.s, f.n, f.n ? f.p : ''))) setOpen(false); }} /><Link label="Avbryt" onPress={() => setOpen(false)} /></Card>
      : <><T>{st.seniorName}: {st.seniorPhone ?? 'ikke lagt inn'}</T>{st.neighbourName ? <T>{st.neighbourName}: {st.neighbourPhone ?? 'ikke lagt inn'}</T> : null}<Btn label={st.seniorPhone ? 'Endre numrene' : 'Legg inn nummer'} onPress={show} /></>}</View>;
}
function Pause({ st, act }) {
  const [open, setOpen] = useState(false); const [d, setD] = useState({}); const [busy, setBusy] = useState(false);
  const save = async (a, b) => { setBusy(true); if (await act(() => api.setPause(a, b))) setOpen(false); setBusy(false); };
  const show = () => { setD({ from: st.pausedFrom, until: st.pausedUntil }); setOpen(true); };
  const until = d.until ?? d.from;
  return <View style={{ gap: 10 }}><T bold size={20}>Pause når {st.seniorName} er bortreist</T>
    {open ? <><T size={18}>{!d.from ? 'Trykk på første dag.' : !d.until ? `Fra ${longDate(d.from)}. Trykk på siste dag.` : `Fra ${longDate(d.from)} til og med ${longDate(d.until)}. ${st.seniorName} får spørsmålet igjen ${longDate(plusDays(d.until, 1))}.`}</T>
      <Calendar today={st.day} from={d.from} until={d.until} onChange={(from, u) => setD({ from, until: u })} />
      <Btn kind="dark" busy={busy} disabled={!d.from} label={d.from && until === d.from ? 'Pause denne ene dagen' : 'Lagre pausen'} onPress={() => save(d.from, until)} /><Link label="Avbryt" onPress={() => setOpen(false)} /></>
      : st.pausedUntil ? <Card bg={C.sky} gap={10}><T bold size={19}>{st.pausedFrom === st.pausedUntil ? `Pause ${longDate(st.pausedFrom)}` : `Pause fra ${longDate(st.pausedFrom)} til og med ${longDate(st.pausedUntil)}`}</T>
        <Btn label="Endre dagene" onPress={show} /><Link label={st.pausedFrom <= st.day ? 'Avslutt pausen nå' : 'Avlys pausen'} onPress={() => save(null, null)} /></Card>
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
  return <View style={{ gap: 12 }}><T bold size={20}>SMS til søsken og naboer</T><T size={17} color={C.soft}>Valgfritt. De trenger ikke appen.</T>
    {st.smsContacts.map((k) => <View key={k.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1 }}><T bold size={19}>{k.name}</T><T size={17} color={C.soft}>{k.phone.replace(/^\+47(\d{3})(\d{2})(\d{3})$/, '$1 $2 $3')}</T></View>
      <Link label="Fjern" onPress={() => act(() => api.removeSms(k.id))} /></View>)}
    {open ? <Card bg={C.sky} gap={14}><Field label="Navn" value={name} onChangeText={setName} maxLength={40} /><Field label="Mobilnummer" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={16} hint={`Får en SMS nå, og hvis ${st.seniorName} ikke svarer en dag.`} />
      <Err>{err}</Err><Btn kind="dark" busy={busy} disabled={!name.trim() || !phone.trim()} label="Legg til" onPress={add} /><Link label="Avbryt" onPress={() => setOpen(false)} /></Card>
      : st.smsContacts.length < 4 ? <Btn label="Legg til søsken eller nabo" onPress={() => setOpen(true)} /> : null}</View>;
}
function NewPhone({ st }) {
  const [code, setCode] = useState(null); const [err, setErr] = useState(null);
  const make = async () => { setErr(null); try { setCode(await api.createCode('senior')); } catch { setErr('Fikk ikke laget kode. Sjekk nettet.'); } };
  useEffect(() => { if (st.status === 'ikke_koblet') make(); }, [st.status]);
  if (!code && st.status !== 'ikke_koblet') return <Link label={`Har ${st.seniorName} fått ny telefon?`} onPress={make} />;
  return <Card bg={C.sky} gap={10}><T bold size={20}>Koble til telefonen til {st.seniorName}</T>
    {code ? <T bold size={42} style={{ letterSpacing: 4 }}>{code.slice(0, 3)} {code.slice(3)}</T> : null}
    <T size={18}>Last ned Alt bra? på telefonen, velg «Jeg bor alene» og skriv koden. Den gjelder i 15 minutter.</T><Err>{err}</Err>
    <Link label="Lag ny kode" onPress={make} /></Card>;
}

export default function Family({ st, stale, refresh, notifOk }) {
  const [settings, setSettings] = useState(false); const [msg, setMsg] = useState(''); const [sent, setSent] = useState(null);
  if (settings) return <Settings st={st} refresh={refresh} close={() => setSettings(false)} />;
  const call = (n) => DEMO ? null : Linking.openURL(`tel:${n.replace(/[^\d+]/g, '')}`);
  const warn = <>{stale ? <Err>{stale === 'nei' ? 'Får ikke oppdatert.' : `Ikke oppdatert siden klokken ${stale}.`} Telefonen din har ikke kontakt.</Err> : null}
    {!notifOk ? <Err>Varsler er slått av. Du får ikke beskjed hvis {st.seniorName} ikke svarer.</Err> : null}</>;

  if (st.status === 'ikke_svart') return <Screen bg={C.alarm}>
    <View style={{ gap: 20 }}>{stale || !notifOk ? <Card>{warn}</Card> : null}
      <H size={44}>{st.seniorName} har ikke svart</H>
      <T>Det kan være så enkelt som at telefonen ligger i et annet rom. Ring først.</T>
      <Card gap={0}><Row a="Sist svar" b={st.lastAnswer ?? 'Ingen ennå'} /><Row a="Skulle svart før" b={`kl. ${st.deadline}`} /><Row a="Appen sist i bruk" b={st.phone?.seen ?? 'Ukjent'} /><Row last a="Batteri da" b={st.phone?.battery != null ? `Ca. ${st.phone.battery} %` : 'Ukjent'} /></Card>
      <T bold size={19}>{st.handledBy ? (st.handledBy === st.me ? 'Du følger opp.' : `${st.handledBy} følger opp.`) : 'Ingen følger opp ennå.'}</T></View>
    <View style={{ gap: 12 }}>
      {st.seniorPhone ? <Btn big kind="dark" label={`Ring ${st.seniorName}`} onPress={() => call(st.seniorPhone)} /> : <Btn big kind="dark" label="Legg inn telefonnummeret" onPress={() => setSettings(true)} />}
      {st.neighbourPhone ? <Btn label={`Ring ${st.neighbourName}`} onPress={() => call(st.neighbourPhone)} /> : null}
      {!st.handledBy ? <Btn label="Jeg følger opp" onPress={async () => { try { await api.takeAlert(); } finally { refresh(); } }} /> : null}
      <Link label={`Er ${st.seniorName} bortreist? Sett på pause`} onPress={() => setSettings(true)} />
      <T size={18}>Ring 113 hvis du tror det er fare for liv. Appen varsler ikke nødetatene.</T></View>
  </Screen>;

  const [title, sub, bg] = {
    ok: ['Alt bra', `Svarte klokken ${st.checkedAt}`, C.sun],
    venter: ['Ikke svart ennå', `Fristen er klokken ${st.deadline}`, C.white],
    paminnet: ['Ikke svart ennå', `Fristen gikk ut kl. ${st.deadline}. Dere får varsel kl. ${st.alertAt}.`, C.white],
    pause: st.pausedUntil && st.pausedFrom <= st.day ? ['På pause', `Til og med ${longDate(st.pausedUntil)}`, C.white] : ['Klar til i morgen', `Første svar ventes i morgen før kl. ${st.deadline}`, C.white],
    ikke_koblet: ['Ikke koblet til', 'Dere får ingen varsler før telefonen er koblet til.', C.white],
  }[st.status];
  const send = async () => { setSent('venter'); try { await api.sendGreeting(msg); setMsg(''); setSent('ok'); refresh(); } catch { setSent('feil'); } };
  return <Screen>
    <View style={{ gap: 24 }}>{warn}
      <Card bg={bg} gap={4}><T size={19}>{st.seniorName} i dag</T><H size={44}>{title}</H><T size={19}>{sub}</T></Card>
      {st.pausedFrom && st.pausedFrom > st.day ? <T size={18}>Pause fra {longDate(st.pausedFrom)} til og med {longDate(st.pausedUntil)}.</T> : null}
      {st.status === 'ikke_koblet' ? <NewPhone st={st} /> : <>
        <View style={{ gap: 10 }}><T bold size={20}>Siste sju dager</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{st.days.map((d) => <View key={d.day} accessible accessibilityLabel={`${longDate(d.day)}: ${d.at ? 'svarte ' + d.at : 'ikke svart'}`} style={{ width: '22.8%', backgroundColor: C.white, borderRadius: 14, paddingVertical: 8, alignItems: 'center' }}>
            <T size={16} maxFontSizeMultiplier={1.2}>{DAYS[new Date(d.day + 'T12:00:00Z').getUTCDay()]}</T><T bold size={18} maxFontSizeMultiplier={1.2}>{d.at ?? '–'}</T></View>)}</View></View>
        <View style={{ gap: 10 }}><Field label={`Hilsen til ${st.seniorName}`} placeholder="Skriv noe hyggelig" value={msg} onChangeText={(v) => { setMsg(v); setSent(null); }} maxLength={200} hint={sent === 'ok' ? 'Hilsenen er lagret.' : sent === 'feil' ? 'Ikke sendt. Prøv igjen.' : `Vises når ${st.seniorName} har svart.`} />
          {msg.trim() ? <Btn kind="dark" busy={sent === 'venter'} label="Send hilsen" onPress={send} /> : null}</View></>}
    </View>
    <View style={{ gap: 12 }}>{st.seniorPhone ? <Btn label={`Ring ${st.seniorName}`} onPress={() => call(st.seniorPhone)} /> : null}<Btn label="Innstillinger" onPress={() => setSettings(true)} /></View>
  </Screen>;
}
