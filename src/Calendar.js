import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { C, T } from './ui';

const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const UKE = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const utc = (iso) => new Date(iso + 'T12:00:00Z');
export const plusDays = (iso, n) => { const d = utc(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const longDate = (iso) => { const d = utc(iso); return `${UKE[d.getUTCDay()]} ${d.getUTCDate()}. ${MND[d.getUTCMonth()]}`; };

// Første trykk velger første dag, andre trykk siste dag. Samme dag to ganger gir én dag.
export default function Calendar({ today, from, until, onChange }) {
  const [month, setMonth] = useState((from ?? today).slice(0, 7));
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1, 12)); const count = new Date(Date.UTC(y, m, 0, 12)).getUTCDate();
  const blanks = (first.getUTCDay() + 6) % 7; const last = plusDays(today, 365);
  const move = (n) => setMonth(new Date(Date.UTC(y, m - 1 + n, 1, 12)).toISOString().slice(0, 7));
  const pick = (iso) => { if (from && !until && iso >= from && iso <= plusDays(from, 180)) onChange(from, iso); else onChange(iso, null); };
  const cells = [...Array(blanks).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);
  const Arrow = ({ n, ok, label }) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!ok} onPress={() => move(n)} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white, opacity: ok ? 1 : 0.3 }}><T bold size={26} maxFontSizeMultiplier={1.1}>{n < 0 ? '‹' : '›'}</T></Pressable>;
  return <View style={{ backgroundColor: C.sky, borderRadius: 20, padding: 14, gap: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Arrow n={-1} label="Forrige måned" ok={month > today.slice(0, 7)} /><T bold size={20}>{MND[m - 1]} {y}</T><Arrow n={1} label="Neste måned" ok={month < last.slice(0, 7)} /></View>
    <View style={{ flexDirection: 'row' }}>{['ma', 'ti', 'on', 'to', 'fr', 'lø', 'sø'].map((d) => <T key={d} center size={15} color={C.soft} maxFontSizeMultiplier={1.1} style={{ flex: 1 }}>{d}</T>)}</View>
    {Array.from({ length: cells.length / 7 }, (_, r) => <View key={r} style={{ flexDirection: 'row' }}>{cells.slice(r * 7, r * 7 + 7).map((iso, k) => {
      if (!iso) return <View key={k} style={{ flex: 1, height: 46 }} />;
      const off = iso < today || iso > last; const end = iso === from || iso === until; const mid = from && until && iso > from && iso < until;
      return <Pressable key={k} accessibilityRole="button" accessibilityLabel={longDate(iso)} accessibilityState={{ disabled: off, selected: !!(end || mid) }} disabled={off} onPress={() => pick(iso)}
        style={{ flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: end ? 14 : 0, backgroundColor: end ? C.deep : mid ? C.sun : 'transparent', opacity: off ? 0.35 : 1 }}>
        <T bold={!!(end || mid || iso === today)} size={18} color={end ? C.white : C.ink} maxFontSizeMultiplier={1.1} style={iso === today && !end ? { textDecorationLine: 'underline' } : null}>{Number(iso.slice(8))}</T></Pressable>;
    })}</View>)}
  </View>;
}
