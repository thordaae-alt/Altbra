import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { api } from './api';
import { Btn, C, Card, Check, Err, H, Link, Screen, T } from './ui';

function CallMe({ state, names, onPress }) {
  const text = { ok: `Beskjeden er sendt til ${names}`, feil: 'Det gikk ikke. Prøv igjen', venter: 'Sender ...' }[state] ?? 'Kan noen ringe meg?';
  return <Pressable accessibilityRole="button" disabled={state === 'venter' || state === 'ok'} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 76, borderRadius: 16, backgroundColor: pressed ? '#EEF3F5' : C.white, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingVertical: 12 })}>
    <Svg width={30} height={30} viewBox="0 0 24 24" style={{ flexShrink: 0 }}><Path fill={C.deep} d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.500c.6 0 1 .4 1 1 0 1.200.2 2.400.6 3.600.1.300 0 .7-.3 1z" /></Svg>
    <T size={23} style={{ flexShrink: 1 }}>{text}</T>
  </Pressable>;
}

export default function Senior({ st, pending, onCheck, onUndo, onLeft, notifOk }) {
  const [asked, setAsked] = useState(null); const [leave, setLeave] = useState(false); const [err, setErr] = useState(null);
  const names = st.family.join(' og ') || 'Familien'; const first = st.family[0] ?? 'familien';
  const askCall = async () => { setAsked('venter'); try { await api.requestCall(); setAsked('ok'); setTimeout(() => setAsked(null), 120000); } catch { setAsked('feil'); } };

  if (leave) return <Screen>
    <View style={{ gap: 18 }}><H>Vil du slutte?</H><T size={21}>{names} får beskjed om at du har koblet fra. Svarene dine blir slettet.</T><Err>{err}</Err></View>
    <View style={{ gap: 14 }}><Btn big kind="sun" label="Nei, fortsett" onPress={() => setLeave(false)} />
      <Btn big label="Ja, koble meg fra" onPress={async () => { try { await api.leave(); await onLeft(); } catch { setErr('Fikk ikke kontakt. Prøv igjen.'); } }} /></View>
  </Screen>;

  if (pending) return <Screen bg={C.white}>
    <View style={{ gap: 20 }}><H size={44}>Svaret er ikke sendt ennå</H>
      <T size={22}>Telefonen har ikke nett. Vi prøver igjen helt til det går.</T>
      <T size={22}>Hold appen åpen, eller ring {first}.</T></View>
    <View style={{ gap: 14 }}><Btn big kind="sun" label="Prøv igjen nå" onPress={onCheck} /><T size={18}>Ring 113 hvis det haster.</T></View>
  </Screen>;

  if (st.status === 'ok') return <Screen bg={C.sun}>
    <View style={{ gap: 20 }}><Check size={112} /><H size={46}>{`Fint, ${st.seniorName}.\nHa en god dag!`}</H><T size={22}>{names} ser at du svarte klokken {st.checkedAt}.</T></View>
    <View style={{ gap: 16 }}>
      {st.greeting ? <Card><T size={18}>Hilsen fra {st.greetingFrom}</T><T bold size={23}>{st.greeting}</T></Card> : null}
      <T size={20}>Neste gang: i morgen før kl. {st.deadline}</T>
      {st.canUndo ? <Btn kind="clear" label="Jeg trykket feil" onPress={onUndo} /> : null}
    </View>
  </Screen>;

  const late = st.status === 'paminnet' || st.status === 'ikke_svart'; const fg = late ? C.white : C.ink;
  return <Screen bg={late ? C.deep : C.sky} center>
    <View style={{ gap: 10 }}><H center color={fg} size={40}>{late ? `Hei ${st.seniorName},\ngår det bra?` : `Hei, ${st.seniorName}`}</H>
      {late ? <T center size={21} color={fg}>Du har ikke svart i dag.</T> : null}</View>
    <Pressable accessibilityRole="button" accessibilityLabel="Alt bra. Trykk her for å svare" onPress={onCheck}
      style={({ pressed }) => ({ width: 310, height: 310, borderRadius: 155, borderWidth: 14, borderColor: late ? '#35616A' : '#F3E6B8', backgroundColor: pressed ? '#F2B400' : C.sun, alignItems: 'center', justifyContent: 'center', gap: 6 })}>
      <Check /><T bold size={46} maxFontSizeMultiplier={1.2}>Alt bra</T><T size={20} maxFontSizeMultiplier={1.4}>Trykk her</T>
    </Pressable>
    <T center size={21} color={fg} style={{ maxWidth: 320 }}>{st.status === 'pause' ? 'Du trenger ikke svare i dag, men du kan gjerne trykke.' : st.status === 'ikke_svart' ? `${names} har fått beskjed.` : late ? `Vi sier fra til ${names} klokken ${st.alertAt} hvis du ikke svarer.` : `Trykk før klokken ${st.deadline}. Da vet ${names} at du har det bra.`}</T>
    <View style={{ alignSelf: 'stretch', gap: 12 }}>
      {!notifOk ? <Err>Varsler er slått av, så du får ingen påminnelse. Be familien om hjelp til å slå dem på.</Err> : null}
      <CallMe state={asked} names={names} onPress={askCall} />
      <T center size={18} color={fg}>Ring 113 hvis det haster.</T>
      {!late ? <View style={{ alignItems: 'center' }}><Link label="Jeg vil slutte" onPress={() => setLeave(true)} /></View> : null}
    </View>
  </Screen>;
}
