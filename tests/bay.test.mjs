import test from 'node:test';
import assert from 'node:assert/strict';
import { bayBlock, closing, errands, hosts, flowPoint } from '../src/bay-map.js';
import { streetIndex, moveCar } from '../src/street-map.js';
import { traffic } from '../src/traffic.js';
import { terrain, reached, trail } from '../src/roam.js';

function bay() {
  const blocks = new Map([['bay', bayBlock()]]);
  const network = streetIndex(blocks.values());
  const w = { blocks, network, mode: 'car', car: network.spawn(0, -24, 0) };
  w.terrain = terrain(w);
  return w;
}

test('Ocean Drive, city blocks, park, pier and open water share solid boundaries', () => {
  const { terrain: t, network, car } = bay();
  assert.equal(network.roads.length, 93);
  assert.equal(car.road.name, 'Ocean Drive');
  assert.equal(network.nearest(35, -100).r.name, 'Pier Street');
  assert.equal(t.walkable({ x: 32, z: -24 }), false);
  assert.ok(t.walkable({ x: 150, z: -50 }));
  assert.ok(t.walkable({ x: -100, z: -100 }));
  assert.ok(!t.navigable({ x: -100, z: -100 }));
  assert.ok(t.navigable({ x: -100, z: -88 }));
  assert.ok(!t.walkable({ x: -100, z: -88 }));
  assert.ok(t.ceiling({ x: 32, z: -24 }) > 5);
  assert.ok(!t.loaded({ x: 1200, z: 0 }));
});
test('All six hosts are accessible, and each new route uses reachable targets', () => {
  const { terrain: t, network } = bay();
  assert.equal(hosts.length, 6);
  for (const h of hosts) assert.ok(t.walkable(h), h.name);
  for (const task of Object.values(errands)) {
    assert.ok(hosts.some((h) => h.name === task.npc));
    assert.equal(task.points.length, 3);
    task.points.forEach((p, step) => {
      assert.ok(t.loaded(p));
      assert.ok(reached(p, { ...task, step }));
      if (task.mode === 'car') assert.ok(network.nearest(p.x, p.z).d < 6);
      if (task.mode === 'boat') assert.ok(t.navigable(p));
      if (task.mode === 'walk') assert.ok(t.walkable(p));
      if (task.mode === 'plane') assert.ok(p.y > t.ceiling(p) + 10);
    });
  }
});
test('The original four activities also have starting routes in the bay', () => {
  const w = bay();
  for (const mode of ['plane', 'boat', 'walk', 'car']) {
    const p = mode === 'boat' ? w.terrain.launch(w.car) : { ...w.car, y: mode === 'plane' ? 110 : 0 };
    const points = trail(w, p, mode);
    assert.equal(points.length, 3);
    for (const q of points) assert.ok(w.terrain.loaded(q));
  }
});
test('Traffic routes are periodic, including reverse travel over a corner', () => {
  const route = { x: 0, z: 100, w: 200, h: 300, reverse: true };
  assert.deepEqual(flowPoint(route, -2), flowPoint(route, 998));
  const a = flowPoint(route, 301),
    b = flowPoint(route, 299);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) <= 2);
});
test('Cars stop behind another vehicle and can reverse or pass in the next lane', () => {
  const { network, car } = bay();
  const target = { x: car.x, z: car.z - 12, yaw: 0 };
  const hit = (a, x, z) => closing(a, target, x, z);
  assert.ok(!hit(car, car.x + 3.5, target.z));
  moveCar(car, network, { gas: 1, brake: 0, turn: 0 }, 3, hit);
  assert.ok(car.blocked && car.z - target.z >= 4.4);
  const old = car.z;
  moveCar(car, network, { gas: 0, brake: 1, turn: 0 }, 0.5, hit);
  assert.ok(car.z > old);
});
test('Both traffic budgets stay on the street grid', () => {
  for (const low of [true, false]) {
    const w = bay(),
      fleet = traffic({ add() {} }, low);
    assert.equal(fleet.units.length, low ? 18 : 42);
    for (let i = 0; i < 70; i++) fleet.update(w, 0.15 * i);
    for (const u of fleet.units) assert.ok(w.network.nearest(u.pos.x, u.pos.z).d < 6);
  }
});
