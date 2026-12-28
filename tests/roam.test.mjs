import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { frame } from '../src/imagery.js';
import { stops } from '../src/route.js';
import { terrain, moveFree, trail, offset, distance, reached } from '../src/roam.js';
import { streetIndex, decodeBlock, moveCar } from '../src/street-map.js';

function london() {
  const f = frame(...stops[36].slice(1));
  const a = readFileSync(new URL('../assets/streets/36.dat', import.meta.url));
  let i = 4 + a.readUInt32LE(0);
  const blocks = Object.entries(JSON.parse(a.subarray(4, i))).map(([k, n]) => {
    const [, x, z] = k.split('/').map(Number);
    const b = decodeBlock(f, x, z, gunzipSync(a.subarray(i, i + n)));
    i += n;
    return b;
  });
  const network = streetIndex(blocks),
    car = network.spawn(-40, -91, -Math.PI / 2, true);
  const world = { blocks, network, car };
  world.terrain = terrain(world);
  return world;
}
test('All four Westminster activities have reachable, ordered targets', () => {
  const w = london();
  for (const mode of ['car', 'walk', 'boat', 'plane']) {
    w.mode = mode;
    const p = { ...w.car, pitch: 0, y: 0 };
    if (mode === 'walk') Object.assign(p, offset(p, 0.3, -1.58));
    if (mode === 'boat') Object.assign(p, w.terrain.launch(p));
    if (mode === 'plane') p.y = 110;
    const job = { mode, points: trail(w, p, mode), step: 0 };
    assert.equal(job.points.length, 3);
    const input = { gas: 1, brake: 0, turn: 0, lift: 0 };
    for (let step = 0; step < 2000 && job.step < 3; step++) {
      if (mode === 'car') moveCar(p, w.network, input, 0.02);
      else {
        if (mode === 'plane') {
          const next = job.points[job.step],
            d = Math.atan2(next.x - p.x, p.z - next.z);
          input.turn = Math.max(-1, Math.min(1, Math.sin(d - p.yaw) * 4));
          input.lift = Math.sign(next.y - p.y);
        }
        moveFree(p, w, input, 0.02);
      }
      if (reached(p, job)) job.step++;
    }
    assert.equal(job.step, 3, mode + ' missed a gate');
  }
});
test('Boat avoids the bridge deck and dry land and walking respects walls', () => {
  const square = (x, z, r) => [
    { x: x - r, z: z - r },
    { x: x + r, z: z - r },
    { x: x + r, z: z + r },
    { x: x - r, z: z + r },
  ];
  const tile = { ox: -250, oz: -250, scale: 500, land: [], buildings: [{ ring: square(58, 60, 3) }], roads: [] };
  const w = { blocks: [tile], network: streetIndex([tile]) };
  assert.equal(terrain(w).launch({ x: 0, z: 0, yaw: 0 }), null);
  tile.land = [{ type: 'water', rings: [square(0, 0, 40)] }];
  const t = terrain(w);
  assert.equal(t.walkable({ x: 58, z: 60 }), false);
  assert.equal(t.walkable({ x: 0, z: 0 }), false);
  assert.equal(t.navigable({ x: 43, z: 0 }), false);
  assert.equal(t.navigable({ x: 0, z: 0 }), true);
  const city = london(),
    berth = city.terrain.launch(city.car);
  assert.ok(berth && distance(city.car, berth) < 100);
  assert.ok(city.terrain.walkable(city.car) && !city.terrain.navigable(city.car));
});
