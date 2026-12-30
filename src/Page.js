// Felles utseende for innstillingene: gult felt øverst med samme myke bakke som på forsiden, og en rolig liste under.
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { C, H, T } from './ui';

export default function Page({ title, back, onBack, band, foot, tone = C.sun, children }) {
  const i = useSafeAreaInsets(); const { width } = useWindowDimensions(); const col = { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 24 };
  return <ScrollView bounces={false} style={{ backgroundColor: C.white }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1, paddingBottom: i.bottom + 24 }}>
    <View style={{ backgroundColor: tone, paddingTop: i.top + 8 }}><View style={[col, { gap: 6, paddingBottom: 8 }]}>
      <Pressable accessibilityRole="button" onPress={onBack} hitSlop={8} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, alignSelf: 'flex-start', opacity: pressed ? 0.5 : 1 })}>
        <Svg width={12} height={20} viewBox="0 0 12 20"><Path d="M10 2 L2 10 L10 18" fill="none" stroke={C.ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /></Svg><T bold size={19}>{back}</T></Pressable>
      <H size={36}>{title}</H>{band}</View></View>
    <Svg width={width} height={22} viewBox="0 0 390 22" preserveAspectRatio="none"><Path d="M0 0H390V6C320 22 250 20 180 12C110 4 60 6 0 16Z" fill={tone} /></Svg>
    <View style={[col, { flexGrow: 1, justifyContent: 'space-between', gap: 32, paddingTop: 14 }]}><View style={{ gap: 20 }}>{children}</View>{foot}</View>
  </ScrollView>;
}

const L = { stroke: C.ink, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }; const S = { ...L, fill: C.sun };
const ICON = {
  pause: <><Rect x={4} y={6} width={20} height={18} rx={3} {...S} /><Path d="M4 12H24M9.500 3V8M18.500 3V8M11.500 15.500V20.500M16.500 15.500V20.500" {...L} /></>,
  navn: <><Circle cx={14} cy={9.500} r={5} {...S} /><Path d="M4.500 24.500C5 18.500 9 17 14 17S23 18.500 23.500 24.500Z" {...S} /></>,
  telefon: <Path d="M8.500 4H11.500L13 10L10.500 12Q12 15.800 16 17.500L18 15L24 16.500V19.500Q24 24 19.500 24Q4 22.500 4 8.500Q4 4 8.500 4Z" {...S} />,
  varsel: <><Path d="M5 20Q8 17.500 8 12a6 6 0 0 1 12 0Q20 17.500 23 20Z" {...S} /><Path d="M11.500 23.500a2.700 2.700 0 0 0 5 0" {...L} /></>,
  ring: <Path d="M7 4H21A3 3 0 0 1 24 7V16A3 3 0 0 1 21 19H13L7.500 24V19H7A3 3 0 0 1 4 16V7A3 3 0 0 1 7 4ZM9 10H19M9 14H15" {...S} />,
  ny: <><Rect x={8} y={3} width={12} height={22} rx={3} {...S} /><Path d="M12.500 21.500H15.500" {...L} /></>,
  kort: <><Rect x={3} y={6} width={22} height={16} rx={3} {...S} /><Path d="M3 11.500H25M7 17.500H12" {...L} /></>,
  flere: <><Path d="M3 14L10.500 7L18 14M5.500 12V23H15.500V12" {...S} /><Path d="M22.500 13V21M18.500 17H26.500" {...L} /></>,
  sms: <Path d="M6 5H22A2.500 2.500 0 0 1 24.500 7.500V17A2.500 2.500 0 0 1 22 19.500H14L8 24V19.500H6A2.500 2.500 0 0 1 3.500 17V7.500A2.500 2.500 0 0 1 6 5Z" {...S} />,
};
export const Group = ({ title, children }) => <View><T bold size={24} accessibilityRole="header" style={{ marginBottom: 2 }}>{title}</T>{children}</View>;
// Verdien står under navnet, så den får plass også med stor skrift.
export function Item({ icon, label, value, onPress, right, last }) {
  const body = <><Svg width={30} height={30} viewBox="0 0 28 28">{ICON[icon]}</Svg>
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingVertical: 11, borderBottomWidth: last ? 0 : 1, borderColor: C.line }}>
      <View style={{ flex: 1 }}><T bold size={19} style={{ lineHeight: 25 }}>{label}</T>{value ? <T size={17} color={C.soft} style={{ lineHeight: 23 }}>{value}</T> : null}</View>
      {right ?? <Svg width={9} height={16} viewBox="0 0 12 20"><Path d="M2 2 L10 10 L2 18" fill="none" stroke={C.soft} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /></Svg>}</View></>;
  const row = { flexDirection: 'row', alignItems: 'center', gap: 16 };
  return right ? <View style={row}>{body}</View> : <Pressable accessibilityRole="button" accessibilityLabel={value ? `${label}: ${value}` : label} onPress={onPress} style={({ pressed }) => [row, { opacity: pressed ? 0.5 : 1 }]}>{body}</Pressable>;
}
// Linjer som på en kvittering.
export const Line = ({ a, b, last }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 16, paddingVertical: 13, borderBottomWidth: last ? 0 : 1, borderColor: C.line }}><T size={19} color={C.soft}>{a}</T><T bold size={19} style={{ flexShrink: 1 }}>{b}</T></View>;
