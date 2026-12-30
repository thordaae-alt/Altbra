// Demo uten server: alt ligger i minnet. Brukes bare når EXPO_PUBLIC_DEMO=1.
export function createDemo() {
  const s = { role: 'senior', now: '08.12', senior: 'Bjørg', deadline: '10.00', at: null, late: false, handled: null, greeting: 'God morgen, mamma! Vi kommer på besøk lørdag.', from: 'Line', pause: null };
  const day = '2026-12-30';
  const plus30 = (t) => { const [h, m] = t.split('.').map(Number); const x = h * 60 + m + 30; return `${String(Math.floor(x / 60)).padStart(2, '0')}.${String(x % 60).padStart(2, '0')}`; };
  const status = () => s.pause ? 'pause' : s.at ? 'ok' : s.now < s.deadline ? 'venter' : s.now < plus30(s.deadline) ? 'paminnet' : 'ikke_svart';
  const ok = async () => 'ok';
  return {
    demo: s,
    today: () => day,
    getState: async () => {
      if (!s.role) return { role: null };
      const st = status();
      const base = { role: s.role, status: st, day, seniorName: s.role === 'senior' ? s.senior : 'Mamma', deadline: s.deadline, alertAt: plus30(s.deadline), pausedUntil: s.pause, checkedAt: s.at, canUndo: !!s.at, family: ['Line', 'Anders'], greeting: s.greeting, greetingFrom: s.from };
      if (s.role === 'senior') return base;
      const old = ['08.20', '08.05', '10.09', '08.47', '08.15', '08.31'];
      return { ...base, me: 'Line', seniorPhone: null, neighbourName: 'Kari', neighbourPhone: null, handledBy: s.handled, lastAnswer: '29.12 kl. 08.31',
        phone: st === 'ikke_svart' ? { seen: '29.12 kl. 21.40', battery: 65 } : null,
        days: [...old, s.at].map((at, i) => ({ day: `2026-12-${24 + i}`, at, late: i === 2 || (i === 6 && s.late) })) };
    },
    createCircle: ok, createCode: async () => '482913', join: ok,
    checkIn: async () => { s.at = s.now; s.late = s.now >= s.deadline; return 'ok'; },
    undo: async () => { s.at = null; return 'ok'; },
    heartbeat: ok, requestCall: ok, savePushToken: ok,
    leave: async () => { s.role = null; },
    takeAlert: async () => { s.handled = 'Line'; },
    setDeadline: async (t) => { s.deadline = t; },
    setPause: async (d) => { s.pause = d; },
    sendGreeting: async (t) => { s.greeting = t; s.from = 'Line'; },
  };
}
