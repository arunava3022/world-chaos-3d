import test from 'node:test';
import assert from 'node:assert/strict';
import { circuit, guidedStep } from '../src/pass-map.js';
import { extendPass, startPoint, guideNetwork, cityEdge } from '../src/highway-map.js';
import { streetIndex, moveCar } from '../src/street-map.js';
import { terrain } from '../src/roam.js';
const block = extendPass(circuit());
const world = {
  network: streetIndex([block]),
  through: streetIndex([{ roads: block.through }]),
  pass: { ceiling: () => 0 },
  blocks: new Map([['pass', block]]),
};
const ground = terrain(world);

test('Highway 7 connects every city junction to the pass on dry land', () => {
  const edges = new Map();
  for (const { a, b } of block.roads) {
    assert.ok(!ground.wet(a) && ground.loaded(a));
    for (const [u, v] of [
      [a, b],
      [b, a],
    ]) {
      const k = JSON.stringify(u);
      if (!edges.has(k)) edges.set(k, []);
      edges.get(k).push(JSON.stringify(v));
    }
  }
  const seen = new Set([edges.keys().next().value]);
  for (const k of seen) for (const n of edges.get(k)) seen.add(n);
  assert.equal(seen.size, edges.size);
  for (const { streets } of block.routes) {
    assert.equal(streets.length, 71);
    for (const r of streets) assert.ok(ground.walkable(r.a));
  }
});
for (const start of ['north', 'south', 'highway'])
  test('Assisted drive from ' + start + ' arrives on the opposite city avenue without loading', () => {
    for (const dt of [1 / 60, 0.05, 0.12]) {
      const car = startPoint(world.network, start);
      const side = start === 'north' ? 1 : -1;
      for (let t = 0; t < 185 && side * car.z < cityEdge + 200; t += dt) {
        if (car.speed > 0.25) guidedStep(car, guideNetwork(car, world), dt);
        moveCar(car, world.network, { gas: 1, turn: 0, brake: 0 }, dt);
        assert.ok(!car.blocked, JSON.stringify(car));
      }
      assert.ok(side * car.z > cityEdge + 195, JSON.stringify(car));
      assert.equal(car.road.kind, 'residential');
    }
  });
import { Group } from 'three';
import { highwayTraffic } from '../src/traffic.js';
import { routeSegment } from '../src/highway-map.js';
test('Oncoming traffic keeps its lane during a full drive in both directions', () => {
  for (const start of ['north', 'south']) {
    const car = startPoint(world.network, start);
    const w = {
      car,
      start,
      mode: 'car',
      uniforms: { elapsed: { value: 0 } },
      routeAt: (z) => routeSegment(block, z),
    };
    const flow = highwayTraffic(new Group(), w);
    const dt = 0.08;
    for (let i = 0; i < 2260 && Math.abs(car.z) < 4400; i++) {
      if (car.speed > 0.25) guidedStep(car, guideNetwork(car, world), dt);
      moveCar(car, world.network, { gas: 1, turn: 0, brake: 0 }, dt, flow.blocked);
      assert.ok(!car.blocked, JSON.stringify(car));
      w.uniforms.elapsed.value += dt;
      flow.update();
    }
    assert.ok((start === 'north' ? 1 : -1) * car.z >= 4400);
  }
});
