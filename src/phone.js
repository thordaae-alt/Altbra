// Varsler og batteri. Alt her er tillegg: feiler noe, skal appen fortsatt virke.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Battery from 'expo-battery';
import { api, DEMO } from './api';
import { hello } from './times.mjs';

const web = Platform.OS === 'web';
if (!web) Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

if (!web) Notifications.setNotificationCategoryAsync('svar', [{ identifier: 'ALT_BRA', buttonTitle: 'Alt bra', options: { opensAppToForeground: true } }]).catch(() => {});

// «Alt bra» rett fra varselet. Appen åpnes, svaret sendes, og hun ser bekreftelsen.
export function onQuickAnswer(fn) {
  if (web) return () => {};
  const use = (r) => { if (r?.actionIdentifier === 'ALT_BRA') { Notifications.clearLastNotificationResponse(); fn(); } };
  use(Notifications.getLastNotificationResponse());
  const s = Notifications.addNotificationResponseReceivedListener(use);
  return () => s.remove();
}

export async function battery() {
  if (web) return null;
  try { const l = await Battery.getBatteryLevelAsync(); return l >= 0 ? Math.round(l * 100) : null; } catch { return null; }
}

// Returnerer true når varsler er slått på.
export async function setupNotifications(wantPush) {
  if (web || DEMO) return true;
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('varsler', { name: 'Varsler', importance: Notifications.AndroidImportance.MAX, sound: 'default' });
  let p = await Notifications.getPermissionsAsync();
  if (!p.granted && p.canAskAgain) p = await Notifications.requestPermissionsAsync();
  if (!p.granted) return false;
  if (wantPush) {
    const { data } = await Notifications.getDevicePushTokenAsync(); // Apples egen adresse til telefonen
    try { await api.savePushToken(data); } catch (e) { if (wantPush === 'viktig') throw e; } // hos den som bor alene er dette bare et tillegg
  }
  return true;
}

// Påminnelsene ligger på mammas egen telefon og virker derfor også uten nett.
// Planlegges 14 dager fram, og legges på nytt hver gang appen åpnes.
let running = Promise.resolve();
export function planReminders(state, level) {
  if (web || DEMO || state?.role !== 'senior') return;
  return running = running.then(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (state.status === 'av') return; // familien har stoppet tjenesten, da skal ikke telefonen spørre
    if (state.status === 'ok') await Notifications.dismissAllNotificationsAsync();
    const hm = (t) => t.split('.').map(Number);
    const at = (days, hh, mm) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hh, mm, 0, 0); return d; };
    const plan = (date, title, body, categoryIdentifier) => date > new Date() && Notifications.scheduleNotificationAsync({
      content: { title, body, sound: 'default', categoryIdentifier },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: 'varsler' },
    });
    for (let i = 0; i < 14; i++) {
      const d = at(i, ...hm(state.deadline)); const iso = d.toLocaleDateString('sv-SE');
      if (state.pausedUntil && iso >= state.pausedFrom && iso <= state.pausedUntil) continue;
      if (i === 0 && state.status === 'ok') continue;
      await plan(at(i, ...hm(state.morning)), `${hello(state.morning)}, ${state.seniorName}`, 'Går det bra? Trykk her.', 'svar');
      if (state.deadline !== state.morning) await plan(d, `${state.seniorName}, går det bra?`, 'Du har ikke svart ennå. Trykk her.', 'svar');
    }
    if (level != null && level <= 40) await plan(at(0, 20, 0), 'Husk å lade telefonen', 'Da virker den i morgen også.');
  }).catch((e) => console.warn('påminnelser', e));
}
