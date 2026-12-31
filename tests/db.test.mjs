import { PGlite } from '@electric-sql/pglite';
import fs from 'fs'; import assert from 'assert'; import { test, before } from 'node:test';
const db = new PGlite();
const L='00000000-0000-0000-0000-000000000001',B='00000000-0000-0000-0000-000000000002',A='00000000-0000-0000-0000-000000000003',X='00000000-0000-0000-0000-000000000009';
const at = (t) => db.exec(`create or replace function private.app_now() returns timestamptz language sql stable as $$ select '${t}'::timestamptz $$`);
async function as(u, sql, p=[]) {
  await db.exec(`set test.uid='${u}'; set role authenticated`);
  try { return (await db.query(sql,p)).rows[0]; } finally { await db.exec('reset role'); }
}
const srv = async (sql) => { await db.exec('set role service_role'); try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); } };
const state = async (u) => (await as(u,'select get_state() s')).s;
before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users (id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
   grant usage on schema auth to authenticated;`);
  for (const f of ['0001_altbra', '0003_tider', '0004_ringeknapp', '0005_sms', '0006_pause', '0007_navn', '0008_telefon', '0009_flere', '0010_betaling', '0011_kveldstider', '0012_abonnement', '0013_uten_provevarsel', '0014_stille_signal']) await db.exec(fs.readFileSync(new URL(`../supabase/migrations/${f}.sql`, import.meta.url),'utf8'));
});
test('hele flyten', async () => {
  await at('2026-12-29 12:00+01');
  await as(L,`select create_circle('Line','Bjørg','Mamma','08:00','10:00','10:30','99999999')`);
  const code=(await as(L,`select create_code('senior') c`)).c; assert.match(code,/^\d{6}$/);
  assert.equal((await as(B,`select join_with_code($1,'',false) r`,[code])).r,'mangler_samtykke');
  assert.equal((await as(B,`select join_with_code($1,'',true) r`,[code])).r,'ok');
  assert.equal((await as(X,`select join_with_code($1,'',true) r`,[code])).r,'feil_kode','koden kan bare brukes en gang');
  const f=(await as(L,`select create_code('family') c`)).c;
  assert.equal((await as(A,`select join_with_code($1,'Anders') r`,[f])).r,'ok');
  await as(L,`select save_push_token('T-L')`); await as(A,`select save_push_token('T-A')`);
  assert.equal((await state(L)).status,'pause','koblet til etter fristen: ingen falsk alarm samme dag');
  assert.equal((await srv('select server_tick() n'))[0].n,0);
  await db.exec('delete from outbox');
  await at('2026-12-30 08:12+01');
  assert.equal((await state(B)).status,'venter'); assert.equal((await state(B)).seniorName,'Bjørg'); assert.equal((await state(L)).seniorName,'Mamma'); assert.equal((await state(L)).ownName,'Bjørg');
  assert.equal((await as(B,`select check_in('2026-12-29',80) r`)).r,'feil_dag','gammelt svar teller ikke');
  assert.equal((await as(B,`select check_in('2026-12-30',64) r`)).r,'ok');
  const s=await state(L); assert.equal(s.status,'ok'); assert.equal(s.checkedAt,'08.12'); assert.equal(s.phone,null,'batteri skjult når hun har svart');
  await at('2026-12-30 10:31+01'); assert.equal((await srv('select server_tick() n'))[0].n,0);
});
test('manglende svar varsler, gjentar og stopper', async () => {
  await at('2026-12-31 10:05+01'); assert.equal((await state(L)).status,'paminnet'); assert.equal((await srv('select server_tick() n'))[0].n,0);
  await at('2026-12-31 10:30+01'); assert.equal((await srv('select server_tick() n'))[0].n,1);
  assert.equal((await srv('select server_tick() n'))[0].n,0,'ikke dobbelt');
  let s=await state(L); assert.equal(s.status,'ikke_svart'); assert.equal(s.phone.battery,64); assert.equal((await state(B)).phone,undefined);
  let q=await srv('select * from server_claim()'); assert.equal(q.length,2); assert.equal(q[0].title,'Mamma har ikke svart');
  assert.equal((await srv('select * from server_claim()')).length,0,'ikke hentet to ganger samtidig');
  await at('2026-12-31 10:32+01'); q=await srv('select * from server_claim()'); assert.equal(q.length,2,'prøver igjen når sending feiler');
  await srv(`select server_sent(array[${q.map(r=>r.id)}]::bigint[])`);
  await at('2026-12-31 11:01+01'); assert.equal((await srv('select server_tick() n'))[0].n,1,'purrer');
  await as(A,'select take_alert()'); assert.equal((await state(L)).handledBy,'Anders');
  await at('2026-12-31 11:40+01'); assert.equal((await srv('select server_tick() n'))[0].n,0,'stopper når noen følger opp');
  await as(B,`select check_in('2026-12-31') r`);
  assert.equal((await db.query(`select count(*)::int n from outbox where title='Mamma har svart'`)).rows[0].n,2);
  assert.equal((await as(B,'select undo_check_in() r')).r,'ok'); assert.equal((await state(L)).status,'ikke_svart');
});
test('pause, sommertid og nyttår', async () => {
  await as(L,`select set_pause('2027-01-02','2027-01-02')`); await at('2027-01-02 12:00+01');
  assert.equal((await srv('select server_tick() n'))[0].n,0); assert.equal((await state(L)).status,'pause');
  await at('2027-01-03 10:31+01'); assert.equal((await srv('select server_tick() n'))[0].n,1);
  await at('2027-03-28 10:29+02'); assert.equal((await srv('select server_tick() n'))[0].n,0);
  await at('2027-03-28 10:31+02'); assert.equal((await srv('select server_tick() n'))[0].n,1);
});
test('tilgang er stengt', async () => {
  await assert.rejects(as(X,'select * from circles')); await assert.rejects(as(X,'select server_tick()')); await assert.rejects(as(L,'select * from server_claim()'));
  await assert.rejects(as(X,'select take_alert()')); await assert.rejects(as(L,`select check_in('2027-03-28')`));
  assert.equal((await state(X)).role,null);
  for(let i=0;i<4;i++) await as(X,`select join_with_code('000000','x') r`);
  await at('2027-03-28 10:32+02');
  for(let i=0;i<5;i++) await as(X,`select join_with_code('000000','x') r`);
  assert.equal((await as(X,`select join_with_code('000000','x') r`)).r,'for_mange_forsok');
});
test('familien velger tidene', async () => {
  await at('2027-04-01 07:00+02');
  await assert.rejects(as(L,`select set_times('08:00','10:00','10:05')`)); await assert.rejects(as(L,`select set_times('11:00','10:00','11:00')`)); await assert.rejects(as(B,`select set_times('08:00','10:00','11:00')`));
  await as(L,`select set_times('07:15','09:00','11:00')`);
  let s=await state(L); assert.equal(s.deadline,'10.00','gamle tider gjelder til telefonen har hentet de nye'); assert.deepEqual(s.times,{morning:'07.15',deadline:'09.00',alert:'11.00'}); assert.equal(s.timesPending,true);
  await as(B,'select heartbeat(50)'); s=await state(B); assert.equal(s.morning,'07.15'); assert.equal(s.deadline,'09.00'); assert.equal(s.alertAt,'11.00'); assert.equal(s.timesPending,false);
  await at('2027-04-01 10:59+02'); assert.equal((await srv('select server_tick() n'))[0].n,0);
  await at('2027-04-01 11:00+02'); assert.equal((await srv('select server_tick() n'))[0].n,1);
});
test('ringeknappen er av fra start, og bare familien kan slå den på', async () => {
  assert.equal((await state(B)).callButton,false); await assert.rejects(as(B,'select set_call_button(true)')); await assert.rejects(as(X,'select set_call_button(true)'));
  await as(L,'select set_call_button(true)'); assert.equal((await state(B)).callButton,true); assert.equal((await state(L)).callButton,true); assert.equal((await state(L)).status,'ikke_svart');
});
test('familien kan endre navnene', async () => {
  await assert.rejects(as(B,`select set_names('X','Y',false)`)); await as(L,`select set_names('Bjørg Marie','',false)`); assert.equal((await state(L)).seniorName,'Bjørg Marie');
  await as(L,`select set_names('Bjørg','Mamma',true)`); assert.equal((await state(B)).seniorName,'Mamma'); assert.equal((await state(L)).greetLabel,true);
  await as(L,`select set_names('Bjørg','Mamma',false)`); assert.equal((await state(B)).seniorName,'Bjørg'); assert.equal((await state(L)).seniorName,'Mamma');
});
test('telefonnumre kan endres av familien', async () => {
  await assert.rejects(as(B,`select set_phones('1','2','3')`)); await as(L,`select set_phones('900 00 000','Kari','')`);
  const s=await state(L); assert.equal(s.seniorPhone,'900 00 000'); assert.equal(s.neighbourName,'Kari'); assert.equal(s.neighbourPhone,null);
});
test('pause som settes etter varselet stopper flere varsler', async () => {
  await at('2027-03-30 11:01+02'); assert.equal((await srv('select server_tick() n'))[0].n,1); assert.equal((await state(L)).status,'ikke_svart');
  await as(L,`select set_pause('2027-03-30','2027-03-30')`); assert.equal((await state(L)).status,'pause');
  await at('2027-03-30 11:40+02'); assert.equal((await srv('select server_tick() n'))[0].n,0); await as(L,'select set_pause(null,null)');
});
test('pause med valgt første og siste dag', async () => {
  await at('2027-04-01 12:00+02'); await as(B,`select check_in('2027-04-01')`);
  await assert.rejects(as(L,`select set_pause('2027-04-05','2027-04-04')`)); await assert.rejects(as(B,`select set_pause('2027-04-03','2027-04-04')`));
  await as(L,`select set_pause('2027-04-03','2027-04-04')`);
  let s=await state(L); assert.equal(s.pausedFrom,'2027-04-03'); assert.equal(s.pausedUntil,'2027-04-04'); assert.equal(s.status,'ok');
  await at('2027-04-02 11:01+02'); assert.equal((await srv('select server_tick() n'))[0].n,1,'dagen før pausen varsles det som vanlig'); await as(B,`select check_in('2027-04-02')`);
  for (const d of ['03','04']) { await at(`2027-04-${d} 12:00+02`); assert.equal((await srv('select server_tick() n'))[0].n,0); assert.equal((await state(L)).status,'pause'); }
  await at('2027-04-05 11:01+02'); assert.equal((await srv('select server_tick() n'))[0].n,1,'varsler igjen dagen etter'); assert.equal((await state(L)).pausedFrom,null);
  await as(L,'select set_pause(null,null)'); await as(B,`select check_in('2027-04-05')`);
});
test('SMS til dem uten appen', async () => {
  const add=async (n,p)=>(await as(L,'select add_sms_contact($1,$2) r',[n,p])).r;
  assert.equal(await add('Kari','912 34 567'),'ikke_klar'); assert.equal((await state(L)).smsReady,false);
  await db.exec('update private.settings set sms_on=true');
  assert.equal(await add('Kari','912 34 567'),'ok'); assert.equal(await add('Kari','+47 91234567'),'finnes');
  assert.equal(await add('Fast','22334455'),'ugyldig_nummer'); assert.equal(await add('Utland','+4670123456'),'ugyldig_nummer');
  assert.equal((await state(L)).smsContacts[0].phone,'+4791234567'); assert.equal((await state(B)).smsContacts,undefined);
  await assert.rejects(as(B,`select add_sms_contact('x','91234568')`)); await assert.rejects(as(L,'select * from server_claim_sms()'));
  let q=await srv('select * from server_claim_sms()'); assert.equal(q.length,1); assert.match(q[0].body,/^Line har lagt deg til/); assert.ok(q[0].body.length<=160);
  await srv(`select server_sms_sent(array[${q[0].id}]::bigint[])`);
  await at('2027-04-07 11:00+02'); await srv('select server_tick()'); q=await srv('select * from server_claim_sms()'); assert.equal(q.length,1); assert.match(q[0].body,/^Bjørg har ikke svart/); await srv(`select server_sms_sent(array[${q[0].id}]::bigint[])`);
  await at('2027-04-07 11:31+02'); await srv('select server_tick()'); assert.equal((await srv('select * from server_claim_sms()')).length,0,'bare en SMS per dag, push purrer');
  await as(B,`select check_in('2027-04-07')`); q=await srv('select * from server_claim_sms()'); assert.equal(q.length,1); assert.match(q[0].body,/har svart nå/);
  await as(L,`select remove_sms_contact('${(await state(L)).smsContacts[0].id}')`); assert.equal((await state(L)).smsContacts.length,0);
});
test('mamma kan koble fra', async () => {
  await as(B,'select leave_circle()'); assert.equal((await state(L)).status,'ikke_koblet'); assert.equal((await state(B)).role,null);
  assert.equal((await db.query('select count(*)::int n from checkins')).rows[0].n,0);
});
test('en pårørende kan følge både mormor og farmor', async () => {
  const id=(n)=>`00000000-0000-0000-0000-0000000000a${n}`, P=id(1),M=id(2),G=id(3),O=id(4);
  const on = async (c, u, sql, p) => { await db.exec(`set request.headers='${JSON.stringify({ 'x-circle': c })}'`); try { return await as(u, sql, p); } finally { await db.exec(`set request.headers=''`); } };
  await at('2027-05-03 12:00+02'); const m=(await as(P,`select create_circle('Per','Inger','Mormor','08:00','10:00','10:30') c`)).c;
  await at('2027-05-03 12:01+02'); const g=(await as(P,`select create_circle('Per','Astrid','Farmor','07:00','09:00','09:30') c`)).c;
  await assert.rejects(as(P,`select create_code('senior')`),/velg_person/);
  for (const [c,u] of [[m,M],[g,G]]) assert.equal((await as(u,`select join_with_code($1,'',true) r`,[(await on(c,P,`select create_code('senior') c`)).c])).r,'ok');
  await as(P,`select save_push_token('T-P')`);
  // Tone følger bare farmor, og skal aldri se eller røre mormor
  const k=(await on(g,P,`select create_code('family') c`)).c; assert.equal((await as(O,`select join_with_code($1,'Tone') r`,[k])).r,'ok');
  assert.deepEqual((await state(O)).people.map(x=>x.name),['Farmor']);
  await assert.rejects(on(m,O,`select set_pause('2027-05-04','2027-05-05')`),/ikke_tilgang/); assert.equal((await on(m,O,'select get_state() s')).s.seniorName,'Farmor');
  assert.equal((await as(P,`select join_with_code($1,'x') r`,[(await as(O,`select create_code('family') c`)).c])).r,'allerede_koblet');
  // Endringer treffer bare den som er valgt
  await on(g,P,`select set_names('Astrid','Farmor',true)`); await on(g,P,`select send_greeting('Hei')`); await on(m,P,`select set_pause('2027-05-10','2027-05-11')`);
  const sm=(await on(m,P,'select get_state() s')).s, sg=(await on(g,P,'select get_state() s')).s;
  assert.equal(sm.seniorName,'Mormor'); assert.equal(sm.greeting,null); assert.equal(sm.pausedFrom,'2027-05-10'); assert.equal(sg.pausedFrom,null); assert.equal(sg.greeting,'Hei'); assert.equal(sg.greetingFrom,'Per'); assert.equal(sg.circleId,g);
  assert.equal((await state(M)).seniorName,'Inger'); assert.equal((await state(G)).seniorName,'Farmor'); assert.equal((await state(M)).people,undefined);
  await db.exec('delete from outbox'); await at('2027-05-04 08:10+02'); await as(M,`select check_in('2027-05-04')`);
  await at('2027-05-04 09:31+02'); await srv('select server_tick()');
  let p=(await state(P)).people; assert.deepEqual(p.map(x=>[x.name,x.status]),[['Mormor','ok'],['Farmor','ikke_svart']]);
  assert.deepEqual((await db.query(`select user_id from outbox where title like 'Farmor%' order by user_id`)).rows.map(x=>x.user_id),[P,O]);
  assert.equal((await db.query(`select count(*)::int n from outbox where title like 'Mormor%'`)).rows[0].n,0);
  await on(g,P,'select take_alert()'); assert.equal((await state(O)).handledBy,'Per');
  // Kobler fra farmor, men beholder mormor og varslene
  await on(g,P,'select leave_circle()'); assert.deepEqual((await state(P)).people.map(x=>x.name),['Mormor']);
  const tok=async()=>(await db.query(`select count(*)::int n from push_tokens where token='T-P'`)).rows[0].n;
  assert.equal(await tok(),1); assert.equal((await state(O)).seniorName,'Farmor');
  await as(P,'select leave_circle()'); assert.equal((await state(P)).role,null); assert.equal(await tok(),0);
});
test('betaling dekker familien, og varslene stopper aldri uten beskjed', async () => {
  const id=(n)=>`00000000-0000-0000-0000-0000000000b${n}`, P=id(1),S=id(2),T=id(3),N=id(4);
  const hdr = async (c, u, sql, p) => { await db.exec(`set request.headers='${JSON.stringify({ 'x-circle': c })}'`); try { return await as(u, sql, p); } finally { await db.exec(`set request.headers=''`); } };
  const save = (o, u) => db.query('select server_save_purchase($1,$2)', [JSON.stringify({ id:'1', product:'no.altbra.maaned', env:'Sandbox', ...o }), u]);
  const titles = async (u) => (await db.query('select title from outbox where user_id=$1 order by id',[u])).rows.map(x=>x.title);
  await db.exec(`insert into auth.users values ('${P}'),('${T}'),('${N}'); update private.settings set pay_on=true`);
  await at('2027-06-01 12:00+02'); const c=(await as(P,`select create_circle('Per','Inger','Mormor','08:00','10:00','10:30') c`)).c;
  assert.equal((await state(P)).pay.covered,false); await assert.rejects(as(P,`select create_code('senior')`),/mangler_abonnement/);
  await assert.rejects(as(P,`select server_save_purchase('{}',null)`));
  await save({ expires:'2027-06-15 12:00+02', trial:true, autoRenew:true, signed:'2027-06-01 12:00+02' }, P);
  let s=(await state(P)).pay; assert.equal(s.covered,true); assert.equal(s.mine,true); assert.equal(s.flere,false);
  assert.equal((await as(S,`select join_with_code($1,'',true) r`,[(await as(P,`select create_code('senior') c`)).c])).r,'ok');
  await as(T,`select join_with_code($1,'Tone')`,[(await as(P,`select create_code('family') c`)).c]); s=(await state(T)).pay; assert.equal(s.covered,true,'søsken er med gratis'); assert.equal(s.mine,false);
  // Flere låses opp én gang, også når den første ikke er satt opp av en selv
  await assert.rejects(as(P,`select create_circle('Per','Astrid','Farmor','08:00','10:00','10:30')`),/mangler_flere/);
  await save({ id:'2', product:'no.altbra.flere', signed:'2027-06-01 12:00+02' }, P); const f=(await as(P,`select create_circle('Per','Astrid','Farmor','08:00','10:00','10:30') c`)).c;
  assert.equal((await hdr(f,P,'select get_state() s')).s.pay.covered,true); await hdr(f,P,'select leave_circle()');
  await db.exec('delete from outbox'); await at('2027-06-12 08:00+02'); await srv('select server_tick()'); assert.deepEqual(await titles(P),[]);
  await at('2027-06-12 13:00+02'); await as(S,`select check_in('2027-06-12')`); await srv('select server_tick()'); await srv('select server_tick()'); assert.deepEqual(await titles(P),[]); assert.deepEqual(await titles(T),[]);
  // Fornyet, og en gammel melding som kommer for sent endrer ingenting
  await save({ expires:'2027-07-15 12:00+02', autoRenew:true, signed:'2027-06-15 12:00+02' }); await save({ expires:'2027-06-15 12:00+02', trial:true, signed:'2027-06-01 12:00+02' });
  await db.exec('delete from outbox'); await at('2027-07-15 13:00+02'); await as(S,`select check_in('2027-07-15')`); await srv('select server_tick()'); await srv('select server_tick()');
  assert.deepEqual(await titles(T),['Abonnementet er avsluttet']); s=(await state(P)).pay; assert.equal(s.ended,true); assert.equal(s.covered,true); assert.equal(s.stops,'2027-07-22');
  await at('2027-07-16 10:31+02'); await srv('select server_tick()'); assert.ok((await titles(T)).includes('Mormor har ikke svart'),'varsler fortsatt i uken etter utløp');
  await db.exec('delete from outbox'); await at('2027-07-22 13:00+02'); await srv('select server_tick()'); assert.deepEqual(await titles(T),['Varslene om Mormor er stoppet']); assert.equal((await state(T)).status,'av'); assert.equal((await state(S)).status,'av');
  // Hvem som helst i familien kan ta over, og alt virker igjen
  await save({ id:'3', product:'no.altbra.aar', expires:'2028-07-22 13:00+02', signed:'2027-07-22 13:00+02' }, T); await db.exec('delete from outbox'); await srv('select server_tick()');
  assert.equal((await state(P)).pay.covered,true); await at('2027-07-23 10:31+02'); await srv('select server_tick()'); assert.deepEqual(await titles(P),['Mormor har ikke svart']);
  // Pengene tilbake fra Apple stopper med en gang
  await save({ id:'3', product:'no.altbra.aar', expires:'2028-07-22 13:00+02', revoked:'2027-07-23 11:00+02', signed:'2027-07-23 11:00+02' }); assert.equal((await state(T)).pay.covered,false);
  await db.exec('update private.settings set pay_on=false'); assert.equal((await state(T)).pay.covered,true);
});

test('databasen godtar alle tider appen lar deg velge', async () => {
  const { moveTime, toText } = await import('../src/times.mjs');
  const q = (t) => t.replace('.', ':'); let n = 0;
  for (let m = 300; m <= 1365; m += 35) for (let d = m; d <= 1365; d += 35) for (const wait of [15, 30, 120, 240]) {
    let v = moveTime({ morning: '08.00', deadline: '10.00', alert: '10.30' }, 'deadline', 1365);
    v = moveTime(v, 'morning', m); v = moveTime(v, 'deadline', d); v = moveTime(v, 'alert', d + wait);
    await db.query('select private.check_times($1,$2,$3)', [q(v.morning), q(v.deadline), q(v.alert)]); n++;
  }
  assert.ok(n > 1000);
  await assert.rejects(db.query("select private.check_times('08:00','18:00','22:15')")); await assert.rejects(db.query("select private.check_times('20:00','22:55','23:05')"));
});

test('stille signal, nye tider uten falsk alarm, og grenser', async () => {
  const id=(n)=>`00000000-0000-0000-0000-0000000001${String(n).padStart(2,'0')}`; const [M,E]=[id(1),id(2)];
  await db.exec('update private.settings set pay_on=false');
  const seen=async()=>(await db.query('select last_seen_at from circles where senior_id=$1',[E])).rows[0].last_seen_at;
  const nudge=async()=>(await srv('select * from server_claim_nudges()')).map(r=>r.token).filter(t=>t==='T-E').length;
  const alarms=async()=>{ await srv('select server_tick()'); return (await db.query(`select count(*)::int n from alerts a join circles c on c.id=a.circle_id where c.senior_id=$1`,[E])).rows[0].n; };
  const tid=async()=>(await db.query('select morning::text m, deadline::text d, next_times from circles where senior_id=$1',[E])).rows[0];
  await at('2028-01-10 07:00+01');
  await as(M,`select create_circle('Mia','Ella','Mormor','20:00','21:00','21:30')`);
  await as(E,`select join_with_code($1,'',true)`,[(await as(M,`select create_code('senior') c`)).c]); await as(E,`select save_push_token('T-E')`); await nudge();
  // Klokken 11 flyttes tidene til om morgenen. Hun har ikke svart: gamle tider gjelder ut dagen, ingen alarm.
  await at('2028-01-11 11:00+01'); const før=await seen();
  await as(M,`select set_times('08:00','09:00','09:15')`); assert.equal(await nudge(),1); assert.equal(await nudge(),0,'bare ett signal per endring');
  await as(E,'select sync_times()'); assert.equal((await tid()).m,'20:00:00'); assert.equal(await alarms(),0); assert.deepEqual(await seen(),før,'telles ikke som bruk');
  await as(E,'select heartbeat(80)'); assert.equal((await tid()).m,'20:00:00'); assert.equal(await alarms(),0,'heller ikke når hun åpner appen');
  assert.equal(await nudge(),0,'ikke klart ennå'); await at("2028-01-11 21:05+01"); await as(M,`select set_times('22:00','22:30','23:00')`); await nudge(); await as(E,'select sync_times()'); assert.equal((await tid()).m,'20:00:00','en ekte alarm kan ikke skyves bort'); await as(M,`select set_times('08:00','09:00','09:15')`); await nudge();
  await as(E,`select check_in('2028-01-11')`); assert.equal(await nudge(),0); await at('2028-01-12 00:10+01'); assert.equal(await nudge(),1,'prøver igjen når tidene kan tas i bruk'); assert.equal(await nudge(),0); await as(E,'select sync_times()'); assert.equal((await tid()).m,'08:00:00'); assert.equal(await alarms(),0);
  // Nye tider som ikke har vært ennå, gjelder samme dag.
  await at('2028-01-12 07:00+01'); await nudge(); await as(M,`select set_times('10:00','12:00','12:30')`); await as(E,'select sync_times()'); assert.equal((await tid()).d,'12:00:00');
  await at('2028-01-12 12:31+01'); assert.equal(await alarms(),1,'varsler etter de nye tidene');
  await nudge(); await as(M,`select set_names('Ella','Mormor',true)`); assert.equal(await nudge(),1); await as(M,`select set_phones('99999999',null,null)`); assert.equal(await nudge(),0,'telefonnummer angår ikke henne');
  await assert.rejects(as(M,'select * from server_claim_nudges()'));
  // Ti pårørende, og fire å følge.
  const code=async()=>(await as(M,`select create_code('family') c`)).c;
  for (let n=11;n<20;n++) assert.equal((await as(id(n),`select join_with_code($1,'P') r`,[await code()])).r,'ok');
  assert.equal((await as(id(30),`select join_with_code($1,'P') r`,[await code()])).r,'familien_full');
  for (let n=0;n<3;n++) await as(M,`select create_circle('Mia','X${n}','X${n}','08:00','10:00','10:30')`);
  await assert.rejects(as(M,`select create_circle('Mia','Y','Y','08:00','10:00','10:30')`),/for_mange/);
  await db.exec('update private.settings set pay_on=true');
});
