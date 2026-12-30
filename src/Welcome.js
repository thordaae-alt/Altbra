import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { C, H, Link, T } from './ui';

import Scene, { RED } from './Scene';

// Ikonene viser hva man gjør, ikke hvem man er. Appen er for alle som bor alene.
const Press = () => <G>
  <Circle cx={44} cy={44} r={34} fill={C.white} /><Circle cx={44} cy={44} r={28} fill={C.sun} />
  <Path d="M31 41 L40 50 L56 31" fill="none" stroke={C.ink} strokeWidth={6.5} strokeLinecap="round" strokeLinejoin="round" />
  <G transform="rotate(-28 66 78)"><Path d="M58 60 a7 7 0 0 1 14 0 V80 h13 q9 0 9 10 V120 H52 V96 L46 86 q-2 -7 6 -7 l6 5 Z" fill={C.deep} stroke={C.white} strokeWidth={3.5} strokeLinejoin="round" /></G>
</G>;
const Notified = () => <G>
  <Rect x={22} y={9} width={46} height={84} rx={9} fill={C.ink} /><Rect x={27} y={16} width={36} height={68} rx={4} fill={C.white} />
  <Circle cx={45} cy={50} r={14} fill={C.sun} /><Path d="M38.500 50 L43.500 55.500 L52 44.500" fill="none" stroke={C.ink} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
  <Circle cx={72} cy={24} r={18} fill={RED} stroke="#B9D5E0" strokeWidth={3} />
  <Path d="M62.500 30 q3 -3 3 -9 a6.500 6.500 0 0 1 13 0 q0 6 3 9 Z M69 32.500 a3 3 0 0 0 6 0 Z" fill={C.white} />
</G>;
const Choice = ({ title, sub, onPress, children }) => <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} onPress={onPress}
  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 96, paddingVertical: 12, paddingLeft: 12, paddingRight: 16, borderRadius: 24, borderWidth: 2, borderColor: C.ink, backgroundColor: pressed ? C.sun : C.white })}>
  <View style={{ width: 76, height: 76, borderRadius: 16, backgroundColor: '#B9D5E0', overflow: 'hidden' }}><Svg width={76} height={76} viewBox="0 0 100 100">{children}</Svg></View>
  <View style={{ flex: 1 }}><T bold size={23} style={{ lineHeight: 28 }}>{title}</T><T size={18} color={C.soft} style={{ lineHeight: 24 }}>{sub}</T></View>
</Pressable>;

export default function Welcome({ go, onTry }) {
  const i = useSafeAreaInsets();
  return <ScrollView bounces={false} style={{ backgroundColor: C.sky }} contentContainerStyle={{ flexGrow: 1, paddingBottom: i.bottom + 20 }}>
    <View style={{ backgroundColor: C.sun, paddingTop: i.top + 18 }}>
      <T bold center size={68} accessibilityRole="header" maxFontSizeMultiplier={1.2} style={{ letterSpacing: -1.5 }}>Alt bra?</T>
      <Scene />
    </View>
    <View style={{ flexGrow: 1, justifyContent: 'space-between', gap: 20, paddingHorizontal: 20, paddingTop: 6, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <View style={{ gap: 12 }}>
        <H center size={27} style={{ marginBottom: 4 }}>Hvem skal bruke denne telefonen?</H>
        <Choice title="Jeg bor alene" sub="og skal svare hver dag" onPress={() => go('senior')}><Press /></Choice>
        <Choice title="Jeg er pårørende" sub="og vil vite at alt er bra" onPress={() => go('familie')}><Notified /></Choice>
        <View style={{ alignItems: 'center' }}><Link label="Bli med i en familie som er i gang" onPress={() => go('kode')} />{onTry ? <Link label="Se hvordan appen virker" onPress={onTry} /> : null}</View>
      </View>
      <T center size={16} color={C.soft}>Alt bra? er ikke en trygghetsalarm. Ring 113 når det er fare for liv.</T>
    </View>
  </ScrollView>;
}
