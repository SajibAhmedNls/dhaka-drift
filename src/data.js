// Static game content: cars, maps, upgrade prices and missions.

export const CARS = [
  { id: 'buriganga', name: 'Buriganga', price: 0, top: 42, accel: 9, grip: 7.5, body: 'hatch', paint: 0xf4a51c },
  { id: 'padma', name: 'Padma GT', price: 400, top: 48, accel: 10.5, grip: 8.2, body: 'sedan', paint: 0x1f6fd6 },
  { id: 'meghna', name: 'Meghna RS', price: 1000, top: 54, accel: 12, grip: 9, body: 'coupe', paint: 0xe0245e },
  { id: 'jamuna', name: 'Jamuna X', price: 2200, top: 60, accel: 13.5, grip: 9.8, body: 'coupe', paint: 0x12b886 },
  { id: 'bengal', name: 'Royal Bengal', price: 4500, top: 67, accel: 15.5, grip: 10.8, body: 'super', paint: 0xff6a13 },
];

export const STATS = ['top', 'accel', 'grip'];
export const MAX_LEVEL = 5;
const STEP = { top: 0.03, accel: 0.06, grip: 0.05 };

export const carById = (id) => CARS.find((c) => c.id === id) || CARS[0];
export const upgradePrice = (car, level) => (60 + CARS.indexOf(car) * 40) * (level + 1);

export function carStats(car, levels = {}) {
  const out = {};
  for (const s of STATS) out[s] = car[s] * (1 + STEP[s] * (levels[s] || 0));
  return out;
}

export const MAPS = [
  { id: 'city', name: 'Dhaka City', price: 0, storm: 'Rain' },
  { id: 'desert', name: 'Golden Desert', price: 300, storm: 'Sandstorm' },
  { id: 'snow', name: 'Snow Hills', price: 800, storm: 'Snowfall' },
];
export const mapById = (id) => MAPS.find((m) => m.id === id) || MAPS[0];
export const TIMES = ['day', 'sunset', 'night'];

// Missions never run out: the number picks the type, and each round is harder.
// 'run' missions need the target in a single run; 'total' ones add up over runs.
const MISSION_TYPES = [
  { key: 'distance', scope: 'run', base: 1000, step: 600, text: (n) => `Drive ${n} m in one run` },
  { key: 'coins', scope: 'total', base: 40, step: 40, text: (n) => `Collect ${n} coins` },
  { key: 'close', scope: 'run', base: 3, step: 2, text: (n) => `Make ${n} close passes in one run` },
  { key: 'kmh', scope: 'run', base: 130, step: 12, max: 230, text: (n) => `Reach ${n} km/h` },
  { key: 'overtakes', scope: 'total', base: 40, step: 35, text: (n) => `Overtake ${n} vehicles` },
  { key: 'nightMetres', scope: 'total', base: 1500, step: 1000, text: (n) => `Drive ${n} m at night` },
];

export function mission(n) {
  const type = MISSION_TYPES[n % MISSION_TYPES.length];
  const round = Math.floor(n / MISSION_TYPES.length);
  const target = Math.min(type.base + type.step * round, type.max || Infinity);
  return { n, key: type.key, scope: type.scope, target, reward: Math.min(50 + round * 25, 300), text: type.text(target) };
}
