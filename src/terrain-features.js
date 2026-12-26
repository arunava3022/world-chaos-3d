import * as T from 'three';
import { EARTH, ll, angles } from './geography.js';
const { clamp, lerp, smoothstep } = T.MathUtils;

// Geographic anchors move with their plate. The cones and eruptions are fictional.
export const vents = [
  ['Mount Fuji', 0, 138.727, 35.361],
  ['Etna', 2, 14.993, 37.751],
  ['Kilimanjaro', 1, 37.355, -3.067],
  ['Rainier', 3, -121.76, 46.85],
  ['Cotopaxi', 4, -78.436, -0.681],
  ['Ruapehu', 5, 175.57, -39.28],
  ['Erebus', 6, 167.16, -77.53],
  ['Merapi', 0, 110.446, -7.54],
  ['Popocatépetl', 3, -98.62, 19.02],
  ['Vesuvius', 2, 14.426, 40.82],
  ['Mount Kenya', 1, 37.308, -0.15],
  ['Villarrica', 4, -71.93, -39.42],
];
export const reserves = [
  ['Serengeti', 1, 34.83, -2.33],
  ['Amazon basin', 4, -60.85, -3.1],
  ['Australian bush', 5, 147.5, -33.6],
  ['Alpine pass', 2, 8.01, 46.58],
  ['Yellowstone', 3, -110.6, 44.58],
  ['Bengal forest', 0, 88.35, 22.45],
  ['Antarctic coast', 6, 22.14, -70.32],
];
export function anchored(geo, [type, id, lon, lat]) {
  const point = ll(lon, lat).applyQuaternion(geo.planet.meshes[id].quaternion);
  const ids = geo.under(point);
  if (!ids.includes(id)) ids.unshift(id);
  else ids.sort((a, b) => Number(b === id) - Number(a === id));
  return { point, ids, type };
}

export function project(r, p) {
  const a = p.angleTo(r.site.point);
  if (a > 0.45) return;
  const m = a ? (EARTH * a) / Math.sin(a) : EARTH;
  return { x: p.dot(r.frame.east) * m, z: -p.dot(r.frame.north) * m };
}
function inside(r, x, z, pad = 0) {
  return Math.max(Math.abs(x - r.x - 210), Math.abs(z - r.z - 210)) < 210 - pad;
}
function patch(r, x, z, span, fn) {
  const { step, n } = r;
  const i = Math.round((x - r.x) / step),
    j = Math.round((z - r.z) / step),
    radius = Math.ceil(span / step);
  for (let b = Math.max(0, j - radius); b <= Math.min(n - 1, j + radius); b++)
    for (let a = Math.max(0, i - radius); a <= Math.min(n - 1, i + radius); a++) {
      fn(a + b * n, r.x + a * step - x, r.z + b * step - z);
    }
}
function volcanoes(r) {
  const list = [];
  function cone(point, name, pressure) {
    const v = project(r, point);
    if (!v || !inside(r, v.x, v.z, 24)) return;
    const { x, z } = v;
    if (list.some((c) => Math.hypot(x - c.x, z - c.z) < 32)) return;
    const rim = Math.max(0, r.get(x, z)) + 7 + pressure * 3;
    list.push({ ...v, name, rim, pressure });
    patch(r, x, z, 22, (k, dx, dz) => {
      const d = Math.hypot(dx, dz),
        a = Math.atan2(dz, dx);
      if (d >= 21) return;
      const cut = Math.max(0, d - 3.5);
      const flutes = (Math.sin(13 * a + d * 0.28) * 0.27 + Math.cos(7 * a) * 0.45) * smoothstep(d, 2, 7);
      const cone = rim - cut * (0.71 - 0.011 * cut) - 2.4 * (1 - smoothstep(d, 0.7, 3.6)) + flutes;
      const w = 1 - smoothstep(d, 6, 21);
      r.heights[k] = lerp(r.heights[k], Math.max(0.08, cone), w);
      r.green[k] *= 1 - w;
      r.heat[k] = Math.max(0, 1 - d / 21);
    });
  }
  for (const site of r.geo.sites) {
    if (site.vent) cone(site.vent, 'Rift volcano', clamp(site.overlap / 300, 0.35, 1));
  }
  for (const vent of vents) cone(anchored(r.geo, vent).point, vent[0], 0.45);
  return list;
}

// Profiles use a longitudinal station s and a lateral offset b, in regional km.
export function bend(s) {
  const d = Math.max(0, Math.abs(s) - 9);
  return Math.sign(s) * 2.6 * (1 - Math.cos(d * 0.19));
}
export function roadPoint(road, s, b = 0) {
  b += bend(s);
  return { x: road.x + road.c * s - road.q * b, z: road.z + road.q * s + road.c * b };
}
export function local(road, x, z) {
  const dx = x - road.x,
    dz = z - road.z;
  const s = dx * road.c + dz * road.q;
  return { s, b: dz * road.c - dx * road.q - bend(s) };
}
export function grade(road, s) {
  const i = clamp(s + 32, 0, 64),
    k = Math.min(63, Math.floor(i));
  return lerp(road.levels[k], road.levels[k + 1], i - k);
}
function plan(r, cx, cz) {
  let choice,
    high = -Infinity;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const x = cx + i * 7,
        z = cz + j * 7;
      if (r.get(x, z) < 0.12) continue;
      for (let a = 0; a < 12; a++) {
        const q = Math.sin((a * Math.PI) / 12),
          c = Math.cos((a * Math.PI) / 12);
        const trial = { x, z, q, c };
        if (
          r.vents.some((v) => {
            const { s, b } = local(trial, v.x, v.z);
            return Math.abs(s) < 43 && Math.abs(b) < 19;
          })
        )
          continue;
        let dry = 0,
          gradeChange = 0,
          prev;
        for (let s = -32; s <= 32; s += 2) {
          const p = roadPoint(trial, s),
            y = r.get(p.x, p.z);
          if (y > 0.07) dry++;
          if (prev !== undefined) gradeChange += Math.abs(Math.max(0, y) - prev);
          prev = Math.max(0, y);
        }
        if (dry < 17) continue;
        const h = (s) => r.get(x + c * s, z + q * s);
        const valley = (Math.max(0, h(-7)) + Math.max(0, h(7))) * 0.5;
        // At high elevations, bore through the pass to shorten the climb.
        const summit = Math.min(h(-1), h(1));
        const low = Math.max(0.45, summit > 5 ? Math.min(valley, summit - 1.68) : valley);
        const relief = Math.min(h(-1), h(1)) - low;
        const tunnel = relief > 1.22;
        const score =
          dry * 0.4 - gradeChange * 0.18 + (tunnel ? 8 : 0) + Math.min(2, relief) - 0.18 * (i * i + j * j);
        if (score > high) {
          high = score;
          choice = { ...trial, tunnel, low };
        }
      }
    }
  if (!choice) return;
  const road = choice,
    levels = (road.levels = []);
  for (let s = -32; s <= 32; s++) {
    let sum = 0;
    for (let i = -2; i <= 2; i++) {
      const p = roadPoint(road, s + i);
      sum += Math.max(0.26, r.get(p.x, p.z));
    }
    levels.push(road.tunnel && Math.abs(s) <= 7 ? road.low : sum / 5 + 0.08);
  }
  // A bounded grade turns depressions into viaducts and high ground into cuttings.
  for (const sign of [-1, 1])
    for (let i = 1; i <= 32; i++) {
      const k = 32 + sign * i,
        prev = levels[k - sign];
      levels[k] = clamp(levels[k], prev - 0.16, prev + 0.16);
    }
  return road;
}
function cutRoad(r, road) {
  patch(r, road.x, road.z, 40, (k, dx, dz) => {
    const { s, b } = local(road, road.x + dx, road.z + dz);
    const t = Math.abs(s),
      width = Math.abs(b);
    if (width > 6 || t > 36) return;
    const h = grade(road, s);
    const weight = (1 - smoothstep(width, 2.8, 6)) * (1 - smoothstep(t, 32, 36));
    const old = r.heights[k];
    let bed = Math.min(old, h - 0.22);
    if (road.tunnel) {
      const roof = 1 - smoothstep(t, 2.3, 5.3);
      bed = lerp(bed, Math.max(h + 1.45, old), roof);
      if (width < 5.9 && t < 12) {
        r.bore[3 * k] = s;
        r.bore[3 * k + 1] = b;
        r.bore[3 * k + 2] = h;
      }
    }
    r.heights[k] = lerp(old, bed, weight);
  });
}
export function terrainFeatures(r) {
  r.heat = new Float32Array(r.n * r.n);
  r.bore = new Float32Array(3 * r.n * r.n);
  r.vents = volcanoes(r);
  r.roads = [];
  const cx = r.x + 210,
    cz = r.z + 210;
  for (const i of [0, 1, -1, 2, -2])
    for (const j of [0, 1, -1, 2, -2]) {
      const x = cx + i * 84,
        z = cz + j * 84;
      const p = r.frame.point(x, z);
      if (
        (r.site.ids.length === 1 && r.site.ids[0] === 6) ||
        r.geo.under(p).includes(6) ||
        Math.abs(p.y) > 0.965
      )
        continue;
      const road = plan(r, x, z);
      if (road) r.roads.push(road);
    }
  for (const road of r.roads) cutRoad(r, road);
  r.roads = r.roads.filter((road) => inside(r, road.x, road.z, 90));
}

export function habitat(r, x, z) {
  const p = r.frame.point(x, z),
    d = r.geo.sample(p, {});
  const ids = r.geo.under(p);
  // A dry contact permits interchange. Straits keep populations apart.
  const joined = ids.length > 1 && d.overlap > 60 && d.seam < 95 && r.get(x, z) > 0;
  ids.sort((a, b) => r.geo.at(p, b) - r.geo.at(p, a));
  const residents = ids.slice(0, joined ? 2 : 1).map((id) => {
    const [lon, lat] = angles(r.geo.source(p, id));
    const cold = Math.abs(lat) > 53;
    if (id === 6) return ['Penguin', 'Ice'];
    if (id === 5) return ['Kangaroo', 'Eucalyptus'];
    if (id === 4) return Math.abs(lat) > 23 ? ['Guanaco', 'Cypress'] : ['Macaw', 'Kapok'];
    if (id === 3) return cold ? ['Caribou', 'Spruce'] : ['Bison', 'Pine'];
    if (id === 2) return ['Stag', cold ? 'Spruce' : 'Oak'];
    if (id === 1) return lat > 17 ? ['Camel', 'Date palm'] : ['Giraffe', 'Acacia'];
    if (cold) return ['Caribou', 'Larch'];
    return lat < 29 ? ['Elephant', lon > 95 ? 'Palm' : 'Banyan'] : ['Stag', 'Cedar'];
  });
  return { joined, ids, residents };
}

// A tunnel is an exception to the height-field collision floor. Only admit
// cameras crossing a portal from outside or already travelling in the bore.
export function passage(roads, old, p) {
  for (const road of roads) {
    if (!road.tunnel) continue;
    const from = local(road, old.x, old.z),
      to = local(road, p.x, p.z);
    if (
      Math.abs(to.s) > 6.6 ||
      Math.abs(from.b) > 0.445 ||
      old.y > road.low + 0.72 ||
      old.y < road.low - 0.09 ||
      Math.abs(from.s) > 8.6
    )
      continue;
    const b = clamp(to.b, -0.383, 0.383);
    const cap = road.low + 0.28 + Math.sqrt(0.46 ** 2 - b * b);
    return { ...roadPoint(road, to.s, b), floor: road.low + 0.123, cap };
  }
}
