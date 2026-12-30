import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import Wheel from './Wheel';
import { moveTime, toMin, toText } from './times.mjs';
import { Btn, C, T } from './ui';

// Sol for spørsmålet, bjelle for påminnelsen og telefon for varselet til familien.
export const TimeIcon = ({ k, bg = C.sun }) => <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}><Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
  {k === 'morning' ? <><Circle cx={12} cy={12} r={4.5} fill={C.ink} /><Path d="M12 2.500V5M12 19V21.500M2.500 12H5M19 12H21.500M5.300 5.300L7 7M17 17L18.700 18.700M5.300 18.700L7 17M17 7L18.700 5.300" stroke={C.ink} strokeWidth={2.4} strokeLinecap="round" /></>
    : k === 'deadline' ? <Path d="M4.500 17Q7 15 7 10a5 5 0 0 1 10 0Q17 15 19.500 17ZM9.500 19a2.500 2.500 0 0 0 5 0Z" fill={C.ink} />
      : <Path d="M8 2H16A2 2 0 0 1 18 4V20A2 2 0 0 1 16 22H8A2 2 0 0 1 6 20V4A2 2 0 0 1 8 2ZM8.500 5V17H15.500V5Z" fill={C.ink} fillRule="evenodd" />}</Svg></View>;
// Trykk på klokkeslettet for å rulle på et hjul, eller juster et kvarter med + og −.
export default function Times({ value, onChange, name }) {
  const [open, setOpen] = useState(null);
  // Tidene slik de var da hjulet ble åpnet. Ruller man for langt og tilbake, blir ikke de andre tidene dratt med.
  const base = useRef(value);
  const d = toMin(value.deadline);
  const row = (key, label, low, high) => {
    const now = toMin(value[key]); const on = open === key;
    const set = (t) => { const v = moveTime(on ? base.current : value, key, t); if (!on) base.current = v; onChange(v); };
    const B = ({ n, ok }) => <Pressable accessibilityRole="button" accessibilityLabel={`${label}: et kvarter ${n < 0 ? 'tidligere' : 'senere'}`} disabled={!ok} onPress={() => set(now + n)}
      style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.deep, opacity: ok ? 1 : 0.25, alignItems: 'center', justifyContent: 'center' }}><T bold size={28} color={C.white} maxFontSizeMultiplier={1.1}>{n < 0 ? '−' : '+'}</T></Pressable>;
    return <View key={key} style={{ backgroundColor: '#FFEDB8', borderRadius: 20, padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><TimeIcon k={key} /><T bold size={18} style={{ flex: 1 }}>{label}</T></View>
      {on ? <><Wheel label={label} value={now} low={low} high={high} onChange={set} onClose={() => setOpen(null)} /><Btn kind="dark" label={`Velg ${toText(now)}`} onPress={() => setOpen(null)} /></>
        : <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <B n={-15} ok={now - 15 >= low} />
          <Pressable accessibilityRole="button" accessibilityLabel={`${label} klokken ${toText(now)}`} accessibilityHint="Trykk for å velge et annet klokkeslett" onPress={() => { base.current = value; setOpen(key); }}
            style={({ pressed }) => ({ flex: 1, maxWidth: 170, minHeight: 64, borderRadius: 16, borderWidth: 2, borderColor: C.ink, backgroundColor: pressed ? C.sun : C.white, alignItems: 'center', justifyContent: 'center' })}>
            <T bold size={32} maxFontSizeMultiplier={1.2}>{toText(now)}</T></Pressable>
          <B n={15} ok={now + 15 <= high} /></View>}
    </View>;
  };
  return <View style={{ gap: 10 }}>
    {row('morning', `${name} får spørsmålet`, 300, 1365)}
    {row('deadline', `${name} får en påminnelse`, toMin(value.morning), 1365)}
    {row('alert', 'Dere får varsel', d + 15, Math.min(1380, d + 240))}
  </View>;
}
