// Velger mellom ekte kjøp og prøveversjonen.
import { DEMO } from './api';
import * as demo from './storeDemo';
import * as real from './store';
export const SKU = demo.SKU;
const pick = (name) => (...a) => (DEMO ? demo : real)[name](...a);
export const products = pick('products'); export const buy = pick('buy'); export const restore = pick('restore'); export const sync = pick('sync'); export const manage = pick('manage');
