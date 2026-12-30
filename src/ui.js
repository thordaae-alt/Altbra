import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

export const C = { ink: '#12303A', deep: '#0F3B47', sun: '#FFC93C', sky: '#DCEBF1', alarm: '#FF9A56', white: '#FFFFFF', soft: '#3B5660', line: '#C9DAE0' };
export const F = { r: 'AtkinsonHyperlegible_400Regular', b: 'AtkinsonHyperlegible_700Bold' };

export function T({ size = 20, bold, color = C.ink, center, style, children, ...p }) {
  return <Text {...p} style={[{ fontFamily: bold ? F.b : F.r, fontSize: size, lineHeight: Math.round(size * (size > 30 ? 1.12 : size > 25 ? 1.22 : 1.4)), color, textAlign: center ? 'center' : 'left' }, style]}>{children}</Text>;
}
export const H = (p) => <T bold size={38} accessibilityRole="header" {...p} />;

// Alt innhold kan rulles, slik at det ikke kuttes når mobilen er satt til ekstra stor skrift.
export function Screen({ bg = C.sky, children, center }) {
  const i = useSafeAreaInsets();
  return <ScrollView style={{ backgroundColor: bg }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag"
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
const min = (t) => { const [h, m] = t.split('.').map(Number); return h * 60 + m; };
const txt = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}.${String(n % 60).padStart(2, '0')}`;
// Sol for spørsmålet, bjelle for påminnelsen og telefon for varselet til familien.
const TimeIcon = ({ k }) => <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center' }}><Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
  {k === 'morning' ? <><Circle cx={12} cy={12} r={4.5} fill={C.ink} /><Path d="M12 2.500V5M12 19V21.500M2.500 12H5M19 12H21.500M5.300 5.300L7 7M17 17L18.700 18.700M5.300 18.700L7 17M17 7L18.700 5.300" stroke={C.ink} strokeWidth={2.4} strokeLinecap="round" /></>
    : k === 'deadline' ? <Path d="M4.500 17Q7 15 7 10a5 5 0 0 1 10 0Q17 15 19.500 17ZM9.500 19a2.500 2.500 0 0 0 5 0Z" fill={C.ink} />
      : <Path d="M8 2H16A2 2 0 0 1 18 4V20A2 2 0 0 1 16 22H8A2 2 0 0 1 6 20V4A2 2 0 0 1 8 2ZM8.500 5V17H15.500V5Z" fill={C.ink} fillRule="evenodd" />}</Svg></View>;
// Tre klokkeslett i rekkefølge. Knappene stopper der tidene ikke lenger henger sammen.
export function Times({ value, onChange, name }) {
  const m = min(value.morning), d = min(value.deadline), a = min(value.alert);
  const row = (key, label, now, low, high) => {
    const step = (n) => {
      const t = now + n; const v = { ...value, [key]: txt(t) };
      if (key === 'deadline') v.alert = txt(Math.min(23 * 60, a + n)); // behold avstanden til varselet
      onChange(v);
    };
    const B = ({ n, ok }) => <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${n < 0 ? 'tidligere' : 'senere'}`} disabled={!ok} onPress={() => step(n)}
      style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.deep, opacity: ok ? 1 : 0.25, alignItems: 'center', justifyContent: 'center' }}><T bold size={28} color={C.white} maxFontSizeMultiplier={1.1}>{n < 0 ? '−' : '+'}</T></Pressable>;
    return <View key={key} style={{ backgroundColor: '#FFEDB8', borderRadius: 20, padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><TimeIcon k={key} /><T bold size={18} style={{ flex: 1 }}>{label}</T></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <B n={-15} ok={now - 15 >= low} /><T bold size={38} accessibilityLiveRegion="polite">{txt(now)}</T><B n={15} ok={now + 15 <= high} /></View></View>;
  };
  return <View style={{ gap: 10 }}>
    {row('morning', `${name} får spørsmålet`, m, 5 * 60, d)}
    {row('deadline', `${name} får en påminnelse`, d, m, 22 * 60 + 45)}
    {row('alert', 'Dere får varsel', a, d + 15, Math.min(23 * 60, d + 240))}
  </View>;
}
const s = StyleSheet.create({
  btn: { borderWidth: 2, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8 },
  input: { minHeight: 60, borderWidth: 2, borderColor: C.ink, borderRadius: 16, paddingHorizontal: 16, backgroundColor: C.white, fontFamily: F.r, fontSize: 20, color: C.ink },
});
