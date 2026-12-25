// Low-poly building blocks. Shapes are merged into one mesh per material, which
// keeps the number of draw calls small enough for cheap phones.
import * as THREE from 'three';

export const bend = { value: new THREE.Vector2(0, 0) };

// Curves the world away from the camera so the road seems to turn and roll.
export function bendable(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBend = bend;
    shader.vertexShader = 'uniform vec2 uBend;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      mvPosition.xy += uBend * mvPosition.z * mvPosition.z;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  return material;
}

const color = new THREE.Color();
const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();
const quat = new THREE.Quaternion();

export class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; }

  add(geometry, hex, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    matrix.compose(new THREE.Vector3(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    g.applyMatrix4(matrix);
    const n = g.attributes.position.count;
    for (const v of g.attributes.position.array) this.pos.push(v);
    for (const v of g.attributes.normal.array) this.nor.push(v);
    if (g.attributes.uv) for (const v of g.attributes.uv.array) this.uv.push(v);
    else for (let i = 0; i < n * 2; i++) this.uv.push(0);
    color.set(hex);
    for (let i = 0; i < n; i++) this.col.push(color.r, color.g, color.b);
    g.dispose();
    return this;
  }
  box(hex, x, y, z, w, h, d, o) { return this.add(UNIT, hex, x, y, z, { ...o, sx: w, sy: h, sz: d }); }
  tube(hex, x, y, z, r1, r2, h, sides = 8, o) { return this.add(new THREE.CylinderGeometry(r1, r2, h, sides), hex, x, y, z, o); }
  ball(hex, x, y, z, r, o) { return this.add(new THREE.IcosahedronGeometry(r, 1), hex, x, y, z, o); }

  // Four walls whose texture repeats every `tile` metres.
  walls(hex, x, z, w, h, d, tile) {
    const c = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
    const normals = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    color.set(hex);
    for (let i = 0; i < 4; i++) {
      const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4];
      const u = Math.max(1, Math.round((i % 2 ? d : w) / tile)), v = Math.max(1, Math.round(h / tile));
      const P = [[ax, 0, az, 0, 0], [bx, 0, bz, u, 0], [bx, h, bz, u, v], [ax, 0, az, 0, 0], [bx, h, bz, u, v], [ax, h, az, 0, v]];
      for (const p of P) {
        this.pos.push(x + p[0], p[1], z + p[2]);
        this.nor.push(normals[i][0], 0, normals[i][1]);
        this.uv.push(p[3], p[4]);
        this.col.push(color.r, color.g, color.b);
      }
    }
    return this;
  }

  // Flat strip along the road, cut into pieces so it can bend.
  strip(hex, x, y, w, zNear, zFar, piece = 6) {
    const n = Math.max(1, Math.ceil((zNear - zFar) / piece));
    const g = new THREE.PlaneGeometry(w, zNear - zFar, 1, n);
    return this.add(g, hex, x, y, (zNear + zFar) / 2, { rx: -Math.PI / 2 });
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}
const UNIT = new THREE.BoxGeometry(1, 1, 1);

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function seeded(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
