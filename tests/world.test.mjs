import {
  anchored,
  reserves,
  vents,
  habitat,
  grade,
  roadPoint,
  passage,
  local,
} from '../src/terrain-features.js';
import { drivePose, dispose } from '../src/scenery.js';
import { wildlife } from '../src/ecology.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { Quaternion, Group } from 'three';
import { parseLocation } from '../src/coordinates.js';
import { Geography, angles, ll } from '../src/geography.js';
import { Region } from '../src/region.js';

function load(name) {
  return PNG.sync.read(readFileSync(new URL('../assets/' + name + '.png', import.meta.url))).data;
}
const meshes = Array.from({ length: 7 }, () => ({ quaternion: new Quaternion() }));
function mockPlanet() {
  const coast = load('coasts');
  const ids = new Uint8Array(coast.length / 4);
  for (let i = 0; i < ids.length; i++) {
    const code = coast[i * 4];
    if ((code & 31) >= 16) ids[i] = code >> 5;
  }
  return new Geography(
    { ids, meshes, snapshot: () => ({ order: [0, 1, 2, 3, 4, 5, 6] }) },
    { base: load('geology'), alpine: load('alpine'), nations: load('nations') },
  );
}
const geo = mockPlanet();
function moveSouthAmerica(lon) {
  meshes[4].quaternion.setFromUnitVectors(ll(-38, -8), ll(lon, 5));
  geo.refresh();
  const site = geo.sites.find((s) => s.ids.includes(1) && s.ids.includes(4));
  assert.ok(site);
  return site;
}

test('The original planet has no false impacts', () => {
  assert.deepEqual(geo.sites, []);
  assert.deepEqual(geo.under(ll(8, 46.57)), [2]);
});
test('A near miss has a strait with separate banks', () => {
  const site = moveSouthAmerica(-16);
  assert.equal(site.type, 'Strait');
  assert.deepEqual(geo.under(site.point), []);
  for (const i of site.ids) assert.ok(geo.at(site.banks[i], i) > 0);
  assert.ok(new Region(geo, site, 'low').get(0, 0) < 0);
});
test('Shallow overlaps flood while deep contacts raise mountain passes', () => {
  const samples = [],
    peaks = [];
  for (const lon of [-15, -10, -7, -3, 1]) {
    const site = moveSouthAmerica(lon);
    assert.equal(site.type, 'Collision');
    assert.deepEqual(geo.under(site.point), [1, 4]);
    const region = new Region(geo, site, 'medium');
    if (lon === -15) assert.ok(region.get(0, 0) < 0);
    else assert.ok(region.get(0, 0) > 1);
    peaks.push(Math.max(...region.heights));
    samples.push(region.heights.slice(12000, 12300));
  }
  assert.ok(peaks[0] > 0);
  for (const peak of peaks.slice(1)) assert.ok(peak > peaks[0]);
  for (let i = 1; i < samples.length; i++) assert.notDeepEqual(samples[i - 1], samples[i]);
});
test('Source locations follow the plates and return to the same collision', () => {
  const site = moveSouthAmerica(1);
  assert.equal(geo.originName(site, 4), 'Brazil');
  assert.equal(geo.originName(site, 1), "Côte d'Ivoire");
  for (const i of site.ids) {
    const [lon, lat] = angles(geo.origin(site, i));
    const roundTrip = geo.fromOriginal({ lat, lon });
    assert.ok(roundTrip.point.distanceTo(site.point) < 1e-7);
    assert.equal(roundTrip.type, 'Collision');
    assert.equal(roundTrip.ids[0], i);
  }
});
test('Streaming an adjacent tile preserves shared terrain heights', () => {
  const site = moveSouthAmerica(1);
  for (const quality of ['low', 'medium', 'high']) {
    const first = new Region(geo, site, quality),
      second = new Region(geo, site, quality, 84, 0);
    for (let z = -60; z < 60; z += 4)
      for (let x = -60; x < 60; x += 4) {
        assert.ok(Math.abs(first.get(x, z) - second.get(x, z)) < 1e-4);
      }
  }
});
test('Pins have priority until the next edit, and a reset clears impacts', () => {
  geo.place(ll(0, -25));
  assert.equal(geo.destinations(4)[0].type, 'Landing pin');
  meshes[4].quaternion.identity();
  geo.refresh();
  assert.equal(geo.pin, null);
  assert.deepEqual(geo.sites, []);
});
test('Google Maps coordinates parse offline and invalid input is rejected', () => {
  const expected = { lat: 46.577, lon: 8.005 };
  for (const input of [
    '46.577, 8.005',
    'https://www.google.com/maps/@46.577,8.005,9z',
    'https://www.google.com/maps/@?api=1&center=46.577%2C8.005',
    'https://www.google.com/maps/place/A/@47.1,8.1,7z/data=!3d46.577!4d8.005',
  ]) {
    assert.deepEqual(parseLocation(input), expected);
  }
  for (const s of ['', '100,10', 'NaN,45', '50,-185', 'https://maps.app.goo.gl/short', 'https://x/%ZZ'])
    assert.equal(parseLocation(s), null);
});

test('A dry land bridge mixes biomes and generates an offset volcanic vent', () => {
  const near = moveSouthAmerica(-16);
  const water = new Region(geo, near, 'low');
  assert.ok(!habitat(water, 0, 0).joined);
  assert.ok(!water.vents.some((v) => v.name === 'Rift volcano'));
  const site = moveSouthAmerica(1);
  const r = new Region(geo, site, 'medium');
  assert.ok(r.vents.some((v) => v.name === 'Rift volcano'));
  const h = habitat(r, 0, 0);
  assert.ok(h.joined);
  assert.deepEqual(new Set(h.residents.map((a) => a[0])), new Set(['Macaw', 'Giraffe']));
  const group = new Group();
  const tick = wildlife(r, group);
  assert.ok(r.sanctuaries.find((s) => s.near)?.joined);
  tick(2, { x: 0, z: 0 });
  dispose(group);
  meshes[4].quaternion.identity();
  geo.refresh();
  assert.equal(geo.sites.length, 0);
});

test('The Alpine road stays dry, has a continuous grade and a usable tunnel', () => {
  const site = anchored(
    geo,
    reserves.find((d) => d[0] === 'Alpine pass'),
  );
  for (const quality of ['low', 'medium', 'high']) {
    const r = new Region(geo, site, quality);
    const road = r.roads[0];
    assert.ok(road.tunnel);
    assert.ok(r.get(road.x, road.z) > road.low + 0.81);
    for (let i = -310; i <= 300; i++) {
      const s = i * 0.1;
      const p = drivePose(road, s);
      assert.ok(Math.abs(local(road, p.x, p.z).b - 0.144) < 0.0001);
      assert.ok(Math.abs(grade(road, s) - grade(road, s - 0.1)) <= 0.01601);
      assert.ok(p.y > 0.16);
      if (Math.abs(s) > 6.5) assert.ok(r.get(p.x, p.z) < p.y - 0.04);
      else {
        const bore = passage(r.roads, p, p);
        assert.ok(bore && bore.floor < p.y && bore.cap > p.y);
      }
    }
    const side = passage(r.roads, drivePose(road, 0), roadPoint(road, 0, 1));
    assert.ok(Math.abs(local(road, side.x, side.z).b) < 0.4);
    assert.equal(passage(r.roads, { ...drivePose(road, 0), y: road.low + 2 }, road), undefined);
  }
});

test('Fuji has a crater and basalt apron with no water on molten rock', () => {
  const r = new Region(geo, anchored(geo, vents[0]), 'high');
  assert.equal(r.vents[0].name, 'Mount Fuji');
  assert.ok(r.get(3.6, 0) > r.get(0, 0) + 1);
  for (let k = 0; k < r.heat.length; k++) if (r.heat[k] > 0.18) assert.equal(r.river[k], 0);
});

test('Regional wildlife follows its original continent across latitudes', () => {
  const spot = reserves[2],
    q = meshes[5].quaternion;
  q.setFromUnitVectors(ll(spot[2], spot[3]), ll(-145, 27));
  geo.refresh();
  const r = new Region(geo, anchored(geo, spot), 'low');
  assert.deepEqual(habitat(r, 0, 0).residents[0], ['Kangaroo', 'Eucalyptus']);
  q.identity();
  geo.refresh();
});

test('A deep ocean landing has a pod and no road through open sea', () => {
  const r = new Region(geo, geo.fromOriginal({ lat: 54, lon: -151 }), 'low');
  const group = new Group();
  const animate = wildlife(r, group);
  animate(1, { x: 0, z: 0 });
  assert.ok(r.sanctuaries[0].marine);
  assert.equal(r.roads.length, 0);
  dispose(group);
});

test('A plate edit can shift the open-water wildlife route away from a shoal', () => {
  moveSouthAmerica(1);
  const r = new Region(geo, geo.fromOriginal({ lat: 54, lon: -151 }), 'high');
  const group = new Group();
  wildlife(r, group);
  const pod = r.sanctuaries[0];
  assert.ok(pod.marine && r.get(pod.x, pod.z) < -1.2);
  dispose(group);
  meshes[4].quaternion.identity();
  geo.refresh();
});
