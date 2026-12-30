import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { C } from './ui';

export const RED = '#B23A2B'; const REDLINE = '#97301F'; const HILL = '#F4B51E';
const Pane = ({ x, y, w = 18, h = 20, lit }) => <G><Rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} fill={C.white} /><Rect x={x} y={y} width={w} height={h} fill={lit ? C.sun : '#8FB4C2'} /><Path d={`M${x + w / 2} ${y}V${y + h}M${x} ${y + h / 2}H${x + w}`} stroke={C.white} strokeWidth={2} /></G>;

// Det røde huset er hennes. Det blå er familiens.
const Hers = ({ lit = true }) => <G>
  <Rect x={104} y={48} width={11} height={24} fill={C.ink} />
  <Path d="M46 88 L86 54 L126 88 V136 H46 Z" fill={RED} />
  <Path d="M58 80V136M70 70V136M82 60V136M94 62V136M106 72V136M116 80V136" stroke={REDLINE} strokeWidth={1.5} />
  <Path d="M39 92 L86 52 L133 92" fill="none" stroke={C.ink} strokeWidth={8} strokeLinejoin="round" strokeLinecap="round" />
  <Rect x={58} y={102} width={19} height={34} fill={C.white} /><Rect x={61} y={105} width={13} height={31} fill={C.deep} /><Circle cx={71} cy={121} r={1.5} fill={C.sun} />
  <Pane x={93} y={101} lit={lit} />
</G>;
const Theirs = ({ lit, roof = C.white }) => <G>
  <Path d="M268 74 L304 42 L340 74 V136 H268 Z" fill={C.deep} />
  <Path d="M261 78 L304 40 L347 78" fill="none" stroke={roof} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />
  <Pane x={281} y={76} lit={lit} /><Pane x={310} y={76} lit={lit} /><Pane x={281} y={108} lit={lit} />
  <Rect x={310} y={105} width={19} height={31} fill={C.white} /><Rect x={313} y={108} width={13} height={28} fill={RED} />
</G>;

// answered: hun har svart, og lyset er på hos begge. Ellers er det stille og mørkt i vinduene.
export default function Scene({ answered = true, hill = HILL }) {
  const w = Math.min(useWindowDimensions().width, 560); const k = w / 390;
  const pop = useRef(new Animated.Value(0)).current; const light = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let on = true; pop.setValue(0); light.setValue(0); if (!answered) return;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((still) => {
      if (!on) return;
      if (still) { pop.setValue(1); light.setValue(1); return; }
      // Hun svarer, og så tennes lyset hos familien. Skjer én gang.
      Animated.sequence([Animated.delay(450), Animated.spring(pop, { toValue: 1, friction: 5, tension: 70, useNativeDriver: true }), Animated.timing(light, { toValue: 1, duration: 350, useNativeDriver: true })]).start();
    });
    return () => { on = false; };
  }, [answered]);
  const layer = { position: 'absolute', left: 0, top: 0, width: w, height: 160 * k };
  return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden style={{ alignItems: 'center' }}>
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 26 * k, backgroundColor: C.sky }} />
    <View style={{ width: w, height: 160 * k }}>
      <Svg style={layer} width={w} height={160 * k} viewBox="0 0 390 160">
        <Path d="M0 134 C60 92 120 96 190 118 C250 80 320 84 390 134 Z" fill={hill} />
        <Path d="M212 134 V122 M232 134 V118" stroke={C.ink} strokeWidth={4} />
        <Path d="M212 84 L224 124 H200 Z M233 70 L247 120 H219 Z" fill="#2E6B5B" />
        <Path d="M0 134 C70 124 130 130 195 134 C260 138 330 126 390 134 V160 H0 Z" fill={C.sky} />
        <Hers lit={answered} /><Theirs roof={answered ? C.white : '#8FB4C2'} />
      </Svg>
      <Animated.View style={[layer, { opacity: light }]}><Svg width={w} height={160 * k} viewBox="0 0 390 160"><Theirs lit /></Svg></Animated.View>
      <Animated.View style={{ position: 'absolute', left: 134 * k, top: 14 * k, width: 74 * k, height: 66 * k, opacity: pop.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateX: -30 * k }, { translateY: 28 * k }, { scale: pop }, { translateX: 30 * k }, { translateY: -28 * k }] }}>
        <Svg width={74 * k} height={66 * k} viewBox="0 0 74 66"><Path d="M16 2 H58 A14 14 0 0 1 72 16 V36 A14 14 0 0 1 58 50 H26 L6 64 L10 48 A14 14 0 0 1 2 36 V16 A14 14 0 0 1 16 2 Z" fill={C.white} /><Path d="M22 27 L33 38 L53 14" fill="none" stroke={C.ink} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" /></Svg>
      </Animated.View>
    </View>
  </View>;
}
