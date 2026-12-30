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
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
   create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
   grant usage on schema auth to authenticated;`);
  for (const f of ['0001_altbra', '0003_tider', '0004_ringeknapp', '0005_sms', '0006_pause', '0007_navn', '0008_telefon']) await db.exec(fs.readFileSync(new URL(`../supabase/migrations/${f}.sql`, import.meta.url),'utf8'));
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
