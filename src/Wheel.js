// iPhones eget rullehjul for klokkeslett. Tiden er minutter etter midnatt.
import { Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { C } from './ui';

const date = (n) => new Date(2026, 0, 15, Math.floor(n / 60), n % 60);
export default function Wheel({ value, low, high, onChange, onClose, label }) {
  return <DateTimePicker mode="time" display="spinner" value={date(value)} minimumDate={date(low)} maximumDate={date(high)} minuteInterval={5} is24Hour locale="nb-NO" themeVariant="light" textColor={C.ink}
    accessibilityLabel={label} style={{ alignSelf: 'stretch', height: 190 }}
    onChange={(e, d) => { if (Platform.OS === 'android') onClose(); if (d && e.type !== 'dismissed') onChange(d.getHours() * 60 + d.getMinutes()); }} />;
}
