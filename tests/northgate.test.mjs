import test from 'node:test';
import assert from 'node:assert/strict';
import {
  act,
  actions,
  byId,
  cityRoute,
  consume,
  greet,
  loadLife,
  saveLife,
  memory,
  newLife,
  pedestrians,
  venues,
  walk,
} from '../src/city-life.js';
import { extendPass } from '../src/highway-map.js';
import { circuit } from '../src/pass-map.js';
import { streetIndex } from '../src/street-map.js';
import { terrain } from '../src/roam.js';
import { shopFront } from '../src/city-scene.js';
import { Group } from 'three';

test('Each business fits one actual city lot with a reachable door and a conversation', () => {
  const s = newLife(),
    block = extendPass(circuit()),
    network = streetIndex([block]);
  assert.equal(new Set(venues.map((v) => v.id)).size, 16);
  const before = global.document;
  try {
    global.document = {
      createElement: () => ({ getContext: () => ({ fillRect() {}, strokeRect() {}, fillText() {} }) }),
    };
    for (const v of venues) {
      assert.ok([33, 79].includes((-v.z - 4000) % 112));
      assert.equal(network.nearest(v.road, v.z).d, 0);
      const args = {
        block,
        group: new Group(),
        maps: [],
        tree() {},
        place() {},
        ctx: { fillRect() {} },
        fruit: [],
        trim: [],
        lights: [],
        towers: [],
      };
      shopFront(v, args);
      assert.equal(args.maps.length, 2);
      assert.ok(greet(s, v));
      assert.ok(actions(s, v).length >= 4);
      assert.ok(act(s, v, 'listen'));
      assert.equal(memory(s, v).mood, 'Relieved');
    }
  } finally {
    global.document = before;
  }
  const t = terrain({ network, blocks: new Map([['pass', block]]), pass: { ceiling: () => 0 } });
  for (const v of venues) {
    assert.ok(t.walkable({ x: v.road + v.dir * 10.3, z: v.z }), v.name);
    assert.ok(!t.walkable({ x: v.road + v.dir * 12.7, z: v.z }), v.name);
    for (let i = 6; i <= 21; i += 0.25) assert.ok(t.walkable({ x: v.road + v.dir * i, z: v.z + 3 }), v.name);
    const route = cityRoute({ x: -112, z: -4257 }, v);
    assert.ok(route.length >= 2);
  }
});
test('Dialogue, apology, gifts and loyalty survive a saved game', () => {
  const s = newLife(),
    v = byId.bazaar;
  act(s, v, 'rude');
  assert.equal(memory(s, v).mood, 'Hurt');
  act(s, v, 'sorry');
  assert.equal(memory(s, v).mood, 'Hopeful');
  act(s, byId.flowers, 'buy:Sunflowers');
  act(s, v, 'gift');
  const original = global.localStorage;
  let saved;
  try {
    const store = new Map();
    global.localStorage = { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) };
    saveLife(s);
    saved = loadLife();
  } finally {
    global.localStorage = original;
  }
  assert.match(greet(saved, v), /sunflowers/);
  assert.equal(actions(saved, v).find((a) => a.id === 'buy:Mangoes').cost, 5);
  assert.ok(!saved.bag.Sunflowers);
});
test('Shop, eat, cook and earn without overdrafts or duplicate rewards', () => {
  const s = newLife();
  act(s, byId.bazaar, 'buy:Mangoes');
  assert.equal(s.cash, 74);
  consume(s, 'Mangoes');
  assert.equal(s.energy, 78);
  act(s, byId.grocer, 'buy:Groceries');
  act(s, byId.bazaar, 'buy:Ginger');
  act(s, byId.kitchen, 'cook');
  assert.equal(s.energy, 100);
  assert.deepEqual(s.bag, {});
  act(s, byId.bank, 'deposit');
  assert.equal(s.bank, 10);
  act(s, byId.bank, 'withdraw');
  act(s, byId.bank, 'withdraw');
  assert.equal(s.cash, 63);
  act(s, byId.post, 'post');
  const recipient = byId[s.parcel];
  act(s, byId.bread, 'deliver');
  assert.equal(s.cash, 63);
  act(s, recipient, 'deliver');
  act(s, recipient, 'deliver');
  assert.equal(s.cash, 88);
  s.cash = 0;
  act(s, byId.mall, 'buy:Jacket');
  assert.deepEqual(s.bag, {});
  act(s, byId.park, 'rest');
  act(s, byId.bazaar, 'sort');
  assert.equal(s.cash, 9);
});
test('Residents have stable identities and alternate between walking and browsing', () => {
  const people = pedestrians();
  assert.equal(people.length, 280);
  assert.equal(new Set(people.map((p) => p.name)).size, 280);
  for (const p of people) {
    assert.ok(p.tip && p.reply);
    const q = walk(p, 30);
    assert.ok(Math.abs(q.z - p.base) <= 44);
    assert.ok(Math.abs(q.x - Math.round(q.x / 112) * 112) > 6.5);
  }
  const p = people[0];
  assert.equal(walk(p, 24 / p.speed).stopped, true);
  assert.equal(walk(p, 0).stopped, false);
});

import { respond, shoppers, browse } from '../src/city-life.js';
test('Local replies understand directions, feelings, work and apologies', () => {
  const s = newLife(),
    p = byId.books;
  assert.match(respond(s, p, 'Where is the bazaar?'), /Saffron Bazaar/);
  assert.match(respond(s, p, 'How is your day?'), /flower/);
  assert.match(respond(s, p, 'Need a job'), /25 credits/);
  respond(s, p, 'I am feeling tired');
  assert.equal(memory(s, p).mood, 'Concerned');
  assert.match(greet(s, p), /feeling/);
  respond(s, p, 'go away');
  assert.equal(memory(s, p).mood, 'Hurt');
  respond(s, p, 'sorry');
  assert.equal(memory(s, p).mood, 'Hopeful');
});
test('Shop visitors have independent memories and stay on the premises', () => {
  const visitors = shoppers();
  assert.equal(visitors.length, 72);
  const ids = [...visitors, ...pedestrians(), ...venues].map((p) => p.id);
  assert.equal(new Set(ids).size, 368);
  for (const p of visitors)
    for (const t of [0, 11, 120, 1254]) {
      const q = browse(p, t);
      assert.ok(Math.abs(q.z - p.base) <= 10);
    }
});
