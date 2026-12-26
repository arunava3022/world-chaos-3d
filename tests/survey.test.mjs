import { nasaTile, earthLink } from '../src/worldview.js';
import { parseLocation } from '../src/coordinates.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { frame, localPack, sheetFor, tours } from '../src/imagery.js';
import { cityModel } from '../src/metropolis.js';
import { findCities } from '../src/places.js';
import { networkFrame } from '../src/streets.js';

test('Terrain and roads share coordinates even after a pan', () => {
  for (const [, , lon, lat] of tours) {
    const f = frame(lon, lat);
    const x = 1.21,
      z = -2.35;
    const other = frame(...f.coords(x, z));
    const [a, b] = f.offset(other.u, other.v);
    assert.ok(Math.hypot(a - x, b - z) < 1e-8);
    const { bounds } = networkFrame(f, x, z, 2);
    assert.ok(Math.abs((x - bounds.x) / bounds.z - 0.5) <= 1 / 6);
    assert.ok(Math.abs((z - bounds.y) / bounds.z - 0.5) <= 1 / 6);
  }
  assert.ok(frame(179.999, 0).coords(1, 0)[0] < -179);
});
test('City search handles accents, countries and case', () => {
  assert.equal(findCities(' SAO PAULO ')[0][0], 'São Paulo');
  assert.equal(findCities('Kolkata')[0][1], 'India');
  assert.equal(findCities('Japan')[0][0], 'Tokyo');
  assert.deepEqual(findCities(''), []);
});
const localAssets = {};
for (const name of ['alps', 'manhattan', 'city']) {
  const data = readFileSync(new URL('../assets/' + name + '.dat', import.meta.url));
  localAssets[name + '.dat'] = 'data:application/octet-stream;base64,' + data.toString('base64');
}
test('Portable imagery includes all tiles at the two start views', async (t) => {
  globalThis.window = { localAssets };
  t.after(() => delete globalThis.window);
  for (const [name, f, provider] of [
    ['Alps', frame(7.6586, 45.9763), 'ch'],
    ['Manhattan', frame(-73.983, 40.752), 'us'],
  ]) {
    assert.equal(sheetFor(f), provider);
    const pack = await localPack(f);
    for (const zoom of [10, 12, 14, 16]) {
      const size = (name === 'Alps' ? zoom === 14 : zoom === 16) ? 6 : 4;
      const x = Math.round(f.u * 2 ** zoom - size / 2),
        y = Math.round(f.v * 2 ** zoom - size / 2);
      for (let i = x; i < x + size; i++)
        for (let j = y; j < y + size; j++) {
          const tile = [zoom, i, j].join('-');
          assert.ok(pack.get(provider + '-' + tile)?.size > 0, tile);
          if (name === 'Alps' && zoom <= 12) assert.ok(pack.get('dem-' + tile)?.size > 0);
        }
    }
  }
});
test('The Midtown city mesh has a 443 m spire at the Empire State site', async (t) => {
  globalThis.window = { localAssets };
  t.after(() => delete globalThis.window);
  const city = await cityModel(frame(-73.983, 40.752), {});
  const p = city.geometry.attributes.position;
  let peak = 0;
  for (let i = 0; i < p.count; i++) {
    if (Math.hypot(p.getX(i) + 0.23, p.getZ(i) - 0.395) < 0.05) peak = Math.max(peak, p.getY(i));
  }
  assert.ok(Math.abs(peak - 0.443) < 0.001);
  city.geometry.dispose();
  city.material.dispose();
});

test('NASA tile URLs follow GIBS matrix order, dates and the antimeridian', () => {
  const date = '2024-08-12';
  const day = nasaTile('viirs', date, 7, 66, 45);
  assert.ok(
    day.endsWith(
      '/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/2024-08-12/GoogleMapsCompatible_Level9/7/45/66.jpeg',
    ),
  );
  assert.equal(day, nasaTile('viirs', date, 7, 66 - 128, 45));
  assert.ok(!nasaTile('night', date, 8, 66, 45).includes(date));
  assert.equal(nasaTile('marble', date, 9, 0, 0), null);
  assert.equal(nasaTile('aqua', date, 7, 66, -1), null);
});

test('Google Earth and NASA Worldview links resolve to the selected area', () => {
  const expected = { lat: 22.55, lon: 88.35 };
  assert.deepEqual(parseLocation(earthLink([expected.lon, expected.lat], 6)), expected);
  assert.deepEqual(parseLocation('https://worldview.earthdata.nasa.gov/?v=87%2C21%2C89%2C23&t=2025-09-04'), {
    lon: 88,
    lat: 22,
  });
  assert.deepEqual(parseLocation('https://worldview.earthdata.nasa.gov/?v=178,-10,-178,10'), {
    lon: -180,
    lat: 0,
  });
  assert.equal(parseLocation('https://worldview.earthdata.nasa.gov/?v=,0,,1'), null);
});
