import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS, MAX_LEVEL, carStats, mission } from '../src/data.js';
import { buyCar, buyMap, buyUpgrade, cleanSave, finishRun, freshSave } from '../src/save.js';
import { EDGE, LANES, Run } from '../src/sim.js';

const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const stats = carStats(CARS[0]);
const result = (o) => ({ score: 0, distance: 0, coins: 0, close: 0, overtakes: 0, kmh: 0, nightMetres: 0, ...o });

// Picks the clearest lane and brakes when boxed in.
function bot(run) {
  const room = LANES.map((x, i) => {
    let r = 200;
    for (const t of run.traffic) {
      const reach = t.l / 2 + 2.1;
      if (t.lane !== i || t.ahead < -reach - 3) continue;
      r = Math.min(r, t.ahead < reach + 3 && i !== run.lane ? -1 : t.ahead - reach);
    }
    return r;
  });
  const settled = Math.abs(run.x - LANES[run.lane]) < 0.3;
  if (settled) {
    const options = [run.lane - 1, run.lane + 1].filter((l) => l >= 0 && l < 4 && room[l] > room[run.lane] + 15);
    if (options.length && room[run.lane] < 90) run.changeLane(options.sort((a, b) => room[b] - room[a])[0] - run.lane);
  }
  const front = Math.min(room[run.lane], 200);
  const closing = run.speed - 14;
  const danger = front < 6 + Math.max(closing, 0) ** 2 / 40;
  return { laneMode: true, steer: 0, gas: !danger, brake: danger && closing > -3 };
}

test('traffic leaves a way through: a careful bot goes far', () => {
  let far = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const run = new Run(stats, { random: seeded(seed) });
    for (let i = 0; i < 60 * 180 && !run.crashed; i++) run.step(1 / 60, bot(run));
    if (run.distance > 2500) far++;
  }
  assert.ok(far >= 15, `only ${far} of 20 runs passed 2500 m`);
});

test('driving blind crashes, and the run then stops', () => {
  const run = new Run(stats, { random: seeded(4) });
  let events = [];
  for (let i = 0; i < 60 * 120 && !run.crashed; i++) events = run.step(1 / 60, { steer: 0, gas: true });
  assert.ok(run.crashed);
  assert.equal(events.at(-1).type, 'crash');
  const d = run.distance;
  run.step(1, { gas: true });
  assert.equal(run.distance, d);
});

test('a stopped player is never rammed or buried in traffic', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const run = new Run(stats, { random: seeded(seed) });
    for (let i = 0; i < 60 * 60; i++) {
      run.step(1 / 60, { steer: 0, brake: true });
      assert.ok(!run.crashed, `rammed, seed ${seed}`);
      assert.ok(run.traffic.length < 40);
    }
  }
});

test('steering stays on the road and speed under the limit', () => {
  const run = new Run(stats);
  for (let i = 0; i < 600; i++) { run.traffic = []; run.step(1 / 60, { steer: 1, gas: true }); }
  assert.ok(run.x <= EDGE && run.speed <= stats.top && run.speed > stats.top * 0.8);
});

test('swipe mode settles on the chosen lane', () => {
  const run = new Run(stats);
  run.changeLane(-1); run.changeLane(-1); run.changeLane(-1);
  for (let i = 0; i < 180; i++) { run.traffic = []; run.step(1 / 60, { laneMode: true, gas: true }); }
  assert.ok(Math.abs(run.x - LANES[0]) < 0.05);
});

test('coins and close passes are counted once', () => {
  const run = new Run(stats, { random: seeded(1) });
  run.traffic = [{ lane: 3, x: run.x + 2.4, ahead: 3, cruise: 15, speed: 15, w: 1.8, l: 4 }];
  run.coinItems = [{ x: run.x, ahead: 1 }];
  run.speed = 40;
  let seen = [];
  for (let i = 0; i < 30; i++) seen = seen.concat(run.step(1 / 60, { steer: 0, gas: true }).map((e) => e.type));
  assert.deepEqual(seen.sort(), ['close', 'coin']);
});

test('shop refuses without coins and charges the right price', () => {
  const s = freshSave();
  assert.equal(buyCar(s, 'padma'), false);
  s.coins = 1000;
  assert.equal(buyCar(s, 'padma'), true);
  assert.equal(buyCar(s, 'padma'), false);
  assert.equal(s.coins, 600);
  assert.equal(buyMap(s, 'desert'), true);
  assert.equal(s.coins, 300);
  assert.equal(buyUpgrade(s, 'bengal', 'top'), false);
  s.coins = 1e6;
  for (let i = 0; i < MAX_LEVEL; i++) assert.equal(buyUpgrade(s, 'padma', 'top'), true);
  assert.equal(buyUpgrade(s, 'padma', 'top'), false);
});

test('finished missions pay and are replaced; totals add up', () => {
  const s = freshSave();
  finishRun(s, result({ coins: 25 }));
  assert.equal(s.missions[1].progress, 25);
  const out = finishRun(s, result({ coins: 20, distance: 1500, score: 1600 }));
  assert.deepEqual(out.done.map((m) => m.key), ['distance', 'coins']);
  assert.equal(out.earned, 20 + 15 + 100);
  assert.equal(s.coins, 25 + 135);
  assert.equal(s.best, 1600);
  assert.deepEqual(s.missions.map((m) => m.n), [3, 4, 2]);
  const fastest = carStats(CARS.at(-1), { top: MAX_LEVEL }).top * 3.6;
  for (let n = 0; n < 600; n++) if (mission(n).key === 'kmh') assert.ok(mission(n).target < fastest * 0.95);
});

test('damaged saves fall back to safe values', () => {
  for (const bad of [null, 5, 'x', [], { coins: -4, cars: 3, car: 'toString', maps: ['moon'], map: 'moon', missions: [1, null, {}] }]) {
    const s = cleanSave(bad);
    assert.equal(s.coins, 0);
    assert.equal(s.car, CARS[0].id);
    assert.equal(s.map, 'city');
    assert.equal(s.missions.length, 3);
  }
  const s = freshSave(); s.coins = 77; s.storm = true;
  assert.deepEqual(cleanSave(JSON.parse(JSON.stringify(s))).coins, 77);
});
