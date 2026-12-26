// The geographic frame stays fixed when the player turns the globe to look around.
import * as T from 'three';
import { lands, DEG, Y } from './planet.js';
import countries from './countries.json' with { type: 'json' };
import weights from './weights.json' with { type: 'json' };

export const landmarks = [
  ['Giza pyramids', 1, 31.1342, 29.9792],
  ['Eiffel Tower', 2, 2.2945, 48.8584],
  ['Christ the Redeemer', 4, -43.2105, -22.9519],
  ['Taj Mahal', 0, 78.0421, 27.1751],
  ['Empire State Building', 3, -73.9857, 40.7484],
];
export const EARTH = 6371;
const W = 4096,
  H = 2048,
  K = W / (2 * Math.PI),
  cell = EARTH / K;
const { clamp } = T.MathUtils;
export const ll = (lon, lat) => new T.Vector3().setFromSphericalCoords(1, (90 - lat) * DEG, lon * DEG);
export const angles = (p) => [Math.atan2(p.x, p.z) / DEG, Math.asin(clamp(p.y, -1, 1)) / DEG];
export const title = (site) => site.ids.map((i) => lands[i].name).join(' × ') || 'Open ocean';
export function moved(q) {
  return Math.abs(q.w) < 0.99999995;
}
export function frameAt(p) {
  const east = new T.Vector3().crossVectors(Y, p);
  if (east.lengthSq() < 1e-8) east.set(1, 0, 0);
  east.normalize();
  const north = new T.Vector3().crossVectors(p, east);
  return {
    east,
    north,
    point(x, z, out = new T.Vector3()) {
      // Azimuthal equidistant projection. x east, negative z north.
      const r = Math.sqrt(x * x + z * z),
        a = r / EARTH,
        s = r ? Math.sin(a) / r : 0;
      return out
        .copy(p)
        .multiplyScalar(Math.cos(a))
        .addScaledVector(east, s * x)
        .addScaledVector(north, -s * z)
        .normalize();
    },
  };
}

// Distance from each pixel to the boundary of its own plate, including the ocean.
// Costs are in km. Longitude cells narrow as we approach the poles.
function coastDistance(ids) {
  const d = new Uint16Array(W * H).fill(30000);
  for (const dir of [1, -1]) {
    for (let y = dir === 1 ? 0 : H - 1; y >= 0 && y < H; y += dir) {
      const dy = W * dir,
        lat = Math.PI / 2 - (y + 0.5) / K;
      const dx = Math.max(1, Math.round(cell * Math.cos(lat))),
        diag = Math.round(Math.hypot(dx, cell));
      for (let n = 0; n < W; n++) {
        const x = dir === 1 ? n : W - 1 - n,
          i = y * W + x;
        const j = n === 0 ? i + dir * (W - 1) : i - dir,
          id = ids[i];
        let v = Math.min(d[i], id === ids[j] ? d[j] + dx : dx * 0.5);
        if (i - dy >= 0 && i - dy < d.length) {
          v = Math.min(
            v,
            ids[i - dy] === id ? d[i - dy] + 10 : 5,
            ids[j - dy] === id ? d[j - dy] + diag : diag * 0.5,
          );
          if (n < W - 1) v = Math.min(v, ids[i - dy + dir] === id ? d[i - dy + dir] + diag : diag * 0.5);
        }
        d[i] = Math.max(1, v);
      }
    }
  }
  return d;
}

// Local 4–12–8–1 network from tools/train.py. Predict unresolved elevation
// variation after blending the two source terrains. No remote inference.
const nodes = [new Float32Array(4), new Float32Array(12), new Float32Array(8), new Float32Array(1)];
export function reliefModel(height, gradient, green, latitude) {
  let a = nodes[0];
  a[0] = height;
  a[1] = gradient;
  a[2] = green;
  a[3] = latitude;
  for (let k = 0; k < 3; k++) {
    const w = weights[k],
      b = nodes[k + 1];
    for (let i = 0; i < b.length; i++) {
      let sum = w[a.length][i];
      for (let j = 0; j < a.length; j++) sum += a[j] * w[j][i];
      b[i] = Math.max(0, sum);
    }
    a = b;
  }
  return Math.min(1, a[0]);
}
async function readMap(file) {
  const img = new Image();
  img.src = window.localAssets?.[file] || 'assets/' + file;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height).data;
}
export async function loadGeology() {
  const [base, alpine, nations] = await Promise.all(
    ['geology.png', 'alpine.png', 'nations.png'].map(readMap),
  );
  return { base, alpine, nations };
}

const work = new T.Vector3();
export class Geography {
  constructor(planet, pixels) {
    this.planet = planet;
    this.ids = planet.ids;
    this.pixels = pixels.base;
    this.nations = pixels.nations;
    this.alpine = pixels.alpine;
    this.distance = coastDistance(this.ids);
    this.transformed = lands.map(() => new T.Quaternion());
    this.sites = [];
    this.pin = null;
    this.cell = new Int32Array(7);
    this.refresh();
  }
  refresh() {
    this.changed = [];
    for (let i = 0; i < 7; i++) {
      this.transformed[i].copy(this.planet.meshes[i].quaternion).invert();
      if (moved(this.transformed[i])) this.changed.push(i);
    }
    this.pin = null;
    this.sites = this.changed.length ? this.contacts() : [];
    // Pick the eruptive point once in Earth coordinates, shared by every
    // landing frame, so approaching from another direction preserves it.
    for (const site of this.sites) {
      if (site.type !== 'Collision') continue;
      site.overlap = this.sample(site.point, {}).overlap;
      if (site.overlap < 90) continue;
      const frame = frameAt(site.point);
      let best = 0;
      for (let i = 0; i < 24; i++) {
        const angle = (i * Math.PI) / 12;
        const point = frame.point(32 * Math.cos(angle), 32 * Math.sin(angle));
        const d = this.sample(point, {});
        const score = Math.min(130, d.overlap) - d.seam;
        if (score > best) {
          best = score;
          site.vent = point;
        }
      }
    }
    this.planet.syncFaults?.(this.sites, this.transformed, this.distance);
  }
  // Original map coordinates under a point on the modified planet.
  source(p, i) {
    return i === -1 ? p.clone() : p.clone().applyQuaternion(this.transformed[i]);
  }
  // The middle of a strait is at sea. Compare the two original
  // shorelines instead of linking to empty water on both source maps.
  origin(site, i) {
    return this.source(site.banks?.[i] || site.point, i);
  }
  originName(site, i) {
    if (i < 0) return 'Ocean';
    const p = this.origin(site, i),
      [lon, lat] = angles(p);
    const u = Math.floor(((lon + 180) / 360) * 2048) & 2047,
      v = clamp(Math.floor(((90 - lat) / 180) * 1024), 0, 1023);
    const name = countries[this.nations[(v * 2048 + u) * 4]];
    return name || lands[i].name;
  }
  at(p, i, linear = false) {
    work.copy(p).applyQuaternion(this.transformed[i]);
    const u = W * 0.5 + K * Math.atan2(work.x, work.z),
      v = H * 0.5 - K * Math.asin(clamp(work.y, -1, 1));
    const ix = Math.floor(u) & 4095,
      iy = clamp(Math.floor(v), 0, H - 1);
    const idx = iy * W + ix;
    this.cell[i] = ((iy >> 1) * 2048 + (ix >> 1)) * 4;
    const d = this.distance,
      ids = this.ids,
      tag = i + 1;
    if (!linear) return ids[idx] === tag ? d[idx] : -d[idx];
    const x = Math.floor(u - 0.5),
      y = clamp(Math.floor(v - 0.5), 0, H - 2);
    const tx = u - 0.5 - x,
      ty = clamp(v - 0.5 - y, 0, 1),
      a = y * W + (x & 4095),
      b = y * W + ((x + 1) & 4095);
    const da = ids[a] === tag ? d[a] : -d[a],
      db = ids[b] === tag ? d[b] : -d[b];
    const dc = ids[a + W] === tag ? d[a + W] : -d[a + W],
      dd = ids[b + W] === tag ? d[b + W] : -d[b + W];
    return (da * (1 - tx) + db * tx) * (1 - ty) + (dc * (1 - tx) + dd * tx) * ty;
  }
  under(p) {
    const ids = [];
    for (let i = 0; i < 7; i++) if (this.at(p, i) > 0) ids.push(i);
    return ids;
  }
  // Every sample considers all seven independent transforms, including hidden layers.
  sample(p, out) {
    let a = -1,
      b = -1,
      top = -Infinity,
      second = -Infinity;
    for (let i = 0; i < 7; i++) {
      const v = this.at(p, i, true);
      if (v > top) {
        b = a;
        second = top;
        a = i;
        top = v;
      } else if (v > second) {
        b = i;
        second = v;
      }
    }
    const collision = second > 0 && Math.abs(this.transformed[a].dot(this.transformed[b])) < 0.99999995;
    const t = collision ? 0.5 * Math.max(0, 1 - (top - second) / 180) : 0;
    const data = this.pixels,
      i = this.cell[a],
      j = this.cell[b];
    out.depth = top;
    out.overlap = collision ? second : 0;
    out.seam = collision ? (top - second) * 0.5 : 9999;
    out.height = ((1 - t) * data[i] + t * data[j]) / 255;
    out.gradient = ((1 - t) * data[i + 1] + t * data[j + 1]) / 255;
    out.green = ((1 - t) * data[i + 2] + t * data[j + 2]) / 255;
    out.rough = top > 0 ? reliefModel(out.height, out.gradient, out.green, Math.abs(p.y)) : 0;
    return out;
  }
  // Sample boundary cells of moved plates first, then the interior. Find the
  // widest contact for each pair and refine to the actual line of equal depth.
  contacts() {
    const best = new Map(),
      gaps = new Map(),
      point = new T.Vector3(),
      ids = this.ids;
    const movedSet = new Set(this.changed);
    for (const a of this.changed) {
      const rot = this.planet.meshes[a].quaternion;
      for (let y = 1; y < H; y += 2) {
        const lat = Math.PI / 2 - (y + 0.5) / K,
          sy = Math.sin(lat),
          cy = Math.cos(lat);
        for (let x = y % 5; x < W; x += 3) {
          const n = y * W + x;
          if (ids[n] !== a + 1) continue;
          const depth = this.distance[n];
          if (depth > 70 && (x % 4 || y % 4 !== 1)) continue;
          const lon = (x + 0.5) / K - Math.PI;
          point.set(Math.sin(lon) * cy, sy, Math.cos(lon) * cy).applyQuaternion(rot);
          for (let b = 0; b < 7; b++) {
            if (
              a === b ||
              (b < a && movedSet.has(b)) ||
              Math.abs(this.transformed[a].dot(this.transformed[b])) > 0.99999995
            )
              continue;
            const depthB = this.at(point, b);
            const key = a * 7 + b;
            if (depthB <= 0) {
              // A near miss can leave a real strait. Search outward from the
              // moving shoreline and require open water between two solid banks.
              if (depth < 8 && depthB > -96 && !best.has(key) && !gaps.has(key)) {
                const bank = frameAt(point);
                const sx = this.at(bank.point(11, 0), b) - this.at(bank.point(-11, 0), b);
                const sz = this.at(bank.point(0, 11), b) - this.at(bank.point(0, -11), b);
                const length = Math.hypot(sx, sz);
                if (length < 3) continue;
                const along = (r) => bank.point((r * sx) / length, (r * sz) / length);
                if (this.at(along(-35), a) < 14 || this.at(along(32 - depthB), b) < 14) continue;
                const mid = along((depth - depthB) * 0.5);
                if (this.at(mid, a, true) < -5 && this.at(mid, b, true) < -5 && !this.under(mid).length)
                  gaps.set(key, {
                    point: mid,
                    ids: [a, b],
                    banks: { [a]: along(-35), [b]: along(32 - depthB) },
                    score: -1000 + depthB,
                    type: 'Strait',
                  });
              }
              continue;
            }
            const score = Math.min(220, Math.min(depth, depthB)) - Math.abs(depth - depthB) * 0.66;
            if (!best.has(key) || score > best.get(key).score)
              best.set(key, { point: point.clone(), ids: [a, b], score, type: 'Collision' });
          }
        }
      }
    }
    for (const site of best.values()) {
      const [a, b] = site.ids;
      const diff = (p) => this.at(p, a, true) - this.at(p, b, true);
      for (let k = 0; k < 8; k++) {
        const p = site.point,
          f = frameAt(p),
          s = diff(p);
        if (Math.abs(s) < 0.15) break;
        const x = (diff(f.point(6, 0)) - diff(f.point(-6, 0))) / 12;
        const z = (diff(f.point(0, 6)) - diff(f.point(0, -6))) / 12;
        const scale = clamp(-s / Math.max(0.1, x * x + z * z), -120, 120);
        const q = f.point(x * scale, z * scale);
        if (this.at(q, a) < 1 || this.at(q, b) < 1 || Math.abs(diff(q)) > Math.abs(s)) break;
        site.point = q;
      }
    }
    for (const [k, v] of gaps) if (!best.has(k)) best.set(k, v);
    return [...best.values()].sort((u, v) => v.score - u.score);
  }
  fromOriginal({ lat, lon }) {
    const point = ll(lon, lat);
    const x = Math.floor(((lon + 180) * W) / 360) & 4095;
    const y = clamp(Math.floor(((90 - lat) * H) / 180), 0, H - 1);
    const i = this.ids[y * W + x] - 1;
    if (i >= 0) point.applyQuaternion(this.planet.meshes[i].quaternion);
    const ids = this.under(point);
    if (ids.includes(i)) ids.sort((a, b) => Number(b === i) - Number(a === i));
    return { point, ids, type: ids.length > 1 ? 'Collision' : 'Map coordinates' };
  }
  place(point) {
    const ids = this.under(point);
    this.pin = { point: point.clone(), ids, type: ids.length > 1 ? 'Collision' : 'Landing pin' };
  }
  destinations(selected) {
    const top = this.planet.snapshot().order.at(-1);
    const priority = selected >= 0 ? selected : top;
    const sites = this.sites
      .slice()
      .sort((a, b) => Number(b.ids.includes(priority)) - Number(a.ids.includes(priority)));
    if (this.pin) sites.unshift(this.pin);
    // Pick a scenic coastal sample rather than open water when the player has no pin.
    const coast = [
      [104.6, 11.3],
      [18.43, -34.15],
      [-5.56, 35.96],
      [-123.2, 49.5],
      [-74.88, -48.74],
      [167.93, -44.61],
      [-63.5, -64.7],
    ];
    const first =
      selected >= 0
        ? selected
        : this.changed.length
          ? this.changed.includes(top)
            ? top
            : this.changed[0]
          : 5;
    for (let j = 0; j < 7; j++) {
      const i = (first + j) % 7;
      const point = ll(...coast[i]).applyQuaternion(this.planet.meshes[i].quaternion);
      sites.push({ point, ids: [i], type: 'Wilderness' });
    }
    for (const [type, i, lon, lat] of landmarks) {
      const point = ll(lon, lat).applyQuaternion(this.planet.meshes[i].quaternion);
      sites.push({ point, ids: [i], type });
    }
    return sites;
  }
}
