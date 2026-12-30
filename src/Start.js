import NameChoice from './NameChoice';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from './api';
import { Btn, C, Card, Err, Field, H, Link, Screen, T, Times } from './ui';

const MSG = {
  feil_kode: 'Koden stemmer ikke, eller den er for gammel. Be om en ny.',
  for_mange_forsok: 'For mange forsøk. Vent et kvarter og prøv igjen.',
  allerede_koblet: 'Denne telefonen er allerede koblet til.',
  nett: 'Fikk ikke kontakt. Sjekk nettet og prøv igjen.',
};

export default function Start({ onDone }) {
  const [step, setStep] = useState('velg');
  const [f, setF] = useState({ me: '', own: '', senior: '', phone: '', nName: '', nPhone: '', times: { morning: '08.00', deadline: '10.00', alert: '10.30' }, code: '' });
  const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const go = (s) => { setErr(null); setStep(s); };
  const run = async (fn) => {
    setBusy(true); setErr(null);
    try { const r = await fn(); if (r && r !== 'ok') setErr(MSG[r] ?? MSG.nett); else await onDone(); } catch { setErr(MSG.nett); }
    setBusy(false);
  };
  const back = <Link label="Tilbake" onPress={() => go('velg')} />;

  if (step === 'velg') return <Screen>
    <View style={{ gap: 14 }}><T bold size={24}>Alt bra?</T><H size={42}>Hvem skal bruke denne telefonen?</H></View>
    <View style={{ gap: 14 }}>
      <Btn big kind="sun" label="Jeg bor alene og skal svare" onPress={() => go('senior')} />
      <Btn big kind="dark" label="Jeg vil følge med på noen" onPress={() => go('familie')} />
      <Btn big label="Jeg har fått en kode av familien" onPress={() => go('kode')} />
    </View>
    <T size={17}>Alt bra? er ikke en trygghetsalarm og varsler ikke nødetatene. Ring 113 når det er fare for liv.</T>
  </Screen>;

  if (step === 'senior' || step === 'kode') {
    const senior = step === 'senior';
    const ready = f.code.length === 6 && (senior || f.me.trim());
    return <Screen>
      <View style={{ gap: 24 }}>
        <H>{senior ? 'Skriv koden fra familien' : 'Bli med i familien'}</H>
        <Field label="Kode, seks tall" value={f.code} onChangeText={(v) => set('code')(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} style={{ fontSize: 34, letterSpacing: 6, minHeight: 72 }} />
        {senior ? <Card gap={10}>
          <T bold size={21}>Dette sier du ja til</T>
          <T size={19}>Familien ser når du har svart.</T>
          <T size={19}>Svarer du ikke, får de beskjed. Da ser de også når appen sist var i bruk, og hvor mye strøm telefonen hadde.</T>
          <T size={19}>Ingen ser hvor du er. Du kan slutte når du vil.</T>
        </Card> : <Field label="Hva heter du?" value={f.me} onChangeText={set('me')} maxLength={40} />}
        <Err>{err}</Err>
      </View>
      <View style={{ gap: 6 }}>
        <Btn big kind="dark" busy={busy} disabled={!ready} label={senior ? 'Ja, koble meg til' : 'Koble til'} onPress={() => run(() => api.join(f.code, f.me, senior))} />{back}
      </View>
    </Screen>;
  }
  return <Screen bg={C.white}>
    <View style={{ gap: 24 }}>
      <H>Hvem vil du følge med på?</H>
      <Field label="Hva heter du?" value={f.me} onChangeText={set('me')} maxLength={40} />
      <Field label="Hva heter den som bor alene?" placeholder="For eksempel Bjørg" value={f.own} onChangeText={set('own')} maxLength={40} />
      <Field label="Hva kaller du henne eller ham?" placeholder="For eksempel Mamma" value={f.senior} onChangeText={set('senior')} maxLength={40} hint={`Hos deg står det: «${f.senior.trim() || 'Mamma'} har svart»`} />
      <NameChoice own={f.own} label={f.senior} useLabel={!!f.greetLabel} onChange={set('greetLabel')} />
      <Field label="Telefonnummeret deres" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" maxLength={20} hint="Så du kan ringe rett fra varselet." />
      <View style={{ gap: 10 }}><T bold size={19}>Når skal det skje?</T><Times name={f.senior.trim() || f.own.trim() || 'Den som bor alene'} value={f.times} onChange={set('times')} /><T size={17} color={C.soft}>Dere kan endre tidene når som helst.</T></View>
      <Field label="Nabo eller venn (kan hoppes over)" placeholder="Navn" value={f.nName} onChangeText={set('nName')} maxLength={40} />
      {f.nName ? <Field label={`Telefonnummeret til ${f.nName}`} value={f.nPhone} onChangeText={set('nPhone')} keyboardType="phone-pad" maxLength={20} /> : null}
      <Err>{err}</Err>
    </View>
    <View style={{ gap: 6 }}><Btn big kind="dark" busy={busy} disabled={!f.me.trim() || !f.own.trim()} label="Neste" onPress={() => run(() => api.createCircle(f))} />{back}</View>
  </Screen>;
}
