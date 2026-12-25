import './style.css';
import * as THREE from 'three';
import { App } from '@capacitor/app';
import { CARS, MAPS, MAX_LEVEL, STATS, TIMES, carById, carStats, mapById, mission, upgradePrice } from './data.js';
import { buyCar, buyMap, buyUpgrade, finishRun, loadSave, writeSave } from './save.js';
import { Run } from './sim.js';
import { World } from './world.js';
import { playerCar, trafficCar, trafficKey } from './cars.js';
import { Builder, bendable } from './geo.js';
import { engineSound, pauseAudio, setSound, sfx, startAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const ui = $('ui'), hud = $('hud');
const save = loadSave();
setSound(save.sound);

// ---------- Scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio || 1, 1.75);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.5, 420);
const world = new World(scene);

const coinShape = new Builder();
coinShape.tube(0xffb81f, 0, 0, 0, 0.55, 0.55, 0.14, 18, { rx: Math.PI / 2 });
coinShape.tube(0xffe08a, 0, 0, 0, 0.36, 0.36, 0.18, 18, { rx: Math.PI / 2 });
const coins = new THREE.InstancedMesh(coinShape.build(), bendable(new THREE.MeshBasicMaterial({ vertexColors: true })), 60);
coins.frustumCulled = false;
coins.count = 0;
scene.add(coins);

const SPARKS = 70;
const sparks = new THREE.Points(new THREE.BufferGeometry(), bendable(new THREE.PointsMaterial({ color: 0xffc45a, size: 0.22, transparent: true })));
sparks.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
sparks.frustumCulled = false;
sparks.visible = false;
const sparkSpeed = Array.from({ length: SPARKS }, () => new THREE.Vector3());
scene.add(sparks);

let hero;
function showCar(id) {
  if (hero?.carId === id) return;
  if (hero) scene.remove(hero);
  hero = playerCar(carById(id));
  hero.carId = id;
  scene.add(hero);
}

function resize() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- State ----------
let mode = 'menu'; // menu | drive | paused | crash | over
let screen = 'home';
let run = null;
let crashTime = 0, shake = 0, menuTime = 0, hintTimer;
let shownCar = save.car;
const meshes = new Map(); // traffic id -> mesh
const spare = new Map(); // look -> meshes ready for reuse
const input = { left: false, right: false, gas: false, brake: false, swipeBrake: false };
const keep = () => writeSave(save);
const buzz = (ms) => { if (save.vibrate) navigator.vibrate?.(ms); };
const applyWorld = () => world.set(save.map, save.time, save.storm);

function clearTraffic() {
  for (const m of meshes.values()) scene.remove(m);
  meshes.clear();
  coins.count = 0;
}
function clearInput() {
  for (const k in input) input[k] = false;
  document.querySelectorAll('#pads .on').forEach((e) => e.classList.remove('on'));
}

function startRun() {
  clearTraffic(); clearInput();
  showCar(save.car);
  shownCar = save.car;
  applyWorld();
  run = new Run(carStats(carById(save.car), save.cars[save.car]), { storm: save.storm, night: save.time === 'night' });
  mode = 'drive';
  sparks.visible = false;
  hero.model.rotation.set(0, 0, 0);
  hero.position.y = 0;
  ui.innerHTML = '';
  ui.className = '';
  hud.hidden = false;
  $('pads').hidden = save.control === 'swipe';
  $('flash').className = '';
  $('hint').textContent = save.control === 'swipe'
    ? 'Swipe left or right to change lane. Hold down to brake.'
    : 'Hold Gas. Steer with the arrows and slip past the traffic.';
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { $('hint').textContent = ''; }, save.seenHint ? 1800 : 5000);
  save.seenHint = true;
  keep();
}
function toMenu(name = 'home') {
  mode = 'menu'; run = null;
  hud.hidden = true; sparks.visible = false;
  clearTraffic(); clearInput();
  hero.position.set(0, 0, 0);
  show(name);
}
function pause() {
  if (mode !== 'drive') return;
  mode = 'paused';
  clearInput();
  engineSound(0, false, false);
  show('pause');
}
function resume() { mode = 'drive'; ui.innerHTML = ''; ui.className = ''; last = performance.now(); }

function crash(e) {
  mode = 'crash'; crashTime = 0; shake = 1;
  sfx.crash(); buzz(300); clearInput();
  $('hint').textContent = '';
  // Bounce off whatever was hit instead of driving through it.
  if (e.ahead > 0) run.speed = Math.max(0, Math.min(run.speed, e.speed) - 4);
  const p = sparks.geometry.attributes.position;
  for (let i = 0; i < SPARKS; i++) {
    p.setXYZ(i, e.x, 0.7, -e.ahead / 2);
    sparkSpeed[i].set((Math.random() - 0.5) * 16, Math.random() * 9 + 2, (Math.random() - 0.7) * 16);
  }
  sparks.visible = true;
}
function endRun() {
  mode = 'over';
  const result = run.result;
  const out = finishRun(save, result);
  keep();
  hud.hidden = true;
  if (out.done.length || out.newBest) sfx.win();
  show('over', { result, out });
}

// ---------- Screens ----------
const n = (v) => v.toLocaleString('en-US');
const purse = () => `<span class="purse coin">${n(save.coins)}</span>`;
const head = (title) => `<div class="bar"><button class="btn" data-go="home">Back</button><h2>${title}</h2>${purse()}</div>`;
const seg = (key, options) => `<div class="seg">${options.map(([v, label]) => `<button data-set="${key}" data-v="${v}" class="${String(save[key]) === String(v) ? 'on' : ''}">${label}</button>`).join('')}</div>`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const missionRow = (slot) => {
  const m = mission(slot.n), p = Math.min(slot.progress, m.target);
  return `<div class="item"><div><span>${m.text}</span><span class="coin">${m.reward}</span></div><div class="meter"><i style="width:${(p / m.target) * 100}%"></i></div><small>${n(p)} / ${n(m.target)}</small></div>`;
};

const SCREENS = {
  home: () => `<section class="screen home">
    <div class="bar"><h1 class="title">Dhaka<br>Drift</h1>${purse()}</div>
    <div class="row end"><div><p class="best">Best score ${n(save.best)}</p>
      <nav style="margin-top:10px"><button class="btn" data-go="garage">Garage</button><button class="btn" data-go="maps">Maps</button><button class="btn" data-go="missions">Missions</button><button class="btn" data-go="settings">Settings</button></nav></div>
      <button class="btn go play" data-do="play">Play</button></div></section>`,
  garage() {
    const car = carById(shownCar), owned = save.cars[car.id], now = carStats(car, owned || {});
    const labels = { top: 'Speed', accel: 'Power', grip: 'Handling' }, most = carStats(CARS.at(-1), { top: 5, accel: 5, grip: 5 });
    const rows = STATS.map((s) => {
      const level = owned?.[s] || 0, price = upgradePrice(car, level);
      const action = !owned ? '' : level >= MAX_LEVEL ? '<span>Max</span>' : `<button class="btn ${save.coins < price ? 'off' : ''}" data-do="upgrade" data-v="${s}" aria-label="Upgrade ${labels[s]} for ${price} coins"><span class="coin">${price}</span></button>`;
      return `<div class="stat"><span>${labels[s]}</span><div class="meter"><i style="width:${(now[s] / most[s]) * 100}%"></i></div>${action}</div>`;
    }).join('');
    const main = !owned ? `<button class="btn go ${save.coins < car.price ? 'off' : ''}" data-do="buyCar">Buy <span class="coin">${n(car.price)}</span></button>`
      : save.car === car.id ? '<span class="btn">Selected</span>' : '<button class="btn go" data-do="useCar">Select</button>';
    return `<section class="screen">${head('Garage')}<div class="fill"></div><div class="row end">
      <div class="stats"><h3>${car.name}</h3><div>${Math.round(now.top * 3.6)} km/h top speed</div>${rows}</div>
      <div class="row"><button class="btn" data-do="prevCar">Prev</button>${main}<button class="btn" data-do="nextCar">Next</button></div></div></section>`;
  },
  maps: () => `<section class="screen shade">${head('Maps')}
    <div class="cards fill">${MAPS.map((m) => {
    const owned = save.maps.includes(m.id);
    return `<button class="card ${m.id} ${save.map === m.id ? 'on' : ''}" data-do="map" data-v="${m.id}"><b>${m.name}</b><span>${save.map === m.id ? 'Selected' : owned ? 'Tap to select' : `Buy <span class="coin">${m.price}</span>`}</span></button>`;
  }).join('')}</div>
    <div class="bar">${seg('time', TIMES.map((t) => [t, cap(t)]))}${seg('storm', [[false, 'Clear'], [true, `${mapById(save.map).storm} +25% score`]])}</div></section>`,
  missions: () => `<section class="screen shade">${head('Missions')}<div class="list fill">${save.missions.map(missionRow).join('')}</div></section>`,
  settings: () => `<section class="screen shade">${head('Settings')}<div class="list fill">
    <div class="item"><div><span>Controls</span>${seg('control', [['buttons', 'Buttons'], ['swipe', 'Swipe']])}</div></div>
    <div class="item"><div><span>Sound</span>${seg('sound', [[true, 'On'], [false, 'Off']])}</div></div>
    <div class="item"><div><span>Vibration</span>${seg('vibrate', [[true, 'On'], [false, 'Off']])}</div></div></div></section>`,
  pause: () => `<section class="screen shade over"><h2>Paused</h2><div class="row"><button class="btn" data-do="quit">End run</button><button class="btn go" data-do="resume">Resume</button></div></section>`,
  over: ({ result, out }) => `<section class="screen shade over"><h2>${out.newBest ? 'New best score!' : 'Crashed!'}</h2><div class="big">${n(result.score)}</div>
    <div class="facts"><span><b>${n(result.distance)} m</b>distance</span><span><b>${result.kmh} km/h</b>top speed</span><span><b>${result.overtakes}</b>overtakes</span><span><b>${result.close}</b>close passes</span><span><b class="coin">${n(out.earned)}</b>coins earned</span></div>
    ${out.done.map((m) => `<p class="done">Mission complete: ${m.text} (+${m.reward})</p>`).join('')}
    <div class="row"><button class="btn" data-do="menu">Menu</button><button class="btn" data-do="garage">Garage</button><button class="btn go" data-do="play">Play again</button></div></section>`,
};
function show(name, data) {
  screen = name;
  if (mode === 'menu') { if (name !== 'garage') shownCar = save.car; showCar(shownCar); applyWorld(); }
  ui.innerHTML = SCREENS[name](data);
}
const browse = (d) => { shownCar = CARS[(CARS.findIndex((c) => c.id === shownCar) + d + CARS.length) % CARS.length].id; show('garage'); };
const bought = (ok) => { ok ? sfx.win() : sfx.no(); keep(); show(screen); };
const ACTIONS = {
  play: startRun, resume, menu: () => toMenu(), garage: () => toMenu('garage'),
  quit: () => endRun(),
  prevCar: () => browse(-1), nextCar: () => browse(1),
  buyCar: () => bought(buyCar(save, shownCar)),
  useCar: () => { save.car = shownCar; keep(); show('garage'); },
  upgrade: (v) => bought(buyUpgrade(save, shownCar, v)),
  map(v) {
    if (!save.maps.includes(v)) return bought(buyMap(save, v));
    save.map = v; keep(); show('maps');
  },
};
ui.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  startAudio(); sfx.tap();
  const { go, do: act, set, v } = b.dataset;
  if (go) show(go);
  else if (act) ACTIONS[act](v);
  else if (set) {
    save[set] = v === 'true' ? true : v === 'false' ? false : v;
    if (set === 'sound') setSound(save.sound);
    if (set === 'vibrate') buzz(60);
    keep(); show(screen);
  }
});
$('pause').addEventListener('click', pause);

// ---------- Controls ----------
const steer = $('steer'), [arrowL, arrowR] = steer.children;
const steerFingers = new Map();
function steerTo(e, down) {
  if (down) {
    const r = steer.getBoundingClientRect();
    steerFingers.set(e.pointerId, e.clientX < r.left + r.width / 2 ? 'left' : 'right');
  } else steerFingers.delete(e.pointerId);
  const now = [...steerFingers.values()].at(-1);
  input.left = now === 'left'; input.right = now === 'right';
  arrowL.classList.toggle('on', input.left); arrowR.classList.toggle('on', input.right);
}
steer.addEventListener('pointerdown', (e) => { steer.setPointerCapture(e.pointerId); steerTo(e, true); });
steer.addEventListener('pointermove', (e) => { if (steerFingers.has(e.pointerId)) steerTo(e, true); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) steer.addEventListener(t, (e) => steerTo(e, false));
for (const id of ['gas', 'brake']) {
  const b = $(id), set = (v) => () => { input[id] = v; b.classList.toggle('on', v); };
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); set(true)(); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, set(false));
}

// Swipe: every 45 px sideways is one lane; pulling down holds the brake.
const touch = $('touch');
let swipe = null;
touch.addEventListener('pointerdown', (e) => { swipe = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
touch.addEventListener('pointermove', (e) => {
  if (!swipe || swipe.id !== e.pointerId || mode !== 'drive' || save.control !== 'swipe') return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) { run.changeLane(Math.sign(dx)); swipe.x = e.clientX; swipe.y = e.clientY; }
  else if (dy > 40) input.swipeBrake = true;
  else if (dy < 10) input.swipeBrake = false;
});
for (const t of ['pointerup', 'pointercancel']) touch.addEventListener(t, (e) => { if (swipe?.id === e.pointerId) { swipe = null; input.swipeBrake = false; } });

const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'gas', w: 'gas', ArrowDown: 'brake', s: 'brake' };
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return back();
  const k = KEYS[e.key];
  if (!k || mode !== 'drive') return;
  if (save.control === 'swipe' && !e.repeat && (k === 'left' || k === 'right')) run.changeLane(k === 'left' ? -1 : 1);
  input[k] = true;
});
addEventListener('keyup', (e) => { const k = KEYS[e.key]; if (k) input[k] = false; });
addEventListener('contextmenu', (e) => e.preventDefault());

function back() {
  if (mode === 'drive') pause();
  else if (mode === 'paused') resume();
  else if (mode === 'over') toMenu();
  else if (mode === 'crash') return;
  else if (screen !== 'home') show('home');
  else App.exitApp().catch(() => {});
}
App.addListener('backButton', back);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
  pauseAudio(document.hidden);
  last = performance.now();
});

// ---------- Drawing ----------
const m4 = new THREE.Matrix4(), look = new THREE.Vector3();
function drawTraffic() {
  const live = new Set();
  for (const t of run.traffic) {
    live.add(t.id);
    let mesh = meshes.get(t.id);
    if (!mesh) {
      const key = trafficKey(t);
      mesh = spare.get(key)?.pop() || trafficCar(t);
      mesh.key = key;
      meshes.set(t.id, mesh);
      scene.add(mesh);
    }
    mesh.position.set(t.x, 0, -t.ahead);
  }
  for (const [id, mesh] of meshes) if (!live.has(id)) {
    scene.remove(mesh); meshes.delete(id);
    if (!spare.has(mesh.key)) spare.set(mesh.key, []);
    spare.get(mesh.key).push(mesh);
  }
  const spin = performance.now() / 350;
  coins.count = Math.min(run.coinItems.length, 60);
  for (let i = 0; i < coins.count; i++) {
    const c = run.coinItems[i];
    coins.setMatrixAt(i, m4.makeRotationY(spin + c.ahead * 0.05).setPosition(c.x, 1, -c.ahead));
  }
  coins.instanceMatrix.needsUpdate = true;
}
const text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };

function handle(e) {
  if (e.type === 'coin') { sfx.coin(); buzz(10); }
  else if (e.type === 'crash') crash(e);
  else if (e.type === 'close') {
    sfx.close(); buzz(25);
    const f = $('flash');
    f.textContent = `Close! +${e.bonus}`;
    f.className = ''; void f.offsetWidth; f.className = 'on';
  }
}

function drive(dt) {
  const swipeMode = save.control === 'swipe';
  const brake = input.brake || input.swipeBrake;
  const gas = (swipeMode || input.gas) && !brake;
  const steps = Math.max(1, Math.ceil(dt / 0.017));
  for (let i = 0; i < steps && mode === 'drive'; i++) {
    run.step(dt / steps, { steer: input.right - input.left, gas, brake, laneMode: swipeMode }).forEach(handle);
  }
  hero.position.x = run.x;
  const lean = run.side / 10;
  hero.model.rotation.set(brake && run.speed > 1 ? -0.025 : gas ? 0.012 : 0, -lean * 0.2, lean * 0.045);
  text('score', n(run.score)); text('metres', `${n(Math.floor(run.distance))} m`);
  text('kmh', String(Math.round(run.speed * 3.6))); text('runCoins', String(run.coins));
  engineSound(run.speed, gas, mode === 'drive');
  drawTraffic();
}

function crashing(dt) {
  crashTime += dt;
  run.speed = Math.max(0, run.speed - 45 * dt);
  run.distance += run.speed * dt;
  const p = Math.min(crashTime / 0.9, 1), out = 1 - (1 - p) ** 3;
  hero.model.rotation.set(0, out * 2.3, Math.sin(p * Math.PI) * 0.22);
  hero.position.y = Math.sin(p * Math.PI) * 0.7;
  for (const t of run.traffic) t.ahead -= (run.speed - Math.max(t.speed *= 1 - 1.5 * dt, 0)) * dt;
  drawTraffic();
  const a = sparks.geometry.attributes.position;
  for (let i = 0; i < SPARKS; i++) {
    const v = sparkSpeed[i];
    v.y -= 20 * dt;
    a.setXYZ(i, a.getX(i) + v.x * dt, Math.max(0.05, a.getY(i) + v.y * dt), a.getZ(i) + v.z * dt);
  }
  a.needsUpdate = true;
  sparks.material.opacity = Math.max(0, 1 - crashTime / 1.1);
  engineSound(0, false, false);
  if (crashTime > 1.5) endRun();
}

function placeCamera(dt) {
  if (mode === 'menu') {
    menuTime += dt;
    const a = screen === 'garage' ? menuTime * 0.45 : 0.62 + Math.sin(menuTime * 0.25) * 0.18, wide = screen === 'garage' ? 7.6 : 8;
    camera.position.set(Math.sin(a) * wide, screen === 'garage' ? 2.7 : 2.1, -Math.cos(a) * wide);
    // Aim beside the car so panels on the left do not cover it.
    const side = screen === 'garage' ? 1.7 : screen === 'home' ? 0.9 : 0;
    look.set(-Math.cos(a) * -side, 0.75, -Math.sin(a) * -side);
    camera.fov = 48;
  } else {
    const fast = run.speed / 70, k = Math.min(1, 7 * dt);
    shake = Math.max(0, shake - dt * 1.6);
    const j = shake * shake * 0.6;
    camera.position.x += (run.x * 0.72 - camera.position.x) * k;
    camera.position.y = 3.5 + (Math.random() - 0.5) * j;
    camera.position.z = 7.6 - fast * 0.7 + (Math.random() - 0.5) * j;
    look.set(camera.position.x * 0.94 + (run.x - camera.position.x) * 0.25, 1.05, -12);
    camera.fov = 56 + fast * 14;
  }
  camera.lookAt(look);
  camera.updateProjectionMatrix();
}

// Drops the resolution a little if the phone cannot keep up.
let slow = 0, frames = 0;
function watchSpeed(ms) {
  if (mode !== 'drive' || ms > 250) return;
  slow += ms; frames++;
  if (frames < 90) return;
  if (slow / frames > 23 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.82); resize(); }
  slow = frames = 0;
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last; last = now;
  const dt = Math.min(Math.max(ms, 0) / 1000, 0.05);
  if (mode === 'drive') drive(dt);
  else if (mode === 'crash') crashing(dt);
  if (mode === 'menu') world.update(dt, 150, 0, 0);
  else if (mode === 'drive' || mode === 'crash') world.update(dt, run.distance, run.speed, run.x);
  if (mode !== 'paused' && mode !== 'over') placeCamera(dt);
  renderer.render(scene, camera);
  watchSpeed(ms);
}

showCar(save.car);
show('home');
requestAnimationFrame(frame);
if (import.meta.env.DEV) Object.assign(window, { game: { get run() { return run; }, get mode() { return mode; }, save, renderer, show } });
