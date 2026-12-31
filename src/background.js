// Stille signal fra serveren: telefonen til den som bor alene henter nye tider og navn selv.
// Lyden er av, ingenting vises, og det telles ikke som at appen er brukt.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';
import { api, DEMO, CONFIGURED } from './api';
import { battery, planReminders } from './phone';

const TASK = 'altbra-hent-endringer';
TaskManager.defineTask(TASK, async () => {
  // Er appen åpen, henter den endringene selv.
  if (DEMO || !CONFIGURED || AppState.currentState === 'active') return Notifications.BackgroundNotificationTaskResult.NoData;
  try {
    let s = await api.getState();
    if (s.role !== 'senior') return Notifications.BackgroundNotificationTaskResult.NoData;
    if (s.timesPending) s = await api.syncTimes();
    await planReminders(s, await battery());
    await AsyncStorage.setItem('state', JSON.stringify(s));
    return Notifications.BackgroundNotificationTaskResult.NewData;
  } catch (e) { console.warn('stille signal', e); return Notifications.BackgroundNotificationTaskResult.Failed; }
});
Notifications.registerTaskAsync(TASK).catch((e) => console.warn('stille signal', e));
