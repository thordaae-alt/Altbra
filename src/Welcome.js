import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { C, H, Link, T } from './ui';

const RED = '#B23A2B'; const REDLINE = '#97301F'; const HILL = '#F4B51E';
const Pane = ({ x, y, w = 18, h = 20, lit }) => <G><Rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} fill={C.white} /><Rect x={x} y={y} width={w} height={h} fill={lit ? C.sun : '#8FB4C2'} /><Path d={`M${x + w / 2} ${y}V${y + h}M${x} ${y + h / 2}H${x + w}`} stroke={C.white} strokeWidth={2} /></G>;

// Det røde huset er hennes. Det blå er familiens.
const Hers = () => <G>
  <Rect x={104} y={48} width={11} height={24} fill={C.ink} />
  <Path d="M46 88 L86 54 L126 88 V136 H46 Z" fill={RED} />
  <Path d="M58 80V136M70 70V136M82 60V136M94 62V136M106 72V136M116 80V136" stroke={REDLINE} strokeWidth={1.5} />
  <Path d="M39 92 L86 52 L133 92" fill="none" stroke={C.ink} strokeWidth={8} strokeLinejoin="round" strokeLinecap="round" />
  <Rect x={58} y={102} width={19} height={34} fill={C.white} /><Rect x={61} y={105} width={13} height={31} fill={C.deep} /><Circle cx={71} cy={121} r={1.5} fill={C.sun} />
  <Pane x={93} y={101} lit />
</G>;
const Theirs = ({ lit }) => <G>
  <Path d="M268 74 L304 42 L340 74 V136 H268 Z" fill={C.deep} />
  <Path d="M261 78 L304 40 L347 78" fill="none" stroke={C.white} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />
  <Pane x={281} y={76} lit={lit} /><Pane x={310} y={76} lit={lit} /><Pane x={281} y={108} lit={lit} />
  <Rect x={310} y={105} width={19} height={31} fill={C.white} /><Rect x={313} y={108} width={13} height={28} fill={RED} />
</G>;

function Scene() {
  const w = Math.min(useWindowDimensions().width, 560); const k = w / 390;
  const pop = useRef(new Animated.Value(0)).current; const light = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((still) => {
      if (!on) return;
      if (still) { pop.setValue(1); light.setValue(1); return; }
      // Hun svarer, og så tennes lyset hos familien. Skjer én gang.
      Animated.sequence([Animated.delay(450), Animated.spring(pop, { toValue: 1, friction: 5, tension: 70, useNativeDriver: true }), Animated.timing(light, { toValue: 1, duration: 350, useNativeDriver: true })]).start();
    });
    return () => { on = false; };
  }, []);
  const layer = { position: 'absolute', left: 0, top: 0, width: w, height: 160 * k };
  return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden style={{ alignItems: 'center' }}>
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 26 * k, backgroundColor: C.sky }} />
    <View style={{ width: w, height: 160 * k }}>
      <Svg style={layer} width={w} height={160 * k} viewBox="0 0 390 160">
        <Path d="M0 134 C60 92 120 96 190 118 C250 80 320 84 390 134 Z" fill={HILL} />
        <Path d="M212 134 V122 M232 134 V118" stroke={C.ink} strokeWidth={4} />
        <Path d="M212 84 L224 124 H200 Z M233 70 L247 120 H219 Z" fill="#2E6B5B" />
        <Path d="M0 134 C70 124 130 130 195 134 C260 138 330 126 390 134 V160 H0 Z" fill={C.sky} />
        <Hers /><Theirs />
      </Svg>
      <Animated.View style={[layer, { opacity: light }]}><Svg width={w} height={160 * k} viewBox="0 0 390 160"><Theirs lit /></Svg></Animated.View>
      <Animated.View style={{ position: 'absolute', left: 134 * k, top: 14 * k, width: 74 * k, height: 66 * k, opacity: pop.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateX: -30 * k }, { translateY: 28 * k }, { scale: pop }, { translateX: 30 * k }, { translateY: -28 * k }] }}>
        <Svg width={74 * k} height={66 * k} viewBox="0 0 74 66"><Path d="M16 2 H58 A14 14 0 0 1 72 16 V36 A14 14 0 0 1 58 50 H26 L6 64 L10 48 A14 14 0 0 1 2 36 V16 A14 14 0 0 1 16 2 Z" fill={C.white} /><Path d="M22 27 L33 38 L53 14" fill="none" stroke={C.ink} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" /></Svg>
      </Animated.View>
    </View>
  </View>;
}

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

export default function Welcome({ go }) {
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
        <View style={{ alignItems: 'center' }}><Link label="Bli med i en familie som er i gang" onPress={() => go('kode')} /></View>
      </View>
      <T center size={16} color={C.soft}>Alt bra? er ikke en trygghetsalarm. Ring 113 når det er fare for liv.</T>
    </View>
  </ScrollView>;
}
