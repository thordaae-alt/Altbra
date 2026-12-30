// Mammas side. Regler: samme spørsmål hver dag, én knapp, ingen menyer, og ingenting hun kan gjøre galt.
// «Kan noen ringe meg?» vises bare hvis de pårørende har slått den på.
import { useEffect, useState } from 'react';
import { Linking, Pressable, useWindowDimensions, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Path, Rect } from 'react-native-svg';
import { api, DEMO } from './api';
import { Btn, C, Card, Check, Err, H, Link, Screen, T } from './ui';

const list = (a) => a.length < 2 ? (a[0] ?? 'Familien') : `${a.slice(0, -1).join(', ')} og ${a[a.length - 1]}`;
// Samme form som den gule knappen: en rund flate med et kraftig tegn i.
const Phone = ({ size = 60 }) => <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.deep, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
  <Svg width={size * 0.54} height={size * 0.54} viewBox="0 0 24 24"><Path fill={C.sun} d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.6.1.3 0 .7-.3 1z" /></Svg></View>;
// Vises bare etter at hun har bedt om å bli oppringt, aldri på den daglige skjermen.
// iPhone spør selv «Ring 113?» før den ringer, så et feiltrykk ringer ikke av seg selv.
const Urgent = () => <Pressable accessibilityRole="button" accessibilityLabel="Haster det? Ring 113" onPress={() => { if (!DEMO) Linking.openURL('tel:113'); }}
  style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
  <T bold size={21}>Haster det? Ring</T>
  <View style={{ backgroundColor: C.deep, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 3 }}><T bold size={25} color={C.white}>113</T></View></Pressable>;

// Vises én gang, mens familien fortsatt har mammas telefon i hånden.
function Guide({ name, onDone }) {
  const step = (n, t) => <View style={{ flexDirection: 'row', gap: 14 }}><T bold size={26} style={{ width: 24 }}>{n}</T><T size={20} style={{ flex: 1 }}>{t}</T></View>;
  return <Screen bg={C.white}>
    <View style={{ gap: 20 }}>
      <H size={34}>Til familien: gjør dette på telefonen til {name}</H>
      <Svg width="100%" height={150} viewBox="0 0 300 150"><Rect x="60" y="-30" width="180" height="172" rx="26" fill={C.sky} stroke={C.ink} strokeWidth="5" />
        <Rect x="72" y="84" width="156" height="46" rx="16" fill={C.white} />{[80, 118, 194].map((x) => <Rect key={x} x={x} y="92" width="30" height="30" rx="8" fill={C.line} />)}
        <Rect x="156" y="92" width="30" height="30" rx="8" fill={C.sun} /><Path d="M163 107 l6 6 l11 -13" stroke={C.ink} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
      {step(1, 'Gå til hjemskjermen, og hold fingeren på Alt bra? til ikonene rister.')}
      {step(2, 'Dra den gule appen ned i raden nederst. Er raden full, dra ut en annen først.')}
      {step(3, 'Sjekk at lyden er på, og at varsler er tillatt.')}
      {step(4, `Øv sammen: La ${name} trykke på den gule knappen, og vis at ingenting farlig skjer.`)}
      {step(5, `Avtal dette: Går det bra, trykker du på den gule. Gjør det ikke det, lar du være, så ringer vi. Haster det, ringer du 113.`)}
    </View>
    <Btn big kind="sun" label="Ferdig" onPress={onDone} />
  </Screen>;
}

function About({ names, onClose, onLeft }) {
  const [sure, setSure] = useState(false); const [err, setErr] = useState(null);
  if (sure) return <Screen>
    <View style={{ gap: 18 }}><H>Vil du slutte med appen?</H><T size={22}>{names} får ikke lenger vite at du har det bra. Svarene dine blir slettet.</T><Err>{err}</Err></View>
    <View style={{ gap: 16 }}><Btn big kind="sun" label="Nei, fortsett" onPress={onClose} />
      <Btn big label="Ja, slutt" onPress={async () => { try { await api.leave(); await onLeft(); } catch { setErr('Det gikk ikke. Prøv igjen.'); } }} /></View>
  </Screen>;
  return <Screen>
    <View style={{ gap: 18 }}><H>Om Alt bra?</H>
      <T size={21}>{names} ser når du har svart. Svarer du ikke, får de beskjed. Da ser de også når appen sist var i bruk, og hvor mye strøm telefonen hadde.</T>
      <T size={21}>Ingen ser hvor du er.</T><T size={21}>Appen er ikke en trygghetsalarm. Ring 113 når det haster.</T><T size={21}>Spørsmål? altbra@vokstfra.no</T>
      <Link label="Jeg vil slutte med appen" onPress={() => setSure(true)} /></View>
    <Btn big kind="sun" label="Tilbake" onPress={onClose} />
  </Screen>;
}

export default function Senior({ st, pending, onCheck, onUndo, onLeft, notifOk }) {
  const [asked, setAsked] = useState(null); const [about, setAbout] = useState(false); const [guided, setGuided] = useState(true);
  useEffect(() => { if (DEMO) setGuided(!api.demo.guide); else AsyncStorage.getItem('guided').then((v) => setGuided(!!v)); }, []);
  const names = list(st.family);
  const size = Math.min(320, useWindowDimensions().width - 48); // små iPhoner og forstørret skjerm
  const askCall = async () => {
    setAsked('venter');
    try { await api.requestCall(); setAsked('ok'); setTimeout(() => setAsked(null), 120000); } catch { setAsked('feil'); }
  };

  if (!guided) return <Guide name={st.seniorName} onDone={() => { if (DEMO) api.demo.guide = false; else AsyncStorage.setItem('guided', '1'); setGuided(true); }} />;
  if (about) return <About names={names} onClose={() => setAbout(false)} onLeft={onLeft} />;

  // Sies ærlig, men uten å nevne penger. Hun skal ikke tro at noen følger med når de ikke gjør det.
  if (st.status === 'av') return <Screen bg={C.white}>
    <View style={{ gap: 20 }}><H size={42}>Alt bra? er ikke i bruk nå</H><T size={24}>Du trenger ikke å svare. {names} får ikke beskjed herfra.</T><T size={24}>Trenger du noe, ringer du dem som vanlig.</T></View>
    <Pressable accessibilityRole="button" onPress={() => setAbout(true)} style={{ minHeight: 48, justifyContent: 'center' }}><T center size={18}>Om appen</T></Pressable>
  </Screen>;

  if (pending) return <Screen bg={C.white}>
    <View style={{ gap: 20 }}><H size={44}>Telefonen har ikke nett</H><T size={24}>Du har ikke gjort noe galt. Svaret er ikke sendt ennå, men vi prøver igjen selv.</T><T size={24}>Vil du være sikker, kan du ringe {st.family[0] ?? 'familien'}.</T></View>
    <Btn big kind="sun" label="Prøv igjen nå" onPress={onCheck} />
  </Screen>;

  if (st.status === 'ok') return <Screen bg={C.sun}>
    <View style={{ gap: 22 }}><Check size={130} /><H size={52}>Takk, {st.seniorName}</H><T size={25}>{names} vet at du har det bra.</T><T size={25}>Du er ferdig for i dag.</T></View>
    <View style={{ gap: 18 }}>
      {st.greeting ? <Card><T size={19}>Hilsen fra {st.greetingFrom}</T><T bold size={24}>{st.greeting}</T></Card> : null}
      {st.canUndo ? <Pressable accessibilityRole="button" onPress={onUndo} style={{ minHeight: 60, justifyContent: 'center', gap: 2 }}>
        <T center size={19}>Trykket du ved et uhell? Det går helt fint.</T><T center bold size={19} style={{ textDecorationLine: 'underline' }}>Ta det tilbake</T></Pressable>
        : <Pressable accessibilityRole="button" onPress={() => setAbout(true)} style={{ minHeight: 48, justifyContent: 'center' }}><T center size={18}>Om appen</T></Pressable>}
    </View>
  </Screen>;

  if (asked === 'spor') return <Screen bg={C.white}>
    <View style={{ gap: 22 }}><Phone size={120} /><H size={46}>Skal vi be {names} ringe deg?</H></View>
    <View style={{ gap: 16 }}><Btn big kind="sun" label="Ja" onPress={askCall} /><Btn big label="Nei" onPress={() => setAsked(null)} /></View>
  </Screen>;

  if (asked === 'ok') return <Screen bg={C.white}>
    <View style={{ gap: 22 }}><Phone size={120} /><H size={46}>Vi har bedt {names} ringe deg</H><T size={24}>Ha telefonen ved deg.</T></View>
    <View style={{ gap: 18 }}><Urgent /><Btn big label="Tilbake" onPress={() => setAsked(null)} /></View>
  </Screen>;

  return <Screen center>
    <H center size={46}>{`${st.seniorName},\ngår det bra?`}</H>
    <Pressable accessibilityRole="button" accessibilityLabel="Ja, alt bra" onPress={onCheck}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, borderWidth: 14, borderColor: '#F3E6B8', backgroundColor: pressed ? '#F2B400' : C.sun, alignItems: 'center', justifyContent: 'center', gap: 8 })}>
      <Check size={92} /><T bold size={52} maxFontSizeMultiplier={1.15}>Alt bra</T>
    </Pressable>
    <View style={{ alignSelf: 'stretch', gap: 14 }}>
      {!notifOk ? <Err>Varsler er slått av. Be familien om hjelp.</Err> : null}
      {asked === 'feil' ? <Card><T bold size={21}>Vi fikk ikke sendt beskjeden. Du har ikke gjort noe galt. Ring {st.family[0] ?? 'familien'} selv.</T></Card> : null}
      {st.callButton ? <Pressable accessibilityRole="button" disabled={asked === 'venter'} onPress={() => setAsked('spor')}
        style={({ pressed }) => ({ minHeight: 92, borderRadius: 46, backgroundColor: pressed ? '#EEF3F5' : C.white, borderWidth: 4, borderColor: C.deep, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12, paddingRight: 10, paddingVertical: 10 })}>
        <Phone /><T bold size={23} maxFontSizeMultiplier={1.3} style={{ flex: 1, letterSpacing: -0.4 }}>{asked === 'venter' ? 'Sender ...' : 'Kan noen ringe meg?'}</T>
      </Pressable> : null}
    </View>
  </Screen>;
}
