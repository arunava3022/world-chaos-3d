import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { Quaternion } from 'three';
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
test('Different overlaps produce different valleys with water and raised land', () => {
  const samples = [],
    peaks = [];
  for (const lon of [-15, -10, -7, -3, 1]) {
    const site = moveSouthAmerica(lon);
    assert.equal(site.type, 'Collision');
    assert.deepEqual(geo.under(site.point), [1, 4]);
    const region = new Region(geo, site, 'medium');
    assert.ok(region.get(0, 0) < 0);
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
