import test from 'node:test';
import assert from 'node:assert/strict';
import { circuit, bank, farBank, cascades, guidedStep } from '../src/pass-map.js';
import { streetIndex, moveCar } from '../src/street-map.js';
import { terrain } from '../src/roam.js';
import { findCities } from '../src/city-search.js';

test('Silverpine has a continuous circuit longer than five kilometres', () => {
  const b = circuit();
  assert.ok(b.length > 5000);
  b.roads.forEach((r, i) => assert.deepEqual(r.b, b.roads[(i + 1) % b.roads.length].a));
});
test('Assisted drive reaches 198 km/h and completes a lap at fast and slow frame intervals', () => {
  const b = circuit(),
    index = streetIndex([b]);
  for (const dt of [1 / 60, 0.05, 0.12]) {
    const car = index.spawn(0, 0, 0);
    let count = 0,
      high = 0;
    for (let time = 0; time < 109; time += dt) {
      if (car.speed > 0.25) guidedStep(car, index, dt);
      moveCar(car, index, { gas: 1, turn: 0, brake: 0 }, dt);
      assert.ok(!car.blocked);
      count += car.speed * dt;
      high = Math.max(high, car.speed);
    }
    assert.ok(count > b.length);
    assert.ok(car.z < 0 && car.x < 100);
    assert.equal(high * 3.6, 198);
    for (let i = 0; i < 6 / dt; i++) moveCar(car, index, { gas: 0, turn: 0, brake: 1 }, dt);
    assert.ok(car.speed < 0);
  }
});
test('The cascade channel stays navigable at each fall and excludes the road', () => {
  const b = circuit(),
    network = streetIndex([b]);
  const t = terrain({ blocks: new Map([['pass', b]]), network, pass: { ceiling: () => 0 } });
  const p = network.spawn(0, 0, 0);
  const berth = t.launch(p);
  assert.ok(berth);
  assert.ok(berth.x < bank(berth.z) - 4);
  assert.ok(!t.navigable({ x: bank(0) - 1, z: 0 }));
  assert.ok(t.walkable(p));
  for (const z of cascades) {
    const x = (bank(z) + farBank(z)) / 2;
    assert.ok(t.navigable({ x, z }));
    assert.ok(!t.walkable({ x, z }));
  }
  for (const road of b.roads) assert.ok(!t.wet(road.a));
});
test('The destination picker can find international places independently of the planet editor', () => {
  for (const city of ['Delhi', 'Seattle', 'Seoul', 'São Paulo', 'Nairobi'])
    assert.ok(findCities(city).length);
});
