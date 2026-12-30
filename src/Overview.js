// Vises bare når man følger mer enn én. Den som ikke har svart, står alltid øverst.
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { longDate } from './Calendar';
import Scene from './Scene';
import { C, Check, H, T } from './ui';

const ORDER = ['ikke_svart', 'av', 'ikke_koblet', 'paminnet', 'venter', 'pause', 'ok'];
const text = (p) => ({
  ok: `Alt bra. Svarte klokken ${p.checkedAt}.`, venter: `Ikke svart ennå. Fristen er klokken ${p.deadline}.`, paminnet: `Ikke svart ennå. Fristen var klokken ${p.deadline}.`,
  ikke_svart: p.handledBy ? `Har ikke svart. ${p.handledBy} følger opp.` : 'Har ikke svart. Ingen følger opp ennå.',
  pause: p.pausedUntil ? `På pause til og med ${longDate(p.pausedUntil)}.` : 'Klar til i morgen.', ikke_koblet: 'Telefonen er ikke koblet til.', av: 'Varslene er av. Trykk for å starte igjen.' })[p.status];

export default function Overview({ people, onOpen, warn }) {
  const inset = useSafeAreaInsets();
  const list = [...people].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const late = list.filter((p) => p.status === 'ikke_svart'); const all = list.every((p) => p.status === 'ok');
  const title = late.length === 1 ? `${late[0].name} har ikke svart` : late.length ? `${late.length} har ikke svart` : all ? 'Alt bra med alle' : 'Slik er det i dag';
  return <ScrollView bounces={false} style={{ backgroundColor: C.sky }} contentContainerStyle={{ flexGrow: 1, paddingBottom: inset.bottom + 24 }}>
    <View style={{ backgroundColor: late.length ? C.alarm : all ? C.sun : C.white, paddingTop: inset.top + 24 }}>
      <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 24 }}><H size={44} accessibilityLiveRegion="polite">{title}</H></View>
      <Scene answered={all} hill={late.length ? '#F0843C' : all ? undefined : '#E3E9EB'} /></View>
    <View style={{ gap: 12, paddingHorizontal: 20, paddingTop: 4, width: '100%', maxWidth: 560, alignSelf: 'center' }}>{warn}
      {list.map((p) => { const ok = p.status === 'ok'; const bad = p.status === 'ikke_svart'; return <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}. ${text(p)}`} onPress={() => onOpen(p.id)}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 92, padding: 16, borderRadius: 22, backgroundColor: C.white, borderWidth: 3, borderColor: bad ? C.alarm : C.white, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: ok ? C.sun : bad ? C.alarm : C.white, borderWidth: ok || bad ? 0 : 3, borderColor: '#6B828B' }}>{ok ? <Check size={32} /> : bad ? <T bold size={30} maxFontSizeMultiplier={1}>!</T> : null}</View>
        <View style={{ flex: 1 }}><T bold size={23} style={{ lineHeight: 29 }}>{p.name}</T><T size={18} color={bad ? C.ink : C.soft} style={{ lineHeight: 24 }}>{text(p)}</T></View></Pressable>; })}
    </View>
  </ScrollView>;
}
