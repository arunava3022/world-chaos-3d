import { highwayX } from './highway-map.js';
import { bank, farBank } from './pass-map.js';
export const trailZ = (x) => 3050 + 6 * Math.sin((x + 69) * 0.07) + 12 * Math.sin((x + 69) * 0.025);
export const trailStart = { x: -69, z: trailZ(-69), yaw: Math.PI / 2 + 0.5 };
export const benches = [-64, 4, 76, 142].map((x, i) => ({
  x,
  z: trailZ(x) + (i % 2 ? -1 : 1) * 3.45,
  side: i % 2 ? -1 : 1,
}));
export const smooth = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Fernwood has a long, low open valley with broad rounded shoulders,
// well below the crests of the glaciated northern range.
export function greenRelief(x, z, noise) {
  const verge = smooth(Math.abs(x - highwayX(z)), 10, 108);
  const meadow = 1 - smooth(Math.abs(z - trailZ(x)), 24, 173);
  const fold = 10 + 20 * noise(x * 0.007, z * 0.007) + Math.sin(z * 0.036 + x * 0.022) * 4;
  const rise = 3.5 + 3.2 * Math.cos(x * 0.036 + 2.35) + 1.6 * Math.sin(x * 0.097 + z * 0.025);
  const valley = verge * ((1 - meadow) * fold + meadow * rise);
  const spine = smooth(Math.abs(x), 150, 820);
  const hill =
    74 +
    206 * noise(x * 0.0024, z * 0.0036) +
    49 * Math.sin(x * 0.011 - z * 0.007) +
    32 * noise(x * 0.008, z * 0.009);
  return valley + verge * spine * hill;
}

// Sample the exact triangles used by Three. The bins are horizontal and
// independent of map zoom, with no raycasts through the forest or traffic.
export function groundIndex() {
  const tiles = new Map();
  function add(geometry) {
    const points = geometry.attributes.position.array,
      ix = geometry.index.array;
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i] * 3,
        b = ix[i + 1] * 3,
        c = ix[i + 2] * 3;
      const ax = points[a],
        az = points[a + 2],
        bx = points[b],
        bz = points[b + 2],
        cx = points[c],
        cz = points[c + 2];
      const left = Math.floor(Math.max(-580, Math.min(ax, bx, cx)) / 24),
        right = Math.floor(Math.min(660, Math.max(ax, bx, cx)) / 24);
      const bottom = Math.floor(Math.max(-4000, Math.min(az, bz, cz)) / 24),
        top = Math.floor(Math.min(4000, Math.max(az, bz, cz)) / 24);
      if (left > right || bottom > top) continue;
      const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(det) < 1e-8) continue;
      const tri = {
        ax,
        az,
        y: points[a + 1],
        u: (cz - az) / det,
        v: (ax - cx) / det,
        w: (az - bz) / det,
        k: (bx - ax) / det,
        dy: points[b + 1] - points[a + 1],
        ey: points[c + 1] - points[a + 1],
      };
      for (let j = bottom; j <= top; j++)
        for (let k = left; k <= right; k++) {
          const key = k + j * 128;
          if (!tiles.has(key)) tiles.set(key, []);
          tiles.get(key).push(tri);
        }
    }
  }
  function height(x, z) {
    const ts = tiles.get(Math.floor(x / 24) + 128 * Math.floor(z / 24));
    let y = -0.14;
    if (ts)
      for (const f of ts) {
        const dx = x - f.ax,
          dz = z - f.az;
        const u = f.u * dx + f.v * dz;
        if (u < -1e-6 || u > 1.000001) continue;
        const v = f.w * dx + f.k * dz;
        if (v >= -1e-6 && u + v <= 1.000001) y = Math.max(y, f.y + f.dy * u + f.ey * v);
      }
    return y;
  }
  // Do not let a ground walk become a climb up the waterfall face.
  function walkable(p, from) {
    if (Math.abs(p.z) < 1000 && p.x >= farBank(p.z) - 1 && p.x <= bank(p.z) + 0.4) return false;
    const y = height(p.x, p.z);
    if (!from) return y < 205;
    const d = Math.hypot(p.x - from.x, p.z - from.z);
    return y < 205 && Math.abs(y - height(from.x, from.z)) <= 0.09 + d * 1.04;
  }
  return { add, height, walkable };
}
export function restingSpot(p) {
  return benches.find((b) => Math.hypot(p.x - b.x, p.z - b.z) < 2.25);
}
export function sit(p) {
  if (!p.seated) {
    p.speed = 0;
    p.steer = 0;
    const b = restingSpot(p);
    if (b) Object.assign(p, { x: b.x, z: b.z - 0.12 * b.side, yaw: b.side === 1 ? 0 : Math.PI });
    p.seated = b ? 'bench' : 'grass';
  } else p.seated = false;
}
