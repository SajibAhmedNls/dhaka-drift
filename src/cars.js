// Every vehicle, modelled in code. Vehicles face -z.
import * as THREE from 'three';
import { Builder, bendable } from './geo.js';

const GLASS = 0x141c2b, TYRE = 0x15161a, RIM = 0xc9ced8, DARK = 0x23262e;
const HEAD = 0xfff3cf, TAIL = 0xff2a2a;

const paintMat = bendable(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x555555 }));
const lampMat = bendable(new THREE.MeshBasicMaterial({ vertexColors: true }));
const shadowMat = bendable(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }));

// Side outline [forward, up] pushed out to a width, with soft edges.
function hull(b, hex, points, width, bevel = 0.07) {
  const shape = new THREE.Shape(points.map(([f, u]) => new THREE.Vector2(f, u)));
  const depth = width - bevel * 2;
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: bevel, bevelSize: bevel * 0.6, bevelSegments: 2, steps: 1 });
  g.translate(0, 0, -depth / 2);
  g.rotateY(Math.PI / 2);
  b.add(g, hex);
}
function wheels(b, half, fronts, r = 0.34, w = 0.24) {
  for (const z of fronts) for (const s of [-1, 1]) {
    b.tube(TYRE, s * half, r, z, r, r, w, 14, { rz: Math.PI / 2 });
    b.tube(RIM, s * (half + 0.02), r, z, r * 0.6, r * 0.6, w, 7, { rz: Math.PI / 2 });
  }
}

const SHAPES = {
  hatch: {
    low: [[-1.9, 0.32], [1.95, 0.32], [2, 0.62], [1.75, 0.82], [0.95, 0.95], [-1.85, 1], [-2, 0.7]],
    top: [[-1.8, 0.95], [0.95, 0.92], [0.35, 1.42], [-1.45, 1.46]], roof: [-1.35, 0.3, 1.48], lamp: [2, 0.53],
  },
  sedan: {
    low: [[-2.05, 0.32], [2.1, 0.32], [2.15, 0.6], [1.9, 0.8], [0.95, 0.92], [-1.3, 0.95], [-2.1, 0.92], [-2.15, 0.6]],
    top: [[-1.55, 0.92], [1, 0.9], [0.3, 1.36], [-0.95, 1.38]], roof: [-0.88, 0.24, 1.4], lamp: [2.15, 0.5],
  },
  coupe: {
    low: [[-2.1, 0.26], [2.15, 0.24], [2.2, 0.48], [1.7, 0.7], [0.9, 0.82], [-1.2, 0.9], [-2.1, 0.94], [-2.15, 0.55]],
    top: [[-1.75, 0.88], [0.95, 0.78], [0.05, 1.2], [-0.75, 1.22]], roof: [-0.7, 0, 1.24], lamp: [2.2, 0.4],
  },
  super: {
    low: [[-2.15, 0.22], [2.25, 0.18], [2.3, 0.36], [1.6, 0.62], [0.95, 0.76], [-0.9, 0.9], [-2.1, 0.96], [-2.2, 0.5]],
    top: [[-1.9, 0.9], [1.2, 0.7], [0.15, 1.1], [-0.55, 1.13]], roof: [-0.5, 0.1, 1.15], lamp: [2.3, 0.3],
  },
};

function buildCar(body, paint) {
  const b = new Builder(), l = new Builder(), s = SHAPES[body];
  hull(b, paint, s.low, 1.84);
  hull(b, GLASS, s.top, 1.5, 0.12);
  const [back, front, y] = s.roof;
  b.box(paint, 0, y, -(back + front) / 2, 1.34, 0.07, front - back);
  b.box(DARK, 0, 0.4, -2.08, 1.3, 0.16, 0.24);
  b.box(DARK, 0, 0.4, 2.04, 1.4, 0.18, 0.26);
  b.box(0xf4f4f0, 0, 0.56, 2.2, 0.46, 0.14, 0.05);
  for (const x of [-1, 1]) {
    b.box(paint, x * 0.98, 0.98, -0.72, 0.2, 0.13, 0.16);
    l.box(HEAD, x * 0.66, s.lamp[1], -s.lamp[0] + 0.04, 0.38, 0.11, 0.2);
    l.box(TAIL, x * 0.64, 0.76, 2.13, 0.46, 0.1, 0.12);
  }
  wheels(b, 0.86, [-1.32, 1.3], body === 'hatch' ? 0.33 : 0.36);
  if (body === 'coupe' || body === 'super') {
    for (const x of [-0.62, 0.62]) b.box(DARK, x, 1.08, 1.92, 0.07, 0.3, 0.14);
    b.box(body === 'super' ? DARK : paint, 0, 1.25, 1.96, 1.78, 0.06, 0.4);
    l.box(TAIL, 0, 0.76, 2.13, 1.1, 0.04, 0.1);
  }
  if (body === 'super') for (const x of [-0.45, 0, 0.45]) b.box(DARK, x, 0.78, -1.35, 0.16, 0.06, 0.8, { rx: 0.18 });
  return [b, l];
}

const VEHICLES = {
  sedan: (c) => buildCar('sedan', c),
  // Green three-wheeler with a yellow stripe, as seen all over Dhaka.
  cng() {
    const b = new Builder(), l = new Builder(), green = 0x128a4a;
    hull(b, green, [[-1.35, 0.3], [0.9, 0.3], [1.35, 0.55], [1.2, 0.95], [-1.35, 0.98]], 1.3);
    hull(b, GLASS, [[-1.2, 0.95], [1.12, 0.92], [0.7, 1.55], [-1.2, 1.55]], 1.1, 0.05);
    hull(b, 0x0f7a41, [[-1.35, 1.52], [0.8, 1.52], [0.55, 1.72], [-1.25, 1.76]], 1.32);
    b.box(0xf7c71e, 0, 0.8, 0.05, 1.36, 0.09, 2.2);
    b.box(green, 0, 1.22, 1.24, 1.2, 0.62, 0.1);
    b.box(0x9fb4c4, 0, 1.36, 1.31, 0.62, 0.24, 0.04);
    for (const x of [-0.58, 0.58]) b.box(green, x, 1.24, 0.2, 0.06, 0.66, 0.08);
    wheels(b, 0.55, [0.85], 0.27, 0.16);
    b.tube(TYRE, 0, 0.27, -1.05, 0.27, 0.27, 0.16, 12, { rz: Math.PI / 2 });
    l.ball(HEAD, 0, 0.72, -1.32, 0.13);
    for (const x of [-0.5, 0.5]) l.box(TAIL, x, 0.62, 1.41, 0.18, 0.12, 0.06);
    return [b, l];
  },
  micro(c) {
    const b = new Builder(), l = new Builder();
    hull(b, c, [[-2.3, 0.34], [2.3, 0.34], [2.38, 0.75], [1.95, 1.05], [-2.35, 1.1]], 1.88);
    hull(b, GLASS, [[-2.25, 1.05], [1.9, 1.02], [1.15, 1.7], [-2.2, 1.74]], 1.66, 0.1);
    b.box(c, 0, 1.78, 0.52, 1.6, 0.08, 3.2);
    for (const x of [-1, 1]) {
      for (const z of [-0.6, 0.7]) b.box(c, x * 0.84, 1.4, z, 0.08, 0.66, 0.12);
      l.box(HEAD, x * 0.7, 0.78, -2.28, 0.32, 0.16, 0.2);
      l.box(TAIL, x * 0.82, 1, 2.36, 0.14, 0.42, 0.08);
    }
    b.box(0xf4f4f0, 0, 0.66, 2.38, 0.46, 0.14, 0.05);
    wheels(b, 0.86, [-1.5, 1.5]);
    return [b, l];
  },
  // Trucks carry painted panels, a nod to local truck art.
  truck(c) {
    const b = new Builder(), l = new Builder();
    b.box(DARK, 0, 0.62, 0.2, 1.8, 0.22, 6.6);
    hull(b, c, [[1.7, 0.5], [3.4, 0.5], [3.45, 1.3], [3.25, 2.2], [1.7, 2.3]], 2.2);
    b.box(GLASS, 0, 1.72, -3.32, 1.9, 0.6, 0.14, { rx: 0.18 });
    b.box(0xb8542a, 0, 1.55, 0.95, 2.3, 1.65, 4.9);
    const art = [0xf7c71e, 0xe0245e, 0x1f9ed6, 0x22a861];
    for (let i = 0; i < 4; i++) {
      b.box(art[i], 0, 1.62, -0.85 + i * 1.2, 2.36, 1.1, 0.95);
      b.box(art[(i + 1) % 4], -0.84 + i * 0.56, 1.72, 3.42, 0.5, 0.95, 0.06);
    }
    b.box(0xf4f4f0, 0, 1.05, 3.43, 2.2, 0.12, 0.05);
    for (const x of [-0.88, 0.88]) { l.box(HEAD, x, 0.9, -3.45, 0.32, 0.2, 0.1); l.box(TAIL, x, 0.72, 3.5, 0.34, 0.16, 0.08); }
    wheels(b, 0.98, [-2.3, 1.4, 2.5], 0.46, 0.32);
    return [b, l];
  },
  bus(c) {
    const b = new Builder(), l = new Builder();
    hull(b, c, [[-4.7, 0.45], [4.6, 0.45], [4.75, 1.3], [4.5, 2.85], [-4.6, 2.9]], 2.4, 0.1);
    b.box(GLASS, 0, 2.05, 0.1, 2.46, 0.72, 8.3);
    for (let i = 0; i < 7; i++) b.box(c, 0, 2.05, -3.3 + i * 1.15, 2.49, 0.74, 0.12);
    b.box(GLASS, 0, 1.95, -4.62, 2.05, 1.05, 0.22, { rx: 0.1 });
    b.box(GLASS, 0, 2.15, 4.68, 1.8, 0.7, 0.12);
    b.box(0xf7e9c8, 0, 1.2, 0, 2.48, 0.2, 9.1);
    b.box(0xf7c71e, 0, 1.42, 4.74, 1.5, 0.34, 0.06);
    for (const x of [-0.92, 0.92]) { l.box(HEAD, x, 0.82, -4.76, 0.36, 0.22, 0.12); l.box(TAIL, x, 0.95, 4.76, 0.26, 0.4, 0.08); }
    wheels(b, 1.04, [-3.1, 2.8], 0.48, 0.32);
    return [b, l];
  },
};
const COLORS = {
  sedan: [0xd9dde3, 0x8f1d2c, 0x2b4a7a, 0x3a3f49, 0xc9b27c], cng: [0], micro: [0xe8e8e4, 0x7b8794, 0x274d3d],
  truck: [0xd98e1f, 0x1f6f9e], bus: [0xc22b2b, 0x1d7fae, 0x2a8f4f],
};
const cache = new Map();

function assemble(key, parts, w, l) {
  if (!cache.has(key)) cache.set(key, parts().map((p) => p.build()));
  const [body, lamps] = cache.get(key);
  const group = new THREE.Group();
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.scale.set(w + 0.5, 1, l + 0.5);
  shadow.position.y = 0.05;
  const model = new THREE.Group();
  model.add(new THREE.Mesh(body, paintMat), new THREE.Mesh(lamps, lampMat));
  group.add(shadow, model);
  group.traverse((o) => { o.frustumCulled = false; });
  group.model = model;
  return group;
}
const shadowGeo = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2);
{ // squared-off oval reads better under a car than a circle
  const p = shadowGeo.attributes.position;
  for (let i = 0; i < p.count; i++) for (const a of ['X', 'Z']) {
    const v = p[`get${a}`](i) * 2;
    p[`set${a}`](i, Math.sign(v) * Math.abs(v) ** 0.45 / 2);
  }
}

export const playerCar = (car) => assemble(`p-${car.id}`, () => buildCar(car.body, car.paint), 1.8, 4.3);
export function trafficCar(t) {
  const list = COLORS[t.kind];
  const c = list[Math.floor(t.look * list.length)];
  return assemble(`${t.kind}-${c}`, () => VEHICLES[t.kind](c), t.w, t.l);
}
export const trafficKey = (t) => `${t.kind}-${Math.floor(t.look * COLORS[t.kind].length)}`;
