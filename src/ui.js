import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

export const C = { ink: '#12303A', deep: '#0F3B47', sun: '#FFC93C', sky: '#DCEBF1', alarm: '#FF9A56', white: '#FFFFFF', soft: '#3B5660', line: '#C9DAE0' };
export const F = { r: 'AtkinsonHyperlegible_400Regular', b: 'AtkinsonHyperlegible_700Bold' };

export function T({ size = 20, bold, color = C.ink, center, style, children, ...p }) {
  return <Text {...p} style={[{ fontFamily: bold ? F.b : F.r, fontSize: size, lineHeight: Math.round(size * (size > 30 ? 1.12 : 1.4)), color, textAlign: center ? 'center' : 'left' }, style]}>{children}</Text>;
}
export const H = (p) => <T bold size={38} accessibilityRole="header" {...p} />;

// Alt innhold kan rulles, slik at det ikke kuttes når mobilen er satt til ekstra stor skrift.
export function Screen({ bg = C.sky, children, center }) {
  const i = useSafeAreaInsets();
  return <ScrollView style={{ backgroundColor: bg }} keyboardShouldPersistTaps="handled"
    contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', alignItems: center ? 'center' : 'stretch', gap: 28, paddingHorizontal: 24, paddingTop: i.top + 28, paddingBottom: i.bottom + 24, width: '100%', maxWidth: 560, alignSelf: 'center' }}>{children}</ScrollView>;
}
export function Btn({ label, onPress, kind = 'light', busy, big, disabled }) {
  const k = { light: [C.white, C.ink, C.ink], dark: [C.deep, C.white, C.deep], sun: [C.sun, C.ink, C.sun], clear: ['transparent', C.ink, C.ink] }[kind];
  return <Pressable accessibilityRole="button" accessibilityState={{ busy: !!busy, disabled: !!disabled }} disabled={busy || disabled} onPress={onPress}
    style={({ pressed }) => [s.btn, { minHeight: big ? 72 : 60, backgroundColor: k[0], borderColor: k[2], opacity: pressed || disabled ? 0.6 : 1 }]}>
    {busy ? <ActivityIndicator color={k[1]} /> : <T bold center size={big ? 23 : 20} color={k[1]}>{label}</T>}
  </Pressable>;
}
export const Link = ({ label, onPress }) => <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 48, justifyContent: 'center' }}><T bold size={18} style={{ textDecorationLine: 'underline' }}>{label}</T></Pressable>;
export const Check = ({ size = 64, color = C.ink }) => <Svg width={size} height={size} viewBox="0 0 64 64" fill="none"><Path d="M12 34 L26 48 L52 18" stroke={color} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
export const Card = ({ bg = C.white, children, gap = 6 }) => <View style={{ backgroundColor: bg, borderRadius: 22, padding: 20, gap }}>{children}</View>;
export function Field({ label, hint, ...p }) {
  return <View style={{ gap: 6 }}><T bold size={19}>{label}</T>
    <TextInput accessibilityLabel={label} placeholderTextColor={C.soft} {...p} style={[s.input, p.style]} />
    {hint ? <T size={17} color={C.soft}>{hint}</T> : null}</View>;
}
export const Err = ({ children }) => children ? <View accessibilityLiveRegion="assertive" style={{ backgroundColor: C.alarm, borderRadius: 16, padding: 16 }}><T bold size={19}>{children}</T></View> : null;
export function Times({ value, onPick }) {
  return <View style={{ flexDirection: 'row', gap: 10 }}>{['09.00', '10.00', '11.00'].map((t) => {
    const on = t === value;
    return <Pressable key={t} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onPick(t)} style={[s.btn, { flex: 1, minHeight: 58, borderColor: C.ink, backgroundColor: on ? C.sun : C.white }]}><T bold size={19}>{t}</T></Pressable>;
  })}</View>;
}
const s = StyleSheet.create({
  btn: { borderWidth: 2, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8 },
  input: { minHeight: 60, borderWidth: 2, borderColor: C.ink, borderRadius: 16, paddingHorizontal: 16, backgroundColor: C.white, fontFamily: F.r, fontSize: 20, color: C.ink },
});
