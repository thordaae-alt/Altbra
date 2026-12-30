import test from 'node:test';
import assert from 'node:assert/strict';
import { moveTime, toMin } from '../src/times.mjs';
const v = { morning: '08.00', deadline: '10.00', alert: '10.30' };
test('påminnelse og varsel følger med når spørsmålet flyttes forbi', () => {
  assert.deepEqual(moveTime(v, 'morning', 11 * 60), { morning: '11.00', deadline: '13.00', alert: '13.30' });
  assert.deepEqual(moveTime(v, 'morning', 9 * 60), { morning: '09.00', deadline: '10.00', alert: '10.30' });
  assert.equal(moveTime(v, 'deadline', 12 * 60).alert, '12.30');
});
test('ingen valg kan gi tider databasen avviser', () => {
  let x = v;
  for (let i = 0; i < 5000; i++) {
    x = moveTime(x, ['morning', 'deadline', 'alert'][i % 3], ((i * 7919) % 288) * 5);
    const [m, d, a] = [x.morning, x.deadline, x.alert].map(toMin);
    assert.ok(m >= 300 && a <= 1380 && d >= m && a >= d + 15 && a <= d + 240, JSON.stringify(x));
  }
});

test('hilsenen passer til klokkeslettet', async () => {
  const { hello } = await import('../src/times.mjs');
  assert.deepEqual(['05.00', '08.00', '09.55', '10.00', '13.00', '17.55', '18.00', '22.40'].map(hello),
    ['God morgen', 'God morgen', 'God morgen', 'God dag', 'God dag', 'God dag', 'God kveld', 'God kveld']);
});
