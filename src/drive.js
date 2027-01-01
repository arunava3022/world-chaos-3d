import * as T from 'three';
import { motor } from './motor.js';
import { FrameBudget, renderScale } from './resolution.js';
import { parseLocation } from './coordinates.js';
import { findCities } from './city-search.js';
import { stops } from './route.js';
import { streetStops } from './street-stops.js';
import { PASS } from './pass-map.js';
import { BAY } from './bay-map.js';

const el = (id) => document.getElementById(id);
const settings = {
  sound: true,
  quality: matchMedia('(pointer:coarse)').matches ? 'low' : 'medium',
  resolution: 'auto',
};
try {
  const saved = JSON.parse(localStorage.getItem('world-drive/options'));
  if (['low', 'medium', 'high'].includes(saved?.quality)) settings.quality = saved.quality;
  if (['auto', '1080', '1440', '2160'].includes(saved?.resolution)) settings.resolution = saved.resolution;
  if (typeof saved?.sound === 'boolean') settings.sound = saved.sound;
} catch {}
function save() {
  try {
    localStorage.setItem('world-drive/options', JSON.stringify(settings));
  } catch {}
}
function fail(e) {
  console.error(e);
  el('loading').hidden = false;
  el('progress').textContent =
    '3D rendering interrupted. Enable WebGL 2 and hardware acceleration, then reload.';
}
async function launch() {
  const canvas = el('planet'),
    budget = new FrameBudget();
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  });
  let pendingResize = false;
  function resize() {
    pendingResize = false;
    const factor = renderScale(
      innerWidth,
      innerHeight,
      devicePixelRatio,
      settings.quality,
      settings.resolution,
      renderer.capabilities.maxTextureSize,
      budget.factor,
    );
    if (
      canvas.width !== Math.floor(innerWidth * factor) ||
      canvas.height !== Math.floor(innerHeight * factor)
    )
      renderer.setDrawingBufferSize(innerWidth, innerHeight, factor);
  }
  // Changing the drawing buffer clears it. Wait for the next render
  // instead of clearing mid-frame on rotation or while a dialog is open.
  addEventListener('resize', () => {
    pendingResize = true;
  });
  resize();
  const panel = el('destinations'),
    query = el('query'),
    results = el('results');
  const car = motor(
    renderer,
    settings,
    () => {
      panel.showModal();
      query.focus();
    },
    (v) => {
      settings.sound = v;
      save();
    },
  );
  panel.onclose = () => car.resume();
  el('closeAtlas').onclick = () => panel.close();
  el('travelSearch').onclick = () => el('backStreet').click();
  const choose = (i) => {
    panel.close();
    car.go(i).catch(fail);
  };
  for (const [id, i] of [
    ['north', 'north'],
    ['pass', PASS],
    ['bay', BAY],
    ['london', 36],
  ])
    el(id).onclick = () => choose(i);
  function search() {
    results.replaceChildren();
    const text = query.value.trim(),
      point = parseLocation(text);
    if (!text) return;
    const add = (str, run) => {
      const b = document.createElement('button');
      b.textContent = str;
      b.onclick = run;
      results.append(b);
    };
    function visit(name, x, y) {
      add(name, () => {
        panel.close();
        car.travel([x, y], name).catch(fail);
      });
    }
    if (point && Math.abs(point.lat) <= 85)
      visit(point.lat.toFixed(4) + ', ' + point.lon.toFixed(4), point.lon, point.lat);
    else {
      for (const i of streetStops)
        if (stops[i][0].toLowerCase().includes(text.toLowerCase()))
          add(stops[i][0] + ' · Bundled', () => choose(i));
      for (const [name, country, x, y] of findCities(text)) visit(name + ' · ' + country, x, y);
    }
    if (!results.childElementCount)
      results.textContent = 'Try a city name or decimal coordinates such as 28.61, 77.21.';
  }
  query.oninput = search;
  el('lookup').onsubmit = (e) => {
    e.preventDefault();
    results.querySelector('button')?.click();
  };
  for (const key of ['resolution', 'quality']) {
    const select = el(key);
    select.value = settings[key];
    select.onchange = () => {
      settings[key] = select.value;
      save();
      budget.factor = 1;
      budget.reset();
      pendingResize = true;
      if (key === 'quality') car.reload().catch(fail);
    };
  }
  let previous = performance.now();
  function tick(now) {
    const dt = Math.max(0, (now - previous) / 1000);
    previous = now;
    try {
      if (!document.hidden && !panel.open) {
        if (pendingResize || (settings.resolution === 'auto' && budget.sample(dt))) resize();
        car.draw(Math.min(0.12, dt));
      }
      requestAnimationFrame(tick);
    } catch (e) {
      fail(e);
    }
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    fail(Error('WebGL context lost'));
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  await car.start();
  car.draw(0);
  el('loading').hidden = true;
  requestAnimationFrame(tick);
}
launch().catch(fail);
