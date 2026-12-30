// Regler for de tre klokkeslettene. De samme gjelder i databasen (private.check_times).
export const toMin = (t) => { const [h, m] = t.split('.').map(Number); return h * 60 + m; };
export const toText = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}.${String(n % 60).padStart(2, '0')}`;
const within = (n, low, high) => Math.min(high, Math.max(low, n));
// Flytter ett klokkeslett. Påminnelsen og varselet følger med når de må, så rekkefølgen alltid stemmer.
export function moveTime(value, key, t) {
  let m = toMin(value.morning), d = toMin(value.deadline), a = toMin(value.alert); const wait = a - d, gap = d - m;
  if (key === 'morning') { m = within(t, 300, 1365); if (m > d) { d = within(m + gap, m, 1365); a = d + wait; } }
  if (key === 'deadline') { d = within(t, m, 1365); a = d + wait; }
  if (key === 'alert') a = t;
  a = within(a, d + 15, Math.min(1380, d + 240));
  return { ...value, morning: toText(m), deadline: toText(d), alert: toText(a) };
}
// Hilsenen i spørsmålet følger klokkeslettet familien har valgt.
export const hello = (t) => { const n = toMin(t); return n < 600 ? 'God morgen' : n < 1080 ? 'God dag' : 'God kveld'; };
