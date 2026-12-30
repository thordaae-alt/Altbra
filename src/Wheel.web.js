// Bare for demoen i nettleseren: et hjul som ligner på det iPhone har.
import { useEffect, useRef } from 'react';
import { C, F } from './ui';

const ROW = 40;
function Column({ items, index, onPick, label }) {
  const ref = useRef(null); const wait = useRef(null);
  useEffect(() => { const el = ref.current; if (Math.round(el.scrollTop / ROW) !== index) el.scrollTop = index * ROW; }, [index]);
  useEffect(() => () => clearTimeout(wait.current), []);
  return <div ref={ref} role="listbox" aria-label={label} tabIndex={0} onScroll={() => { clearTimeout(wait.current); wait.current = setTimeout(() => { if (ref.current) onPick(Math.round(ref.current.scrollTop / ROW)); }, 120); }}
    style={{ height: ROW * 5, width: 84, overflowY: 'scroll', scrollSnapType: 'y mandatory', scrollbarWidth: 'none', overscrollBehavior: 'contain' }}>
    <div style={{ height: ROW * 2 }} />{items.map((x, i) => <div key={x} role="option" aria-selected={i === index} onClick={() => onPick(i)}
      style={{ height: ROW, lineHeight: ROW + 'px', scrollSnapAlign: 'center', textAlign: 'center', fontFamily: F.b, fontSize: i === index ? 28 : 23, color: C.ink, opacity: i === index ? 1 : 0.4, cursor: 'pointer' }}>{x}</div>)}<div style={{ height: ROW * 2 }} /></div>;
}
const two = (n) => String(n).padStart(2, '0');
export default function Wheel({ value, low, high, onChange }) {
  const h = Math.floor(value / 60), m = value % 60; const now = useRef(value); now.current = value;
  const set = (n) => { const v = Math.min(high, Math.max(low, n)); if (v !== now.current) onChange(v); };
  const mins = Array.from({ length: 12 }, (_, i) => i * 5);
  return <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', gap: 8 }}>
    <div style={{ position: 'absolute', left: 0, right: 0, top: ROW * 2, height: ROW, borderRadius: 12, background: C.sun }} />
    <div style={{ position: 'relative', display: 'flex', gap: 8 }}>
      <Column label="Time" items={Array.from({ length: 24 }, (_, i) => two(i))} index={h} onPick={(i) => set(i * 60 + (now.current % 60))} />
      <Column label="Minutt" items={mins.map(two)} index={Math.round(m / 5)} onPick={(i) => set(Math.floor(now.current / 60) * 60 + i * 5)} /></div></div>;
}
