// Scenery: the road, three maps, times of day and weather.
import * as THREE from 'three';
import { Builder, bend, bendable, canvasTexture, seeded } from './geo.js';
import { LANE } from './sim.js';

const LENGTH = 300; // one stretch of scenery; two copies leapfrog forever
const ROAD = LANE * 2;

const SKY = {
  city: { day: ['#3f8fd2', '#cfe3ea'], sunset: ['#3b2a63', '#f79a5b'], night: ['#060a1c', '#1b2547'] },
  desert: { day: ['#3d97d6', '#f3dfb4'], sunset: ['#5a2350', '#ff9a4a'], night: ['#070a20', '#2a2747'] },
  snow: { day: ['#6aa5d8', '#e4eff6'], sunset: ['#4a3f7a', '#f7b9a0'], night: ['#050b1f', '#22365c'] },
};
const LIGHT = {
  day: { sun: 0xfff2d6, sunPower: 2.4, sky: 0xdfeeff, ground: 0x8a8272, power: 1.7 },
  sunset: { sun: 0xffa562, sunPower: 2.4, sky: 0xc9a2c9, ground: 0x6b4a4a, power: 1.35 },
  night: { sun: 0x8fa8ff, sunPower: 0.7, sky: 0x5a6da8, ground: 0x39415c, power: 1.4 },
};
const GROUND = { city: 0x7c7f78, desert: 0xd9a55e, snow: 0xe9f1f7 };

const solid = bendable(new THREE.MeshLambertMaterial({ vertexColors: true }));
const glow = bendable(new THREE.MeshBasicMaterial({ vertexColors: true }));

const windowArt = (lit) => canvasTexture(128, 128, (c) => {
  const rnd = seeded(7);
  c.fillStyle = lit ? '#000' : '#fff';
  c.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const on = rnd() < 0.45, warm = rnd() < 0.7;
    c.fillStyle = lit ? (on ? (warm ? '#ffc46b' : '#a9cfff') : '#05070d') : '#5b6b80';
    c.fillRect(x * 32 + 7, y * 32 + 7, 18, 17);
    if (!lit) { c.fillStyle = '#c9c4ba'; c.fillRect(x * 32 + 4, y * 32 + 25, 24, 3); }
  }
});
function wrap(t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
const towers = bendable(new THREE.MeshLambertMaterial({
  vertexColors: true, map: wrap(windowArt(false)), emissiveMap: wrap(windowArt(true)), emissive: 0xffffff, emissiveIntensity: 0,
}));

const poolArt = canvasTexture(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
});
const pools = bendable(new THREE.MeshBasicMaterial({
  map: poolArt, vertexColors: true, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending,
}));

function roadway(b, l, map, rnd) {
  const g = GROUND[map];
  b.strip(g, 0, -0.06, 420, 0, -LENGTH);
  b.strip(map === 'snow' ? 0x59616b : map === 'desert' ? 0x55504b : 0x3d4149, 0, 0, ROAD * 2 + 1.6, 0, -LENGTH);
  for (const s of [-1, 1]) b.strip(s < 0 ? 0xf2c230 : 0xeeeeea, s * (ROAD + 0.25), 0.03, 0.18, 0, -LENGTH);
  for (const x of [-LANE, 0, LANE]) for (let z = 0; z < LENGTH; z += 10) b.strip(0xe8e8e2, x, 0.03, 0.16, -z, -z - 4);
  for (const s of [-1, 1]) {
    if (map === 'city') { // black and yellow kerb
      for (let z = 0; z < LENGTH; z += 3) b.box((z / 3) % 2 ? 0x22242a : 0xf0c02c, s * (ROAD + 1), 0.14, -z - 1.5, 0.4, 0.3, 3);
      b.strip(0xa39d92, s * (ROAD + 3.2), 0.12, 4, 0, -LENGTH);
    } else {
      for (let z = 0; z < LENGTH; z += 6) {
        b.box(0xb9c0c9, s * (ROAD + 1), 0.68, -z - 3, 0.08, 0.26, 6);
        b.box(0x7f8790, s * (ROAD + 1.08), 0.35, -z - 3, 0.12, 0.7, 0.12);
      }
      for (let z = 6; z < LENGTH; z += 24) l.box(0xff7a2a, s * (ROAD + 0.94), 0.86, -z, 0.08, 0.1, 0.2);
    }
  }
}
function lamps(b, l, p, step, side) {
  for (let z = 15; z < LENGTH; z += step) for (const s of side) {
    b.tube(0x4a505c, s * (ROAD + 1.7), 3.6, -z, 0.07, 0.11, 7.2, 6);
    b.box(0x4a505c, s * (ROAD + 0.7), 7.2, -z, 2.2, 0.1, 0.12);
    l.box(0xfff0c4, s * (ROAD - 0.2), 7.1, -z, 0.8, 0.1, 0.26);
    p.add(new THREE.PlaneGeometry(11, 15, 1, 3), 0xffc773, s * (ROAD - 2.6), 0.06, -z, { rx: -Math.PI / 2 });
  }
}
function tree(b, x, z, s, leaf) {
  b.tube(0x6b4a2f, x, 1.1 * s, z, 0.14 * s, 0.22 * s, 2.2 * s, 6);
  b.ball(leaf, x, 3.1 * s, z, 1.5 * s, { sy: 0.85 });
  b.ball(leaf, x + 0.8 * s, 2.6 * s, z + 0.4 * s, 0.95 * s);
}

const SCENES = {
  city(b, l, w, p, rnd) {
    const walls = [0xe7c9a0, 0xd98f73, 0xb9cbb8, 0xd9d4c8, 0xa9bccf, 0xe3b5a0, 0xc9a6b8];
    const signs = [0xe0245e, 0xf7b51e, 0x12b886, 0x1f9ed6, 0xff6a13];
    for (const s of [-1, 1]) for (let row = 0; row < 2; row++) {
      let z = 0;
      while (z < LENGTH - 8) {
        const d = Math.min(12 + rnd() * 10, LENGTH - z), wide = 12 + rnd() * 8;
        const h = (row ? 24 : 9) + rnd() * (row ? 34 : 17);
        const x = s * ((s < 0 ? 22 : 13) + row * 24 + wide / 2), c = walls[Math.floor(rnd() * walls.length)];
        w.walls(c, x, -z - d / 2, wide, h, d - 1.2, 8);
        b.box(0x8f8a80, x, h + 0.2, -z - d / 2, wide + 0.4, 0.5, d - 0.8);
        if (rnd() < 0.6) b.tube(0x2b2f38, x, h + 1.6, -z - d / 2, 1, 1, 2.2, 8); // roof tank
        if (!row) {
          const face = x - s * (wide / 2 + 0.4), sign = signs[Math.floor(rnd() * signs.length)];
          b.box(sign, face, 3.4, -z - d / 2, 1, 0.9, d - 3);
          b.box(0x2b2f38, face + s * 0.3, 1.5, -z - d / 2, 0.3, 2.8, d - 3);
          if (rnd() < 0.5) l.box(sign, face - s * 0.3, 6 + rnd() * 3, -z - d / 2, 0.2, 2.4, 1.1);
        }
        z += d;
      }
    }
    // Elevated metro line along the left side.
    for (let z = 12; z < LENGTH; z += 25) {
      b.box(0xb5b2aa, -15.5, 4.6, -z, 1.7, 9.2, 1.7);
      b.box(0xb5b2aa, -15.5, 9.3, -z, 6.4, 1, 2);
    }
    for (let z = 0; z < LENGTH; z += 10) {
      b.box(0xc9c6bd, -15.5, 10.4, -z - 5, 7.2, 1.2, 10);
      for (const s of [-1, 1]) b.box(0xddd9cf, -15.5 + s * 3.5, 11.4, -z - 5, 0.2, 1, 10);
    }
    for (let i = 0; i < 4; i++) {
      b.box(0xe8ecef, -15.5, 12.8, -110 - i * 12.4, 3, 2.9, 12);
      b.box(0xd01f3c, -15.5, 11.9, -110 - i * 12.4, 3.06, 0.4, 12);
      l.box(0xbfe6ff, -15.5, 13.2, -110 - i * 12.4, 3.08, 0.8, 10.5);
    }
    for (let z = 8; z < LENGTH; z += 24) { tree(b, 10.6, -z, 0.95 + rnd() * 0.3, 0x3f8a3d); if (rnd() < 0.6) tree(b, -10.4, -z - 9, 0.8, 0x4d9a48); }
    // Billboard gantry over the road.
    for (const s of [-1, 1]) b.tube(0x565d69, s * 9.2, 4, -210, 0.2, 0.25, 8, 8);
    b.box(0x565d69, 0, 7.9, -210, 18.4, 0.3, 0.3);
    b.box(0x0d6b45, 0, 7.3, -209.8, 9, 2.1, 0.2);
    b.box(0xf5f5ee, 0, 7.75, -209.66, 6.4, 0.24, 0.04);
    b.box(0xf5f5ee, -1, 7.05, -209.66, 4.4, 0.24, 0.04);
    lamps(b, l, p, 30, [1, -1]);
  },
  desert(b, l, w, p, rnd) {
    for (let i = 0; i < 34; i++) {
      const s = i % 2 ? 1 : -1, r = 14 + rnd() * 26;
      b.ball(rnd() < 0.5 ? 0xe3b069 : 0xcf9750, s * (30 + r + rnd() * 80), -2, -20 - rnd() * (LENGTH - 40), r, { sy: 0.22 + rnd() * 0.2 });
    }
    for (let i = 0; i < 9; i++) {
      const s = i % 2 ? 1 : -1, x = s * (45 + rnd() * 70), z = -20 - rnd() * 260, h = 14 + rnd() * 22, r = 7 + rnd() * 9;
      b.tube(0xb5653a, x, h * 0.32, z, r, r * 1.35, h * 0.64, 8);
      b.tube(0xcc7f4b, x, h * 0.74, z, r * 0.92, r, h * 0.2, 8);
      b.tube(0xa85a35, x, h * 0.92, z, r * 0.86, r * 0.9, h * 0.16, 8);
    }
    for (let i = 0; i < 46; i++) {
      const s = i % 2 ? 1 : -1, x = s * (11 + rnd() * 34), z = -4 - rnd() * (LENGTH - 8), k = 0.8 + rnd() * 0.7;
      if (rnd() < 0.55) {
        b.tube(0x4f8a4a, x, 1.7 * k, z, 0.28 * k, 0.32 * k, 3.4 * k, 7);
        for (const a of [-1, 1]) {
          b.box(0x4f8a4a, x + a * 0.55 * k, (1.5 + a * 0.3) * k, z, 0.8 * k, 0.34 * k, 0.34 * k);
          b.tube(0x4f8a4a, x + a * 0.88 * k, (2.1 + a * 0.3) * k, z, 0.17 * k, 0.19 * k, 1.3 * k, 6);
        }
      } else b.ball(0xa8703f, x, 0.2, z, 0.6 + rnd() * 1.1, { sy: 0.65, ry: rnd() * 3 });
    }
    for (let i = 0; i < 5; i++) { // date palms
      const x = (i % 2 ? 1 : -1) * (12 + rnd() * 5), z = -30 - i * 55;
      b.tube(0x8a6238, x, 3, z, 0.16, 0.26, 6, 6);
      for (let a = 0; a < 7; a++) b.box(0x4e8b3a, x + Math.cos(a * 0.9) * 1.2, 6 - 0.25, z + Math.sin(a * 0.9) * 1.2, 2.6, 0.08, 0.5, { ry: -a * 0.9, rz: -0.3 });
    }
    lamps(b, l, p, 60, [1]);
  },
  snow(b, l, w, p, rnd) {
    for (let i = 0; i < 26; i++) {
      const s = i % 2 ? 1 : -1, r = 24 + rnd() * 30;
      b.ball(rnd() < 0.5 ? 0xdfeaf3 : 0xf4f9fd, s * (34 + r + rnd() * 70), -4, -30 - rnd() * (LENGTH - 60), r, { sy: 0.45 + rnd() * 0.35 });
    }
    for (let i = 0; i < 84; i++) {
      const s = i % 2 ? 1 : -1, x = s * (11 + rnd() * rnd() * 45), z = -4 - rnd() * (LENGTH - 8), k = 0.9 + rnd() * 0.9;
      b.tube(0x5a4030, x, 0.6 * k, z, 0.2 * k, 0.24 * k, 1.2 * k, 5);
      for (let t = 0; t < 3; t++) {
        const y = (1.9 + t * 1.25) * k, r = (1.75 - t * 0.45) * k;
        b.tube(0x2f6b57, x, y, z, 0.05, r, 1.9 * k, 7);
        b.tube(0xf4f9fd, x, y + 0.42 * k, z, 0.04, r * 0.62, 1.15 * k, 7);
      }
    }
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1, x = s * (20 + rnd() * 5), z = -25 - i * 45;
      b.box(0x8a5a3a, x, 1.8, z, 6, 3.6, 7);
      for (const a of [-1, 1]) b.box(0xf6fafd, x + a * 1.9, 4.5, z, 4.7, 0.4, 8, { rz: -a * 0.62 });
      for (const a of [-1.6, 1.6]) l.box(0xffc46b, x - s * 3.02, 1.9, z + a, 0.1, 1.1, 1.1);
      b.box(0x6d4a38, x + 1.6, 5, z + 1.8, 0.9, 2.6, 0.9);
    }
    lamps(b, l, p, 60, [-1]);
  },
};

function skyTexture(map, time) {
  const [top, low] = SKY[map][time];
  const t = canvasTexture(1024, 512, (c, w, h) => {
    const line = h * 0.42, rnd = seeded(11);
    const g = c.createLinearGradient(0, 0, 0, line);
    g.addColorStop(0, top); g.addColorStop(1, low);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    if (time === 'night') {
      for (let i = 0; i < 130; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.7})`; c.fillRect(rnd() * w, rnd() * line * 0.8, 1.6, 1.6); }
      c.fillStyle = '#f3f0dc'; c.beginPath(); c.arc(w * 0.64, h * 0.12, 16, 0, 7); c.fill();
      c.fillStyle = top; c.beginPath(); c.arc(w * 0.64 + 8, h * 0.12 - 4, 14, 0, 7); c.fill();
    } else {
      const y = time === 'day' ? h * 0.1 : h * 0.31, r = time === 'day' ? 90 : 170;
      const s = c.createRadialGradient(w * 0.6, y, 4, w * 0.6, y, r);
      s.addColorStop(0, '#fffbe6'); s.addColorStop(time === 'day' ? 0.22 : 0.16, time === 'day' ? 'rgba(255,248,214,.9)' : 'rgba(255,226,150,.95)');
      s.addColorStop(1, 'rgba(255,220,160,0)');
      c.fillStyle = s; c.fillRect(0, 0, w, line);
      c.fillStyle = 'rgba(255,255,255,.28)';
      for (let i = 0; i < 9; i++) { const x = rnd() * w, cy = h * (0.08 + rnd() * 0.2); for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(x + k * 22, cy + (k % 2) * 4, 30, 6, 0, 0, 7); c.fill(); } }
    }
    // Far skyline, half lost in haze.
    c.globalAlpha = 0.34; c.fillStyle = map === 'desert' ? '#9a5a3c' : map === 'snow' ? '#7d97b5' : '#4a5a78';
    if (map === 'city') for (let x = 0; x < w; x += 20) { const b = 18 + rnd() * 62; c.fillRect(x, line - b, 20, b); }
    else { c.beginPath(); c.moveTo(0, line); for (let x = 0; x <= w; x += 64) c.lineTo(x, line - (x % 128 ? 74 : 26) + Math.sin(x) * 14 * (x % w ? 1 : 0)); c.lineTo(w, line); c.fill(); }
    c.globalAlpha = 1;
    const fade = c.createLinearGradient(0, line - 40, 0, line);
    fade.addColorStop(0, `${low}00`); fade.addColorStop(1, low);
    c.fillStyle = fade; c.fillRect(0, line - 40, w, 40);
    c.fillStyle = low; c.fillRect(0, line, w, h - line);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.x = 0.5;
  return t;
}

// Rain, snow or sand in a box around the camera; the shader wraps it round.
function weatherMesh(map) {
  const n = map === 'city' ? 900 : 1100, rnd = seeded(3), rain = map === 'city';
  const look = { city: [0.9, 0xbcd4ee, 0.5], desert: [2.4, 0xf0c98a, 0.55], snow: [3.2, 0xffffff, 0.9] }[map];
  const base = [], tip = [];
  for (let i = 0; i < n; i++) {
    const p = [rnd() * 50, rnd() * 24, rnd() * 70];
    base.push(...p); tip.push(0);
    if (rain) { base.push(...p); tip.push(1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3));
  g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { shift: { value: new THREE.Vector3() }, streak: { value: 0 }, tint: { value: new THREE.Color(look[1]) }, size: { value: look[0] }, alpha: { value: look[2] } },
    vertexShader: `uniform vec3 shift; uniform float streak, size; attribute float tip;
      void main() {
        vec3 box = vec3(50., 24., 70.);
        vec3 p = mod(position + shift, box) - vec3(25., 1., 62.);
        p += tip * vec3(0., .9, -streak);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(size * 60. / max(-mv.z, 1.), 1., 12.);
      }`,
    fragmentShader: `uniform vec3 tint; uniform float alpha;
      void main() { gl_FragColor = vec4(tint, alpha); }`,
  });
  const mesh = rain ? new THREE.LineSegments(g, m) : new THREE.Points(g, m);
  mesh.frustumCulled = false;
  mesh.fall = { city: [2, -34], desert: [26, -2], snow: [2.5, -5] }[map];
  return mesh;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.sun = new THREE.DirectionalLight();
    this.sun.position.set(12, 20, 14);
    this.sky = new THREE.HemisphereLight();
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(9, 34, 1, 8).rotateX(-Math.PI / 2), bendable(new THREE.MeshBasicMaterial({
      map: poolArt, color: 0xfff0c4, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
    })));
    this.beam.position.set(0, 0.07, -15);
    this.beam.frustumCulled = false;
    scene.add(this.sun, this.sky, this.beam);
    this.drift = 0;
  }

  set(map, time, storm) {
    const key = [map, time, storm].join();
    if (key === this.key) return;
    this.key = key;
    if (map !== this.map) {
      this.map = map;
      this.parts?.forEach((g) => { this.scene.remove(g); });
      this.parts?.[0].children.forEach((m) => m.geometry.dispose());
      const b = new Builder(), l = new Builder(), w = new Builder(), p = new Builder(), rnd = seeded(42);
      roadway(b, l, map, rnd);
      SCENES[map](b, l, w, p, rnd);
      const geos = [[b, solid], [l, glow], [w, towers], [p, pools]].filter(([x]) => x.pos.length).map(([x, m]) => [x.build(), m]);
      this.parts = [0, 1].map(() => {
        const g = new THREE.Group();
        for (const [geo, mat] of geos) { const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; g.add(mesh); }
        this.scene.add(g);
        return g;
      });
    }
    const L = LIGHT[time], haze = new THREE.Color(SKY[map][time][1]), dim = storm ? 0.72 : 1;
    if (storm) haze.lerp(new THREE.Color(map === 'desert' ? 0xc98f4f : 0x8b98a8), time === 'night' ? 0.12 : 0.45);
    this.scene.background?.dispose?.();
    this.scene.background = storm ? haze : skyTexture(map, time);
    this.scene.fog = new THREE.Fog(haze, storm ? 25 : 70, storm ? 210 : 275);
    this.sun.color.set(L.sun); this.sun.intensity = L.sunPower * dim;
    this.sky.color.set(L.sky); this.sky.groundColor.set(L.ground); this.sky.intensity = L.power * dim;
    towers.emissiveIntensity = time === 'night' ? 1.1 : time === 'sunset' ? 0.55 : 0;
    pools.visible = time === 'night';
    this.beam.visible = time === 'night';
    if (this.weather) { this.scene.remove(this.weather); this.weather.geometry.dispose(); this.weather.material.dispose(); }
    this.weather = storm ? weatherMesh(map) : null;
    if (this.weather) this.scene.add(this.weather);
  }

  update(dt, distance, speed, playerX) {
    const at = distance % LENGTH;
    this.parts[0].position.z = at + 20;
    this.parts[1].position.z = at + 20 - LENGTH;
    // The road winds slowly; the view and far skyline follow it.
    const curve = Math.sin(distance / 420) * 0.6 + Math.sin(distance / 173) * 0.4;
    const ease = Math.min(distance / 300, 1);
    bend.value.set(curve * 0.00075 * ease, -0.00022 + Math.sin(distance / 260) * 0.00014 * ease);
    this.drift += curve * speed * dt * 0.00012;
    if (this.scene.background?.isTexture) this.scene.background.offset.x = 0.25 + this.drift;
    this.beam.position.x = playerX;
    if (this.weather) {
      const s = this.weather.material.uniforms, [side, down] = this.weather.fall;
      s.shift.value.x = (s.shift.value.x + side * dt) % 50;
      s.shift.value.y = (s.shift.value.y + down * dt) % 24;
      s.shift.value.z = (s.shift.value.z + speed * dt) % 70;
      s.streak.value = speed * 0.03;
    }
  }
}
