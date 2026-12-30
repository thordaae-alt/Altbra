import { Pressable, View } from 'react-native';
import { C, T } from './ui';

// Pårørende velger hvilket av navnene som står på telefonen til den som svarer.
export default function NameChoice({ own, label, useLabel, onChange }) {
  const a = own.trim(); const b = label.trim();
  if (!a || !b || a === b) return null;
  return <View accessibilityRole="radiogroup" style={{ gap: 8 }}><T bold size={19}>Hva skal stå på telefonen til {a}?</T>
    {[[false, a], [true, b]].map(([v, n]) => { const on = useLabel === v; return <Pressable key={String(v)} accessibilityRole="radio" accessibilityLabel={`${n}, går det bra?`} accessibilityState={{ checked: on }} onPress={() => onChange(v)}
      style={{ minHeight: 60, borderRadius: 18, borderWidth: 2, borderColor: C.deep, backgroundColor: on ? C.sun : C.white, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.deep, alignItems: 'center', justifyContent: 'center' }}>{on ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: C.deep }} /> : null}</View>
      <T bold={on} size={19} style={{ flex: 1 }}>{n}, går det bra?</T></Pressable>; })}</View>;
}
