// Demo uten server: alt ligger i minnet. Brukes bare når EXPO_PUBLIC_DEMO=1.
export function createDemo() {
  const s = { role: 'senior', now: '08.12', senior: 'Bjørg', morning: '08.00', deadline: '10.00', alert: '10.30', at: null, late: false, handled: null, greeting: 'God morgen, mamma! Vi kommer på besøk lørdag.', from: 'Line', pause: null, callButton: false, sms: [] };
  const day = '2026-12-30';
  const status = () => s.pause ? 'pause' : s.at ? 'ok' : s.now < s.deadline ? 'venter' : s.now < s.alert ? 'paminnet' : 'ikke_svart';
  const ok = async () => 'ok';
  return {
    demo: s,
    today: () => day,
    getState: async () => {
      if (!s.role) return { role: null };
      const st = status();
      const base = { role: s.role, status: st, day, seniorName: s.role === 'senior' ? s.senior : 'Mamma', deadline: s.deadline, morning: s.morning, alertAt: s.alert, timesPending: false, pausedUntil: s.pause, checkedAt: s.at, canUndo: !!s.at, family: ['Line', 'Anders'], greeting: s.greeting, greetingFrom: s.from, callButton: s.callButton };
      if (s.role === 'senior') return base;
      const old = ['08.20', '08.05', '10.09', '08.47', '08.15', '08.31'];
      return { ...base, smsReady: true, smsContacts: s.sms, me: 'Line', times: { morning: s.morning, deadline: s.deadline, alert: s.alert }, seniorPhone: null, neighbourName: 'Kari', neighbourPhone: null, handledBy: s.handled, lastAnswer: '29.12 kl. 08.31',
        phone: st === 'ikke_svart' ? { seen: '29.12 kl. 21.40', battery: 65 } : null,
        days: [...old, s.at].map((at, i) => ({ day: `2026-12-${24 + i}`, at, late: i === 2 || (i === 6 && s.late) })) };
    },
    createCircle: async (f) => { s.role = 'family'; Object.assign(s, f.times); }, createCode: async () => '482913',
    join: async (code, name, consent) => { s.role = consent ? 'senior' : 'family'; s.guide = consent; s.at = null; return 'ok'; },
    checkIn: async () => { s.at = s.now; s.late = s.now >= s.deadline; return 'ok'; },
    undo: async () => { s.at = null; return 'ok'; },
    heartbeat: ok, requestCall: ok, savePushToken: ok,
    leave: async () => { s.role = null; },
    takeAlert: async () => { s.handled = 'Line'; },
    setTimes: async (t) => { Object.assign(s, t); },
    setCallButton: async (on) => { s.callButton = on; },
    addSms: async (name, phone) => { const n = phone.replace(/\D/g, '').replace(/^(00)?47(?=\d{8}$)/, ''); if (!/^[49]\d{7}$/.test(n)) return 'ugyldig_nummer'; s.sms = [...s.sms, { id: String(Date.now()), name, phone: '+47' + n }]; return 'ok'; },
    removeSms: async (id) => { s.sms = s.sms.filter((x) => x.id !== id); },
    setPause: async (d) => { s.pause = d; },
    sendGreeting: async (t) => { s.greeting = t; s.from = 'Line'; },
  };
}
