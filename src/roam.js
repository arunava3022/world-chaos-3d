import { bank, farBank } from './pass-map.js';
// Local coordinates in metres. All activities start from the current street
// window, using the same map polygons as the visible roads and riverbanks.
export const offset = (p, d, l = 0) => ({
  x: p.x + Math.sin(p.yaw) * d + Math.cos(p.yaw) * l,
  z: p.z - Math.cos(p.yaw) * d + Math.sin(p.yaw) * l,
  yaw: p.yaw,
});
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const heading = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
function inside(ring, x, z) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j],
      b = ring[i];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) hit = !hit;
  }
  return hit;
}
function envelope(rings) {
  let minX = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity;
  for (const ring of rings)
    for (const p of ring) {
      minX = Math.min(minX, p.x);
      minZ = Math.min(minZ, p.z);
      maxX = Math.max(maxX, p.x);
      maxZ = Math.max(maxZ, p.z);
    }
  return { rings, minX, minZ, maxX, maxZ };
}
const contains = (b, x, z) =>
  x >= b.minX &&
  x <= b.maxX &&
  z >= b.minZ &&
  z <= b.maxZ &&
  b.rings.reduce((hit, r) => inside(r, x, z) !== hit, false);
export function terrain(w) {
  const lakes = [],
    walls = new Map(),
    tiles = [];
  for (const block of w.blocks.values()) {
    tiles.push(block);
    for (const l of block.land) if (l.type === 'water') lakes.push(envelope(l.rings));
    for (const b of block.buildings) {
      const e = envelope([b.ring]);
      e.high = Math.min(165, b.height || 38);
      for (let i = Math.floor(e.minX / 40); i <= e.maxX / 40; i++)
        for (let j = Math.floor(e.minZ / 40); j <= e.maxZ / 40; j++) {
          const k = i + 65536 * j;
          if (!walls.has(k)) walls.set(k, []);
          walls.get(k).push(e);
        }
    }
  }
  const loaded = ({ x, z }) =>
    (!w.pass || (x >= -550 && x <= 630 && Math.abs(z) <= 4850)) &&
    tiles.some((t) => x >= t.ox && x < t.ox + t.scale && z >= t.oz && z < t.oz + t.scale);
  const wet = ({ x, z }) => lakes.some((l) => contains(l, x, z));
  function ceiling({ x, z }) {
    if (w.pass && Math.abs(z) < 3950) return w.pass.ceiling({ x, z });
    let h = 0;
    const cell = walls.get(Math.floor(x / 40) + 65536 * Math.floor(z / 40));
    if (cell) for (const b of cell) if (b.high > h && contains(b, x, z)) h = b.high;
    if (w.f) {
      const towerX = ((-0.12463 - w.f.lon) * w.f.span * 1000) / 360,
        towerZ = (w.f.lat - 51.50073) * 111319.49;
      if (Math.hypot(x - towerX, z - towerZ) < 13) h = Math.max(h, 97);
    }
    return h;
  }
  function navigable(p) {
    if (w.pass) return Math.abs(p.z) < 996 && p.x > farBank(p.z) + 7 && p.x < bank(p.z) - 4;
    if (!wet(p)) return false;
    const r = w.network.nearest(p.x, p.z);
    return !r || r.d > r.r.width / 2 + 1.6;
  }
  function walkable(p, from) {
    if (!loaded(p)) return false;
    const { x, z } = p,
      r = w.network.nearest(x, z);
    if (r && r.d < r.r.width / 2 + 0.52) return true;
    if (wet(p)) return false;
    if (w.pass && Math.abs(z) < 3990) return w.pass.ground?.walkable(p, from) ?? false;
    return !walls.get(Math.floor(x / 40) + 65536 * Math.floor(z / 40))?.some((b) => contains(b, x, z));
  }
  // Prefer a nearby launch point with open water straight ahead. A course
  // is valid only if the full line to the final buoy is navigable.
  function launch(origin) {
    if (!lakes.length) return null;
    let best = 0,
      route = null;
    for (const radius of [0, 12, 25, 48, 85, 140, 220, 320, 480, 680]) {
      for (let i = 0; i < (radius ? 24 : 1); i++) {
        const p = offset({ ...origin, yaw: (i * Math.PI) / 12 }, radius);
        if (!navigable(p)) continue;
        for (let j = 0; j < 12; j++) {
          p.yaw = origin.yaw + (j * Math.PI) / 6;
          let run = 0;
          while (run < 150 && navigable(offset(p, run + 3))) run += 3;
          if (run > best) {
            route = { ...p, run };
            best = run;
          }
          if (run >= 150) return route;
        }
      }
      if (best >= 84) break;
    }
    return best >= 21 ? route : null;
  }
  return { wet, loaded, walkable, navigable, launch, ceiling };
}
export function trail(w, player, mode) {
  if (mode === 'plane') {
    const points = [100, 215, 345].map((d, i) => ({
      ...offset(player, d, [0, 29, -12][i]),
      y: Math.min(214, player.y + [0, 17, 0][i]),
    }));
    for (const q of points) q.y = Math.max(q.y, w.terrain.ceiling(q) + 12);
    return points;
  }
  if (mode === 'boat') return [0.3, 0.61, 0.92].map((n) => offset(player, n * player.run));
  // Follow connected segments as the current street bends, preferring the
  // continuation nearest the player's bearing at a fork.
  const path = [];
  let p = player;
  for (let i = 0; i < (mode === 'walk' ? 48 : 165); i++) {
    let next;
    for (const a of [0, 0.32, -0.32, 0.7, -0.7, 1.25, -1.25, 1.57, -1.57]) {
      const q = offset({ ...p, yaw: p.yaw + a }, 1);
      const hit = w.network.nearest(q.x, q.z);
      if (mode === 'walk' ? !w.terrain.walkable(q) : !hit || hit.d > hit.r.width / 2) continue;
      if (hit && mode === 'car') {
        const dir = Math.atan2(hit.r.dx, -hit.r.dz);
        q.yaw = dir + (Math.cos(dir - q.yaw) < 0 ? Math.PI : 0);
      }
      next = q;
      break;
    }
    if (!next || (path.length > 10 && distance(path[path.length - 10], next) < 3)) break;
    path.push(next);
    p = next;
  }
  if (path.length < 12) return [];
  return [0.29, 0.63, 0.99].map((n) => path[Math.floor(n * path.length)]);
}
export function moveFree(player, world, input, dt) {
  const p = player,
    walk = world.mode === 'walk',
    fly = world.mode === 'plane';
  if (walk && p.seated && (input.gas || input.brake)) p.seated = false;
  p.steer += (input.turn - p.steer) * (1 - Math.exp(-dt * (fly ? 4 : 10)));
  p.yaw += p.steer * dt * (walk ? 2.14 : fly ? 1.09 : 1.32);
  if (fly) {
    p.speed = Math.max(0, Math.min(48, p.speed + dt * (input.gas * 16 - input.brake * 23)));
    // Climb early enough to clear mapped tower roofs.
    let clearance = 45;
    for (let d = 0; d < 90; d += 6)
      clearance = Math.max(clearance, world.terrain.ceiling(offset(p, d)) + 10 - d * 0.34);
    p.y = Math.max(clearance, Math.min(220, p.y + input.lift * 22 * dt));
    p.pitch += (input.lift * 0.24 - p.pitch) * (1 - Math.exp(-dt * 4));
  } else {
    const goal = (walk ? 4.1 : 15) * input.gas - (walk ? 2.5 : 5) * input.brake;
    p.speed += (goal - p.speed) * (1 - Math.exp(-dt * (walk ? 12 : 1.3)));
    if (Math.abs(p.speed) < 0.02) p.speed = 0;
  }
  const n = Math.max(1, Math.ceil((Math.abs(p.speed) * dt) / 0.55));
  p.blocked = false;
  for (let i = 0; i < n; i++) {
    const q = offset(p, (p.speed * dt) / n);
    if (!(fly ? world.terrain.loaded(q) : walk ? world.terrain.walkable(q, p) : world.terrain.navigable(q))) {
      p.blocked = true;
      p.speed = 0;
      break;
    }
    p.x = q.x;
    p.z = q.z;
  }
}
export const jobs = {
  car: {
    name: 'Coffee run',
    npc: 'Jo',
    unit: 'Drop',
    radius: 6,
    description:
      'Morning! The café’s run out of coffee. Can you take the car and drop these beans off? I’ve marked the route for you.',
  },
  walk: {
    name: 'Lost postcards',
    npc: 'Jo',
    unit: 'Card',
    radius: 2.1,
    description:
      'Oh, while you’re here, I’ve lost three postcards. Would you mind looking for them on foot? They can’t have gone far.',
  },
  boat: {
    name: 'Buoy patrol',
    npc: 'Max',
    unit: 'Buoy',
    radius: 4,
    description:
      'Hey, I’ve got the boat ready. See those orange buoys? Take her out and check all three for me.',
  },
  plane: {
    name: 'Sky circuit',
    npc: 'Max',
    unit: 'Ring',
    radius: 13,
    description:
      'You’re up, pilot! Take the plane through those three rings. Keep an eye on your altitude, and enjoy the view.',
  },
};
export function reached(p, job) {
  const t = job.points[job.step];
  return Math.hypot(t.x - p.x, t.z - p.z, (t.y || 0) - (p.y || 0)) <= jobs[job.mode].radius;
}
