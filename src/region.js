import { terrainFeatures } from './terrain-features.js';
import { drain } from './rivers.js';
import * as T from 'three';
import { frameAt, EARTH } from './geography.js';
const { clamp, lerp, smoothstep } = T.MathUtils;
const size = 420;
let seed = 487263;
const lut = Float32Array.from({ length: 65536 }, () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2147483648 - 1;
});
export function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y);
  let u = x - i,
    v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = i & 255,
    b = (i + 1) & 255,
    c = (j & 255) << 8,
    d = ((j + 1) & 255) << 8;
  return (lut[a + c] * (1 - u) + lut[b + c] * u) * (1 - v) + (lut[a + d] * (1 - u) + lut[b + d] * u) * v;
}
function ridged(x, z) {
  let s = 0,
    amplitude = 0.53;
  for (let i = 0; i < 6; i++) {
    let ridge = 1 - Math.abs(noise(x, z));
    s += amplitude * ridge * ridge;
    amplitude *= 0.55;
    const prev = x;
    x = x * 1.67 + z * 1.29 + 3.4;
    z = z * 1.67 - prev * 1.29 + 2;
  }
  return s;
}
function bilinear(data, n, x, z) {
  const i = Math.min(n - 2, Math.max(0, Math.floor(x))),
    j = Math.min(n - 2, Math.max(0, Math.floor(z)));
  const u = clamp(x - i, 0, 1),
    v = clamp(z - j, 0, 1),
    k = j * n + i;
  return lerp(lerp(data[k], data[k + 1], u), lerp(data[k + n], data[k + n + 1], u), v);
}

// Mirrored, smoothly interpolated samples from Alpine elevation tiles.
function relief(data, x, z) {
  x = 511 - Math.abs((((x % 1022) + 1022) % 1022) - 511);
  z = 511 - Math.abs((((z % 1022) + 1022) % 1022) - 511);
  const a = Math.min(510, x | 0),
    b = Math.min(510, z | 0),
    i = (b * 512 + a) * 4;
  return lerp(lerp(data[i], data[i + 4], x - a), lerp(data[i + 2048], data[i + 2052], x - a), z - b) / 255;
}
export class Region {
  constructor(geo, site, quality, cx = 0, cz = 0) {
    this.geo = geo;
    this.site = site;
    this.frame = frameAt(site.point);
    this.size = size;
    this.n = { high: 361, medium: 241, low: 181 }[quality];
    this.step = size / (this.n - 1);
    this.x = Math.round(cx / 84) * 84 - size / 2;
    this.z = Math.round(cz / 84) * 84 - size / 2;
    const n = this.n;
    this.heights = new Float32Array(n * n);
    this.green = new Float32Array(n * n);
    this.ice = new Float32Array(n * n);
    this.shadow = new Float32Array(n * n);
    this.ao = new Float32Array(n * n);
    this.generate();
    terrainFeatures(this);
    drain(this);
    for (let k = 0; k < this.heat.length; k++) if (this.heat[k] > 0.18) this.river[k] = 0;
    this.shadows();
  }
  generate() {
    const { geo, n, frame, x, z, step } = this;
    const m = 141,
      spacing = size / (m - 1),
      count = m * m;
    const shore = new Float32Array(count),
      rugged = new Float32Array(count),
      uplift = new Float32Array(count),
      wet = new Float32Array(count),
      snow = new Float32Array(count),
      tect = new Float32Array(count);
    const p = new T.Vector3(),
      d = {};
    for (let j = 0; j < m; j++)
      for (let i = 0; i < m; i++) {
        const k = i + j * m,
          X = x + i * spacing,
          Z = z + j * spacing;
        // Anchor detail to planet coordinates so revisiting a valley from
        // a different landing point preserves its ridges and inlets.
        frame.point(X, Z, p);
        const chord = EARTH * p.z - 6256;
        const tx = EARTH * p.x + 860 + 0.38 * chord,
          tz = 850 - EARTH * p.y - 0.25 * chord;
        const u = X + noise(tx * 0.035, tz * 0.035) * 2.4,
          v = Z + noise(tx * 0.044 + 27, tz * 0.044) * 2.4;
        geo.sample(frame.point(u, v, p), d);
        const belt = Math.exp(-d.seam / 53) * smoothstep(d.overlap, 0, 32);
        const width = Math.max(
          8,
          10 + noise(tx * 0.019, tz * 0.019) * 5 + noise(tx * 0.055, tz * 0.055) * 1.7,
        );
        // Shallow contact forms a strait. Deep convergence closes it.
        const compression = smoothstep(d.overlap, 32, 105);
        const channel = d.seam - width + Math.max(0, 16 - d.overlap) * 0.45;
        shore[k] = Math.min(75, d.depth, channel + 48 * compression);
        if (d.depth <= 0) shore[k] = Math.max(-60, d.depth);
        tect[k] = belt * (1 + 0.5 * compression);
        uplift[k] = Math.min(18, d.height * 22);
        rugged[k] = clamp(d.rough * 1.22 + d.gradient * 0.28, 0, 1);
        wet[k] = clamp(0.2 + d.green * 0.92 - 0.18 * d.height + 0.18 * belt, 0, 1);
        snow[k] = smoothstep(Math.abs(p.y), 0.7, 0.985);
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = i + j * n,
          a = (i * step) / spacing,
          b = (j * step) / spacing;
        frame.point(x + i * step, z + j * step, p);
        const chord = EARTH * p.z - 6256;
        const X = EARTH * p.x + 860 + 0.38 * chord,
          Z = 850 - EARTH * p.y - 0.25 * chord;
        const coast = bilinear(shore, m, a, b);
        const cut = coast + Math.min(1, Math.abs(coast) * 0.6) * noise(X * 0.26, Z * 0.26) * 1.45;
        const pressure = bilinear(tect, m, a, b),
          rough = bilinear(rugged, m, a, b);
        this.ice[k] = bilinear(snow, m, a, b);
        this.green[k] = bilinear(wet, m, a, b);
        if (cut <= 0) {
          this.heights[k] = Math.max(-9, cut * 0.47 - 0.1);
          continue;
        }
        const wx = X + 8 * noise(X * 0.014 + 2, Z * 0.014) + 2.1 * noise(X * 0.048, Z * 0.048);
        const wz = Z + 8 * noise(X * 0.014, Z * 0.014 - 41) + 1.8 * noise(X * 0.046 - 4, Z * 0.046);
        const folds = ridged(wx * 0.022, wz * 0.022);
        const base = relief(geo.alpine, wx * 1.35 + 215, wz * 1.35 + 133);
        const fine = relief(geo.alpine, (X - 0.91 * chord) * 3.51 + 141, (Z + 1.05 * chord) * 3.51 + 271);
        const rock = bilinear(uplift, m, a, b) * 0.37;
        const mass = base * 0.63 + fine * 0.19 + folds * 0.18;
        const h = 0.28 + rock + (2.1 + rough * 7.6 + pressure * 15.5) * mass + pressure * 0.32;
        const rise = smoothstep(cut, 0, 15 + 6 * (1 - pressure));
        const rolling = (noise(wx * 0.081, wz * 0.081) + 0.5 * noise(wx * 0.32, wz * 0.32)) * 0.31;
        this.heights[k] = Math.max(
          0.02,
          Math.min(
            19,
            h * (0.15 * Math.min(1, cut * 0.16) + 0.85 * rise) + rolling * Math.min(1, cut * 0.18),
          ),
        );
      }
    // Diffuse single-cell spires while retaining sharp coves.
    const temp = this.heights.slice();
    for (let j = 1; j < n - 1; j++)
      for (let i = 1; i < n - 1; i++) {
        const k = i + j * n;
        if (temp[k] > 0)
          this.heights[k] = Math.max(
            0.01,
            lerp(temp[k], (temp[k - 1] + temp[k + 1] + temp[k - n] + temp[k + n]) * 0.25, 0.57),
          );
      }
  }
  shadows() {
    // Horizon from the northwest. Accumulate a soft shadow and estimate
    // sky visibility from surrounding ridges at three different distances.
    const { n, step, heights: h } = this;
    const line = new Float32Array(n * n);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const k = j * n + i;
        const v = i && j ? line[k - 1] * 0.37 + line[k - 1 - n] * 0.63 - step * 0.49 : -50;
        line[k] = Math.max(v, h[k]);
        this.shadow[k] = 1 - smoothstep(v - h[k], -0.38, 1.2) * 0.81;
        let occlusion = 0;
        for (const r of [1, 4, 11]) {
          if (i < r || j < r || i >= n - r || j >= n - r) continue;
          const avg = (h[k - r] + h[k + r] + h[k - r * n] + h[k + r * n]) * 0.25;
          occlusion += clamp((avg - h[k]) / (r * step), 0, 1);
        }
        this.ao[k] = 1 - 0.22 * occlusion;
      }
  }
  get(x, z) {
    // Match the actual diagonal of each rendered pair of triangles.
    const n = this.n,
      h = this.heights,
      u = clamp((x - this.x) / this.step, 0, n - 1),
      v = clamp((z - this.z) / this.step, 0, n - 1);
    const i = Math.min(n - 2, Math.floor(u)),
      j = Math.min(n - 2, Math.floor(v)),
      a = u - i,
      b = v - j,
      k = i + j * n;
    return a + b < 1
      ? h[k] * (1 - a - b) + h[k + 1] * a + h[k + n] * b
      : h[k + n + 1] * (a + b - 1) + h[k + 1] * (1 - b) + h[k + n] * (1 - a);
  }
  // Frame the actual terrain. Prefer water in the foreground and ridges on
  // both sides. A manual pin stays in the middle of the view.
  approach() {
    let best = -Infinity,
      pose;
    for (let i = 0; i < 48; i++) {
      const yaw = (i * Math.PI) / 24,
        dx = Math.sin(yaw),
        dz = -Math.cos(yaw);
      let score = 0,
        front = 0,
        high = 0;
      for (let s = -36; s <= 72; s += 6) {
        const y = this.get(dx * s, dz * s);
        if (s <= 0) front = Math.max(front, y);
        if (s < 26) score += y <= 0 ? 2 : -y * 0.26;
        const span = (s + 50) * 0.41;
        for (let side of [-1, 1]) {
          const h = this.get(dx * s + dz * side * span, dz * s - dx * side * span);
          high = Math.max(high, h);
          score += Math.min(h, 16) * 0.115;
        }
        if (s > 30) score += Math.min(12, y) * 0.18;
      }
      if (score > best) {
        best = score;
        const y = Math.max(5.7, front + 3.6, high * 0.65, this.get(-dx * 38, -dz * 38) + 3.2);
        pose = {
          x: -dx * 38,
          z: -dz * 38,
          y,
          yaw,
          pitch: -Math.atan2(y - Math.max(0, this.get(0, 0)) * 0.55, 38) - 0.1,
        };
      }
    }
    return pose;
  }
}
