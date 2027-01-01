import test from 'node:test';
import assert from 'node:assert/strict';
import { greenRelief, groundIndex, sit, benches } from '../src/woodland-map.js';
import { highwayX } from '../src/highway-map.js';
import { moveFree } from '../src/roam.js';
test('Green mountains stay clear of the highway, including the inside of every bend', () => {
  for (let z = 1421; z <= 3900; z += 2)
    for (const dx of [-7, 0, 7]) {
      assert.equal(
        greenRelief(highwayX(z) + dx, z, () => 1),
        0,
      );
    }
  assert.ok(greenRelief(615, 3000, () => 0.65) > 80);
});
test('Woodland footsteps sample the two rendered triangles and refuse river crossings', () => {
  const ground = groundIndex();
  ground.add({
    attributes: { position: { array: [0, 1, 3000, 10, 1, 3000, 0, 5, 3010, 10, 8, 3010] } },
    index: { array: [0, 1, 2, 1, 2, 3] },
  });
  assert.equal(ground.height(3, 3005), 3);
  assert.ok(Math.abs(ground.height(8, 3007) - 5.3) < 0.0001);
  assert.ok(ground.walkable({ x: 7, z: 3002 }, { x: 7, z: 3001.8 }));
  assert.equal(ground.walkable({ x: -18, z: 0 }), false);
});
test('X sits on grass or snaps to a bench. Movement stands up.', () => {
  const p = { x: 20, z: 3044, yaw: 0 };
  sit(p);
  assert.equal(p.seated, 'grass');
  sit(p);
  assert.equal(p.seated, false);
  Object.assign(p, benches[0]);
  sit(p);
  assert.equal(p.seated, 'bench');
  moveFree(p, { mode: 'walk', terrain: { walkable: () => true } }, { gas: 1, brake: 0, turn: 0 }, 0.1);
  assert.equal(p.seated, false);
  assert.ok(p.speed > 0);
});
