// Kjøp gjennom App Store. Et kjøp gjelder først når serveren har kontrollert Apples signatur.
import { ErrorCode, deepLinkToSubscriptions, fetchProducts, finishTransaction, getAvailablePurchases, initConnection, isEligibleForIntroOfferIOS, purchaseErrorListener, purchaseUpdatedListener, requestPurchase, restorePurchases } from 'expo-iap';
import { api } from './api';

export const SKU = { month: 'no.altbra.maaned', year: 'no.altbra.aar', flere: 'no.altbra.flere' };
let waiting = null; let ready = null; let onChange = () => {};
const done = (err, r) => { const w = waiting; waiting = null; if (w) err ? w.reject(err) : w.resolve(r); };

async function receive(p) {
  if (p.purchaseState === 'pending') return done(null, 'venter');
  const { saved } = await api.sendPurchases([p.purchaseToken]);
  if (!saved) throw new Error('ikke_bekreftet');
  await finishTransaction({ purchase: p, isConsumable: false }); // først nå er Apple ferdig med kjøpet
  if (waiting?.sku === p.productId) done(null, 'ok');
  onChange();
}
function start() {
  ready ??= (async () => {
    purchaseUpdatedListener((p) => { receive(p).catch((e) => { console.warn('kjøp', e); if (waiting?.sku === p.productId) done(new Error('ikke_bekreftet')); }); });
    purchaseErrorListener((e) => e.code === ErrorCode.UserCancelled ? done(null, 'avbrutt') : e.code === ErrorCode.DeferredPayment || e.code === ErrorCode.Pending ? done(null, 'venter') : done(new Error('butikk')));
    if (!await initConnection()) throw new Error('butikk');
  })().catch((e) => { ready = null; throw e; });
  return ready;
}
const tidy = (p) => p.displayPrice.replace(/[,.]00(?!\d)/, '');
export async function products() {
  await start();
  const [subs, one] = await Promise.all([fetchProducts({ skus: [SKU.month, SKU.year], type: 'subs' }), fetchProducts({ skus: [SKU.flere], type: 'in-app' })]);
  const m = subs?.find((x) => x.id === SKU.month), y = subs?.find((x) => x.id === SKU.year), f = one?.find((x) => x.id === SKU.flere);
  // Prøvetiden vises bare til dem Apple faktisk gir den til.
  const trial = m?.subscriptionGroupIdIOS ? await isEligibleForIntroOfferIOS(m.subscriptionGroupIdIOS).catch(() => false) : false;
  return { month: m && tidy(m), year: y && tidy(y), flere: f && tidy(f), trial };
}
export async function buy(sku) {
  await start(); const uid = await api.uid();
  if (waiting) done(null, 'avbrutt');
  return new Promise((resolve, reject) => {
    waiting = { sku, resolve, reject };
    requestPurchase({ request: { apple: { sku, appAccountToken: uid } }, type: sku === SKU.flere ? 'in-app' : 'subs' }).catch((e) => done(e?.code === ErrorCode.UserCancelled ? null : new Error('butikk'), 'avbrutt'));
  });
}
const send = async () => { const t = (await getAvailablePurchases()).map((p) => p.purchaseToken).filter(Boolean); return t.length ? (await api.sendPurchases(t)).saved : 0; };
export async function restore() { await start(); await restorePurchases(); return send(); }
// Ved oppstart: fanger opp kjøp som ble avbrutt av dårlig nett, og fornyelser serveren ikke har hørt om.
let synced = false;
export async function sync(changed) { onChange = changed; if (synced) return; synced = true; try { await start(); if (await send()) changed(); } catch (e) { synced = false; console.warn('butikk', e); } }
export const manage = () => deepLinkToSubscriptions();
