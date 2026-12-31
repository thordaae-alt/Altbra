// Fyller ut App Store Connect for Alt bra? gjennom Apples eget API. Kan kjøres flere ganger.
// Rører bare appen no.altbra.app, og sender aldri noe til godkjenning.
import crypto from 'node:crypto'; import fs from 'node:fs';
const { ASC_KEY, KID, ISS, MODE = 'les' } = process.env; const BUNDLE = 'no.altbra.app';
const b = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const token = () => { const n = Math.floor(Date.now() / 1000); const d = `${b({ alg: 'ES256', kid: KID, typ: 'JWT' })}.${b({ iss: ISS, iat: n - 10, exp: n + 900, aud: 'appstoreconnect-v1' })}`; return `${d}.${crypto.sign('sha256', Buffer.from(d), { key: ASC_KEY.replace(/\r/g, ''), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`; };
export async function api(method, path, body) {
  for (let i = 0; ; i++) {
    const r = await fetch(path.startsWith('http') ? path : 'https://api.appstoreconnect.apple.com' + path, { method, headers: { authorization: 'Bearer ' + token(), 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    if ((r.status === 429 || r.status >= 500) && i < 4) { await new Promise((x) => setTimeout(x, 3000 * (i + 1))); continue; }
    const t = await r.text(); if (!r.ok) { let e; try { e = JSON.parse(t).errors.map((x) => `${x.code}: ${x.detail}${x.source ? ' ' + JSON.stringify(x.source) : ''}${x.meta ? ' ' + JSON.stringify(x.meta).slice(0, 700) : ''}`).join(' | '); } catch { e = t.slice(0, 300); } throw new Error(`${method} ${path.slice(0, 90)} ${r.status} ${e}`); }
    return t ? JSON.parse(t) : {};
  }
}
export const get = (p) => api('GET', p); const rel = (type, id) => ({ data: { type, id } });
export const post = (path, type, attributes, relationships, included) => api('POST', path, { data: { type, attributes, relationships }, included });
export const patch = (path, type, id, attributes, relationships) => api('PATCH', path, { data: { type, id, attributes, relationships } });
let bad = 0; export const step = async (n, f) => { try { const r = await f(); console.log('OK  ', n, typeof r === 'string' ? r : ''); return r; } catch (e) { bad++; console.log('FEIL', n, '-', e.message); } };

const app = (await get(`/v1/apps?filter[bundleId]=${BUNDLE}`)).data.find((x) => x.attributes.bundleId === BUNDLE); if (!app) throw new Error('fant ikke appen');
const infos = (await get(`/v1/apps/${app.id}/appInfos?include=appInfoLocalizations,primaryCategory,ageRatingDeclaration`)); const versions = (await get(`/v1/apps/${app.id}/appStoreVersions?include=appStoreVersionLocalizations,build,appStoreReviewDetail`));
const builds = (await get(`/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=5`)).data; const groups = await get(`/v1/apps/${app.id}/subscriptionGroups?include=subscriptions`); const iaps = (await get(`/v1/apps/${app.id}/inAppPurchasesV2`)).data;
if (MODE === 'les') {
  console.log(JSON.stringify({ app: app.attributes, infos: infos.data.map((x) => [x.id, x.attributes]), incl: infos.included?.map((x) => [x.type, x.id, x.attributes]), versions: versions.data.map((x) => [x.id, x.attributes]), vincl: versions.included?.map((x) => [x.type, x.id, x.attributes]), builds: builds.map((x) => [x.id, x.attributes.version, x.attributes.processingState, x.attributes.expired]), groups: groups.data.map((x) => x.attributes), subs: groups.included?.map((x) => [x.id, x.attributes]), iaps: iaps.map((x) => [x.id, x.attributes]) }, null, 1));
  for (const g of groups.data) { console.log('GRUPPE', JSON.stringify((await get(`/v1/subscriptionGroups/${g.id}/subscriptionGroupLocalizations`)).data.map((x) => x.attributes))); }
  for (const x of groups.included ?? []) {
    const full = await get(`/v1/subscriptions/${x.id}`); console.log('ABO', JSON.stringify(full.data.attributes), Object.keys(full.data.relationships).join(' '));
    for (const k of Object.keys(full.data.relationships)) { const u = full.data.relationships[k].links?.related; if (!u || /pricePoints|group$/i.test(k)) continue; const r = await get(u).catch((e) => ({ data: e.message.slice(0, 160) })); console.log('  ', k, JSON.stringify(Array.isArray(r.data) ? r.data.slice(0, 4).map((y) => [y.id.slice(0, 60), y.attributes]) : r.data?.attributes ?? r.data).slice(0, 700)); }
  }
  process.exit(0);
}

// ---------- Kjøp ----------
const upload = async (type, path, relName, relType, id, file) => { // Apples opplasting i tre steg
  const buf = fs.readFileSync(new URL(file, import.meta.url)); const r = (await post(path, type, { fileName: file.replace('./', ''), fileSize: buf.length }, { [relName]: rel(relType, id) })).data;
  for (const o of r.attributes.uploadOperations) { const u = await fetch(o.url, { method: o.method, headers: Object.fromEntries(o.requestHeaders.map((h) => [h.name, h.value])), body: buf.subarray(o.offset, o.offset + o.length) }); if (!u.ok) throw new Error('opplasting ' + u.status); }
  await patch(`${path}/${r.id}`, type, r.id, { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') }); return r.id;
};
const point = async (base, kr) => { let u = `${base}?filter[territory]=NOR&limit=200`; while (u) { const p = await get(u); const hit = p.data.find((x) => Number(x.attributes.customerPrice) === kr); if (hit) return hit.id; u = p.links?.next; } throw new Error(`fant ikke prisen ${kr} kr`); };
const once = async (list, make) => (await get(list).catch((e) => { if (/ 404 /.test(e.message)) return {}; throw e; })).data?.length ? 'finnes' : (await make(), 'laget');
// TestFlight og Apples kontrollører får ofte USA som butikk. Uten pris der finner de ikke abonnementet. Selve appen selges bare i Norge.
const LAND = ['NOR', 'USA'];
if (MODE === 'kjop' || MODE === 'alt') {
  const group = groups.data[0] ?? (await step('abonnementsgruppe', () => post('/v1/subscriptionGroups', 'subscriptionGroups', { referenceName: 'Alt bra' }, { app: rel('apps', app.id) })))?.data;
  await step('gruppenavn', () => once(`/v1/subscriptionGroups/${group.id}/subscriptionGroupLocalizations`, () => post('/v1/subscriptionGroupLocalizations', 'subscriptionGroupLocalizations', { name: 'Alt bra? for familien', locale: 'no' }, { subscriptionGroup: rel('subscriptionGroups', group.id) })));
  for (const [sku, name, period, kr, text, level] of [['no.altbra.maaned', 'Månedlig', 'ONE_MONTH', 29, 'Varsler til hele familien', 1], ['no.altbra.aar', 'Årlig', 'ONE_YEAR', 299, 'Varsler til hele familien i ett år', 1]]) {
    let s = groups.included?.find((x) => x.type === 'subscriptions' && x.attributes.productId === sku);
    s ??= (await step(sku, () => post('/v1/subscriptions', 'subscriptions', { name, productId: sku, subscriptionPeriod: period, familySharable: false, groupLevel: level, reviewNote: 'One family member pays. It covers alerts for everyone in the same family group.' }, { group: rel('subscriptionGroups', group.id) })))?.data; if (!s) continue;
    await step(`${sku} tekst`, () => once(`/v1/subscriptions/${s.id}/subscriptionLocalizations`, () => post('/v1/subscriptionLocalizations', 'subscriptionLocalizations', { name, description: text, locale: 'no' }, { subscription: rel('subscriptions', s.id) })));
    await step(`${sku} land`, () => post('/v1/subscriptionAvailabilities', 'subscriptionAvailabilities', { availableInNewTerritories: false }, { subscription: rel('subscriptions', s.id), availableTerritories: { data: LAND.map((id) => ({ type: 'territories', id })) } }));
    // Setter prisen, også når den skal endres. Før lansering finnes ingen kunder, så den gjelder med en gang.
    const price = (land, id) => post('/v1/subscriptionPrices', 'subscriptionPrices', { startDate: null, preserveCurrentPrice: false }, { subscription: rel('subscriptions', s.id), subscriptionPricePoint: rel('subscriptionPricePoints', id), territory: rel('territories', land) });
    const now = async (land) => { const p = await get(`/v1/subscriptions/${s.id}/prices?filter[territory]=${land}&include=subscriptionPricePoint`).catch((e) => { if (/ 404 /.test(e.message)) return {}; throw e; }); return p.included?.filter((x) => x.type === 'subscriptionPricePoints').map((x) => x.id) ?? []; };
    const nor = await point(`/v1/subscriptions/${s.id}/pricePoints`, kr);
    await step(`${sku} pris`, async () => { const have = await now('NOR'); if (have.length === 1 && have[0] === nor) return 'finnes'; await price('NOR', nor); return `satt til ${kr} kr`; });
    await step(`${sku} pris USA`, async () => { const eq = (await get(`/v1/subscriptionPricePoints/${nor}/equalizations?filter[territory]=USA&limit=1`)).data[0]; if (!eq) throw new Error('fant ikke tilsvarende pris'); const have = await now('USA'); if (have.length === 1 && have[0] === eq.id) return 'finnes'; await price('USA', eq.id); return `satt til ${eq.attributes.customerPrice} USD`; });
    // Apple godtar ikke abonnementet til kontroll uten en pris i alle land, også der det ikke selges.
    await step(`${sku} pris i andre land`, async () => {
      const all = async (u) => { const out = { data: [], included: [] }; while (u) { const p = await get(u); out.data.push(...p.data); out.included.push(...(p.included ?? [])); u = p.links?.next; } return out; };
      const have = new Set((await all(`/v1/subscriptions/${s.id}/prices?include=territory&limit=200`)).data.map((x) => x.relationships.territory.data.id));
      const want = (await all(`/v1/subscriptionPricePoints/${nor}/equalizations?include=territory&limit=200`)).data.map((x) => [x.relationships.territory.data.id, x.id]).filter(([t]) => !have.has(t));
      let n = 0; const fail = []; while (want.length) await Promise.all(want.splice(0, 4).map(([t, id]) => price(t, id).then(() => n++, (e) => fail.push(t + ' ' + e.message.slice(0, 200)))));
      if (fail.length) throw new Error(`${n} lagt til, ${fail.length} feilet: ${fail[0]}`); return `${n} lagt til, ${have.size} fra før`;
    });
    await step(`${sku} prøvetid USA`, () => once(`/v1/subscriptions/${s.id}/introductoryOffers?filter[territory]=USA`, () => post('/v1/subscriptionIntroductoryOffers', 'subscriptionIntroductoryOffers', { duration: 'TWO_WEEKS', offerMode: 'FREE_TRIAL', numberOfPeriods: 1 }, { subscription: rel('subscriptions', s.id), territory: rel('territories', 'USA') })));
    await step(`${sku} 14 dager gratis`, () => once(`/v1/subscriptions/${s.id}/introductoryOffers`, () => post('/v1/subscriptionIntroductoryOffers', 'subscriptionIntroductoryOffers', { duration: 'TWO_WEEKS', offerMode: 'FREE_TRIAL', numberOfPeriods: 1 }, { subscription: rel('subscriptions', s.id), territory: rel('territories', 'NOR') })));
    await step(`${sku} bilde`, async () => { const c = await get(`/v1/subscriptions/${s.id}/appStoreReviewScreenshot`).catch(() => ({})); const sum = crypto.createHash('md5').update(fs.readFileSync(new URL('./kjop-abonnement.png', import.meta.url))).digest('hex'); if (c.data?.attributes.sourceFileChecksum === sum) return 'finnes'; if (c.data) await api('DELETE', `/v1/subscriptionAppStoreReviewScreenshots/${c.data.id}`); await upload('subscriptionAppStoreReviewScreenshots', '/v1/subscriptionAppStoreReviewScreenshots', 'subscription', 'subscriptions', s.id, './kjop-abonnement.png'); return 'lastet opp'; });
    { const pr = await get(`/v1/subscriptions/${s.id}/prices?include=subscriptionPricePoint,territory`), io = await get(`/v1/subscriptions/${s.id}/introductoryOffers?include=territory`), sh = await get(`/v1/subscriptions/${s.id}/appStoreReviewScreenshot`).catch(() => ({})); console.log('    ', (await get(`/v1/subscriptions/${s.id}`)).data.attributes.state, pr.included?.map((x) => x.attributes.customerPrice ?? x.id).join(' '), JSON.stringify(io.data.map((x) => x.attributes)), sh.data?.attributes.assetDeliveryState?.state); }
  }
  let f = iaps.find((x) => x.attributes.productId === 'no.altbra.flere');
  f ??= (await step('no.altbra.flere', () => post('/v2/inAppPurchases', 'inAppPurchases', { name: 'Følg flere', productId: 'no.altbra.flere', inAppPurchaseType: 'NON_CONSUMABLE', familySharable: false, reviewNote: 'Unlocks following more than one person, for example both grandmothers. Found under Innstillinger > Følg flere.' }, { app: rel('apps', app.id) })))?.data;
  if (f) {
    await step('flere tekst', () => once(`/v2/inAppPurchases/${f.id}/inAppPurchaseLocalizations`, () => post('/v1/inAppPurchaseLocalizations', 'inAppPurchaseLocalizations', { name: 'Følg flere', description: 'Følg for eksempel både mormor og farmor', locale: 'no' }, { inAppPurchaseV2: rel('inAppPurchases', f.id) })));
    await step('flere land', () => post('/v1/inAppPurchaseAvailabilities', 'inAppPurchaseAvailabilities', { availableInNewTerritories: false }, { inAppPurchase: rel('inAppPurchases', f.id), availableTerritories: { data: [{ type: 'territories', id: 'NOR' }] } }));
    await step('flere pris', async () => { const have = await get(`/v1/inAppPurchasePriceSchedules/${f.id}/manualPrices?include=inAppPurchasePricePoint,territory`).catch(() => ({})); if (have.data?.length) return 'finnes ' + have.included.map((x) => x.attributes.customerPrice ?? x.id).join(' '); const pp = await point(`/v2/inAppPurchases/${f.id}/pricePoints`, 39);
      await post('/v1/inAppPurchasePriceSchedules', 'inAppPurchasePriceSchedules', undefined, { inAppPurchase: rel('inAppPurchases', f.id), baseTerritory: rel('territories', 'NOR'), manualPrices: { data: [{ type: 'inAppPurchasePrices', id: '${p}' }] } }, [{ type: 'inAppPurchasePrices', id: '${p}', attributes: { startDate: null }, relationships: { inAppPurchaseV2: rel('inAppPurchases', f.id), inAppPurchasePricePoint: rel('inAppPurchasePricePoints', pp) } }]); return 'satt'; });
    await step('flere bilde', async () => { const c = await get(`/v2/inAppPurchases/${f.id}/appStoreReviewScreenshot`).catch(() => ({})); if (c.data) return 'finnes'; await upload('inAppPurchaseAppStoreReviewScreenshots', '/v1/inAppPurchaseAppStoreReviewScreenshots', 'inAppPurchaseV2', 'inAppPurchases', f.id, './kjop-flere.png'); return 'lastet opp'; });
    console.log('    status', (await get(`/v2/inAppPurchases/${f.id}`)).data.attributes.state);
  }
}

// ---------- Siden i App Store ----------
if (MODE === 'side' || MODE === 'alt') {
  const T = JSON.parse(fs.readFileSync(new URL('./tekst.json', import.meta.url))); const info = infos.data.find((x) => x.attributes.state !== 'READY_FOR_DISTRIBUTION') ?? infos.data[0]; const v = versions.data[0];
  await step('meldinger om kjøp', () => { const u = 'https://scnizxmjlcqhovzrocis.supabase.co/functions/v1/betaling'; return patch(`/v1/apps/${app.id}`, 'apps', app.id, { subscriptionStatusUrl: u, subscriptionStatusUrlVersion: 'V2', subscriptionStatusUrlForSandbox: u, subscriptionStatusUrlVersionForSandbox: 'V2', contentRightsDeclaration: 'DOES_NOT_USE_THIRD_PARTY_CONTENT' }); });
  await step('kategori', () => patch(`/v1/appInfos/${info.id}`, 'appInfos', info.id, undefined, { primaryCategory: rel('appCategories', 'LIFESTYLE') }));
  const il = infos.included.find((x) => x.type === 'appInfoLocalizations' && x.attributes.locale === 'no'); await step('navn og undertittel', () => patch(`/v1/appInfoLocalizations/${il.id}`, 'appInfoLocalizations', il.id, { subtitle: T.undertittel, privacyPolicyUrl: T.personvern }));
  const age = infos.included.find((x) => x.type === 'ageRatingDeclarations'); if (age) await step('aldersgrense', () => patch(`/v1/ageRatingDeclarations/${age.id}`, 'ageRatingDeclarations', age.id, Object.fromEntries(Object.entries(age.attributes).filter(([k]) => !/override|kidsAge|Url|korea|grac/i.test(k)).map(([k, x]) => [k, T.alder[k] ?? (T.ja_nei.includes(k) || typeof x === 'boolean' ? false : 'NONE')]))));
  await step('gratis å laste ned', () => once(`/v1/appPriceSchedules/${app.id}/manualPrices`, async () => { const pp = (await get(`/v1/apps/${app.id}/appPricePoints?filter[territory]=NOR&limit=5`)).data.find((x) => Number(x.attributes.customerPrice) === 0).id; await post('/v1/appPriceSchedules', 'appPriceSchedules', undefined, { app: rel('apps', app.id), baseTerritory: rel('territories', 'NOR'), manualPrices: { data: [{ type: 'appPrices', id: '${p}' }] } }, [{ type: 'appPrices', id: '${p}', attributes: { startDate: null }, relationships: { appPricePoint: rel('appPricePoints', pp) } }]); }));
  await step('bare Norge', async () => { const c = await get(`/v1/apps/${app.id}/appAvailabilityV2`).catch(() => ({})); if (c.data) return 'finnes fra før'; const all = (await get('/v1/territories?limit=200')).data; await post('/v2/appAvailabilities', 'appAvailabilities', { availableInNewTerritories: false }, { app: rel('apps', app.id), territoryAvailabilities: { data: all.map((t) => ({ type: 'territoryAvailabilities', id: `\${${t.id}}` })) } }, all.map((t) => ({ type: 'territoryAvailabilities', id: `\${${t.id}}`, attributes: { available: t.id === 'NOR' }, relationships: { territory: rel('territories', t.id) } }))); return 'satt'; });
  await step('versjon', () => patch(`/v1/appStoreVersions/${v.id}`, 'appStoreVersions', v.id, { copyright: '2026 Vokstfra AS', releaseType: 'MANUAL', versionString: '1.0.0' })); // slippes først når eieren trykker
  const vl = versions.included.find((x) => x.type === 'appStoreVersionLocalizations' && x.attributes.locale === 'no');
  await step('beskrivelse', () => patch(`/v1/appStoreVersionLocalizations/${vl.id}`, 'appStoreVersionLocalizations', vl.id, { description: T.beskrivelse, keywords: T.stikkord, promotionalText: T.kampanje, supportUrl: T.hjelp, marketingUrl: T.hjelp }));
  await step('skjermbilder', async () => { let set = (await get(`/v1/appStoreVersionLocalizations/${vl.id}/appScreenshotSets`)).data.find((x) => x.attributes.screenshotDisplayType === 'APP_IPHONE_67'); set ??= (await post('/v1/appScreenshotSets', 'appScreenshotSets', { screenshotDisplayType: 'APP_IPHONE_67' }, { appStoreVersionLocalization: rel('appStoreVersionLocalizations', vl.id) })).data;
    for (const o of (await get(`/v1/appScreenshotSets/${set.id}/appScreenshots`)).data) await api('DELETE', `/v1/appScreenshots/${o.id}`);
    const ids = []; for (const n of [1, 2, 3, 4, 5]) ids.push(await upload('appScreenshots', '/v1/appScreenshots', 'appScreenshotSet', 'appScreenshotSets', set.id, `./${n}.png`)); await api('PATCH', `/v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, { data: ids.map((id) => ({ type: 'appScreenshots', id })) }); return ids.length + ' bilder'; });
  await step('notat til Apple', async () => { const a = { contactFirstName: 'Thor-Martin', contactLastName: 'Daae', contactEmail: 'altbra@vokstfra.no', contactPhone: '+47 95400625', demoAccountRequired: false, notes: T.notat }; const d = versions.included?.find((x) => x.type === 'appStoreReviewDetails'); d ? await patch(`/v1/appStoreReviewDetails/${d.id}`, 'appStoreReviewDetails', d.id, a) : await post('/v1/appStoreReviewDetails', 'appStoreReviewDetails', a, { appStoreVersion: rel('appStoreVersions', v.id) }); });
  const bld = builds.find((x) => x.attributes.processingState === 'VALID' && Number(x.attributes.version) >= Number(process.env.BYGG || 18)); if (bld) await step(`bygg ${bld.attributes.version}`, () => api('PATCH', `/v1/appStoreVersions/${v.id}/relationships/build`, { data: { type: 'builds', id: bld.id } })); else console.log('    ingen ferdig versjon å knytte til ennå');
}
console.log(bad ? `${bad} steg feilet` : 'Alt gikk bra');
if (MODE === 'side') for (const u of (await get(`/v1/apps/${app.id}/buildUploads?limit=5&sort=-uploadedDate`).catch((e) => ({ data: [{ attributes: e.message }] }))).data) console.log('    opplasting', JSON.stringify(u.attributes));
