// Progress kept on the phone. Everything read back is checked, so a damaged
// save can never stop the game from starting.
import { CARS, MAPS, MAX_LEVEL, STATS, TIMES, carById, mapById, mission, upgradePrice } from './data.js';

const KEY = 'dhaka-drift-save';

export const freshSave = () => ({
  coins: 0, best: 0, bestDistance: 0,
  cars: { [CARS[0].id]: {} }, car: CARS[0].id,
  maps: [MAPS[0].id], map: MAPS[0].id, time: 'day', storm: false,
  missions: [{ n: 0, progress: 0 }, { n: 1, progress: 0 }, { n: 2, progress: 0 }], nextMission: 3,
  control: 'buttons', sound: true, vibrate: true, seenHint: false,
});

const count = (v, fallback = 0) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback);

export function cleanSave(raw) {
  const s = freshSave();
  if (!raw || typeof raw !== 'object') return s;
  s.coins = count(raw.coins);
  s.best = count(raw.best);
  s.bestDistance = count(raw.bestDistance);
  for (const car of CARS) {
    const owned = raw.cars?.[car.id];
    if (!owned || typeof owned !== 'object') continue;
    s.cars[car.id] = {};
    for (const stat of STATS) s.cars[car.id][stat] = Math.min(count(owned[stat]), MAX_LEVEL);
  }
  if (typeof raw.car === 'string' && Object.hasOwn(s.cars, raw.car)) s.car = raw.car;
  if (Array.isArray(raw.maps)) s.maps = MAPS.filter((m) => m.price === 0 || raw.maps.includes(m.id)).map((m) => m.id);
  if (s.maps.includes(raw.map)) s.map = raw.map;
  if (TIMES.includes(raw.time)) s.time = raw.time;
  if (Array.isArray(raw.missions) && raw.missions.length === 3) {
    s.missions = raw.missions.map((m, i) => ({ n: count(m?.n, i), progress: count(m?.progress) }));
    s.nextMission = Math.max(count(raw.nextMission, 3), ...s.missions.map((m) => m.n + 1));
  }
  if (raw.control === 'swipe') s.control = 'swipe';
  for (const k of ['storm', 'sound', 'vibrate', 'seenHint']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
  return s;
}

export function loadSave(store = globalThis.localStorage) {
  try { return cleanSave(JSON.parse(store.getItem(KEY))); } catch { return freshSave(); }
}
export function writeSave(save, store = globalThis.localStorage) {
  try { store.setItem(KEY, JSON.stringify(save)); } catch { /* storage full or blocked: keep playing */ }
}

function pay(save, price) {
  if (save.coins < price) return false;
  save.coins -= price;
  return true;
}

export function buyCar(save, id) {
  const car = carById(id);
  if (save.cars[car.id] || !pay(save, car.price)) return false;
  save.cars[car.id] = {};
  save.car = car.id;
  return true;
}
export function buyMap(save, id) {
  const map = mapById(id);
  if (save.maps.includes(map.id) || !pay(save, map.price)) return false;
  save.maps.push(map.id);
  save.map = map.id;
  return true;
}
export function buyUpgrade(save, id, stat) {
  const levels = save.cars[id];
  if (!levels || !STATS.includes(stat)) return false;
  const level = levels[stat] || 0;
  if (level >= MAX_LEVEL || !pay(save, upgradePrice(carById(id), level))) return false;
  levels[stat] = level + 1;
  return true;
}

// Books a finished run: coins, records and missions. Returns what to show.
export function finishRun(save, result) {
  const bonus = Math.floor(result.distance / 100);
  const newBest = result.score > save.best;
  save.best = Math.max(save.best, result.score);
  save.bestDistance = Math.max(save.bestDistance, result.distance);
  const done = [];
  save.missions = save.missions.map((slot) => {
    const m = mission(slot.n);
    const value = result[m.key] || 0;
    const progress = m.scope === 'total' ? slot.progress + value : Math.max(slot.progress, value);
    if (progress < m.target) return { n: slot.n, progress };
    done.push(m);
    return { n: save.nextMission++, progress: 0 };
  });
  const reward = done.reduce((sum, m) => sum + m.reward, 0);
  save.coins += result.coins + bonus + reward;
  return { bonus, reward, done, newBest, earned: result.coins + bonus + reward };
}
