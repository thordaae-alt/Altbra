// Demo uten server: alt ligger i minnet. Brukes bare når EXPO_PUBLIC_DEMO=1.
export function createDemo() {
  const day = '2026-12-30';
  const person = (o) => ({ id: String(Math.random()), senior: '', label: '', greet: false, morning: '08.00', deadline: '10.00', alert: '10.30', at: null, late: false, handled: null, greeting: null, from: null, from_: null, pause: null,
    phone: '', nName: '', nPhone: '', callButton: false, sms: [], family: ['Line'], old: Array(6).fill(null), ...o });
  let all = [person({ senior: 'Bjørg', label: 'Mamma', greeting: 'God morgen, mamma! Vi kommer på besøk lørdag.', from: 'Line', phone: '400 00 000', nName: 'naboen', nPhone: '400 00 001', family: ['Line', 'Anders'], old: ['08.20', '08.05', '10.09', '08.47', '08.15', '08.31'] })];
  let cur = all[0];
  const each = (k) => ({ set: (v) => all.forEach((p) => { p[k] = v; }), get: () => cur?.[k] });
  const s = Object.defineProperties({ role: 'senior', now: '08.12', guide: false }, { at: each('at'), handled: each('handled') });
  const status = (p) => p.pause && p.from_ <= day && p.pause >= day ? 'pause' : p.at ? 'ok' : s.now < p.deadline ? 'venter' : s.now < p.alert ? 'paminnet' : 'ikke_svart';
  const ok = async () => 'ok'; let paid = true; let flere = false;
  const add = (p) => { all = s.role === 'family' ? [...all, p] : [p]; cur = p; };
  return {
    demo: s,
    today: () => day,
    setCircle: (id) => { cur = all.find((p) => p.id === id) ?? all[0]; },
    circle: () => cur?.id,
    getState: async () => {
      if (!s.role) return { role: null };
      const c = s.role === 'senior' ? all[0] : cur; const st = status(c);
      const base = { role: s.role, status: !paid && !c.paired ? 'ikke_koblet' : st, day, seniorName: s.role === 'senior' && !c.greet ? c.senior : c.label, deadline: c.deadline, morning: c.morning, alertAt: c.alert, timesPending: false, pausedFrom: c.from_, pausedUntil: c.pause, checkedAt: c.at, canUndo: !!c.at, family: c.family, greeting: c.greeting, greetingFrom: c.from, callButton: c.callButton };
      if (s.role === 'senior') return base;
      return { ...base, pay: { on: true, covered: paid, ended: false, stops: null, until: '2027-01-13', trial: true, renews: true, yearly: false, mine: paid, flere, owner: true }, circleId: c.id, ownName: c.senior, greetLabel: c.greet, smsReady: false, smsContacts: c.sms, me: c.family[0], times: { morning: c.morning, deadline: c.deadline, alert: c.alert }, seniorPhone: c.phone || null, neighbourName: c.nName || null, neighbourPhone: c.nPhone || null, handledBy: c.handled, lastAnswer: c.old[5] ? `29.12 kl. ${c.old[5]}` : null,
        people: all.map((p) => ({ id: p.id, name: p.label, status: status(p), checkedAt: p.at, deadline: p.deadline, pausedUntil: p.pause, handledBy: p.handled })),
        phone: st === 'ikke_svart' ? { seen: '29.12 kl. 21.40', battery: 65 } : null,
        days: [...c.old, c.at].map((at, i) => ({ day: `2026-12-${24 + i}`, at, late: i === 2 || (i === 6 && c.late) })) };
    },
    createCircle: async (f) => { if (!s.role) paid = false; add(person({ ...f.times, senior: f.own.trim(), label: f.senior.trim() || f.own.trim(), greet: !!f.greetLabel, phone: f.phone, nName: f.nName, nPhone: f.nPhone, family: [f.me.trim()] })); s.role = 'family'; return 'ok'; },
    createCode: async () => '482913',
    join: async (code, name, consent) => { add(person({ senior: 'Bjørg', label: 'Mamma', family: consent ? ['Line', 'Anders'] : [name, 'Line'] })); s.role = consent ? 'senior' : 'family'; s.guide = consent; return 'ok'; },
    checkIn: async () => { const c = all[0]; c.at = s.now; c.late = s.now >= c.deadline; return 'ok'; },
    undo: async () => { all[0].at = null; return 'ok'; },
    heartbeat: ok,  requestCall: ok, savePushToken: ok,
    leave: async () => { all = s.role === 'family' ? all.filter((p) => p !== cur) : []; cur = all[0]; if (!cur) s.role = null; },
    takeAlert: async () => { cur.handled = cur.family[0]; },
    setTimes: async (t) => { Object.assign(cur, t); },
    setNames: async (own, label, greet) => { cur.greet = greet; cur.senior = own; cur.label = label || own; },
    setPhones: async (a, b, c) => { cur.phone = a; cur.nName = b; cur.nPhone = c; },
    setCallButton: async (on) => { cur.callButton = on; },
    addSms: async (name, phone) => { const n = phone.replace(/\D/g, '').replace(/^(00)?47(?=\d{8}$)/, ''); if (!/^[49]\d{7}$/.test(n)) return 'ugyldig_nummer'; cur.sms = [...cur.sms, { id: String(Date.now()), name, phone: '+47' + n }]; return 'ok'; },
    removeSms: async (id) => { cur.sms = cur.sms.filter((x) => x.id !== id); },
    setPause: async (from, until) => { cur.from_ = from; cur.pause = until; },
    sendPurchases: async ([sku]) => { if (sku.endsWith('flere')) flere = true; else paid = true; return { saved: 1 }; },
    sendGreeting: async (t) => { cur.greeting = t; cur.from = cur.family[0]; },
  };
}
