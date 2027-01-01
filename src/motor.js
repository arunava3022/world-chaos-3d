import { trailStart, trailZ, benches } from './woodland-map.js';
import { radar } from './city-ui.js';
import { extendPass, guideNetwork, routeInfo, startPoint } from './highway-map.js';
import { PASS, circuit, guidedStep } from './pass-map.js';
import { passScene } from './pass.js';
import { BAY, bayBlock, hosts } from './bay-map.js';
import { bayScene } from './bay.js';
import { freeRoam } from './free-roam.js';
import { terrain, moveFree } from './roam.js';
import { vehicle } from './vehicle.js';
import { streetMotion } from './street-motion.js';
import * as T from 'three';
import { stops, distance } from './route.js';
import { frame, archive, retrieve } from './imagery.js';
import { keyAt, tileAt, decodeBlock, streetIndex, moveCar } from './street-map.js';
import { buildBlock, streetSky, horizon } from './street-scene.js';
import { streetStops } from './street-stops.js';

const el = (id) => document.getElementById(id);
const textureCache = new Map();
function photo(file) {
  if (!textureCache.has(file)) {
    const map = new T.TextureLoader().load(window.localAssets?.[file] || 'assets/' + file);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 2;
    textureCache.set(file, map);
  }
  return textureCache.get(file);
}
async function decode(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  if (buf[0] !== 31) return buf;
  const stream = blob.stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const closest = (p) =>
  streetStops.map((i) => [i, distance(p, stops[i].slice(1))]).sort((a, b) => a[1] - b[1])[0];
async function readTile(w, x, z, local = false) {
  const key = keyAt(x, z),
    signal = w.controller.signal;
  if (w.blocks.has(key) || w.inflight.has(key) || signal.aborted) return;
  w.inflight.add(key);
  try {
    const saved = w.pack.get(key);
    if (!saved && local) return;
    const blob =
      saved || (await retrieve('osm-' + key, 'https://tiles.versatiles.org/tiles/osm-vector/' + key, signal));
    const data = await decode(blob);
    if (signal.aborted) return;
    const block = decodeBlock(w.f, x, z, data);
    block.tx = x;
    block.ty = z;
    w.blocks.set(key, block);
    w.dirty = true;
  } catch {
    w.failed.add(key);
  } finally {
    w.inflight.delete(key);
  }
}
function stream(w) {
  if (w.bay || w.pass) return;
  const [u, v] = tileAt(w.f, w.car.x, w.car.z),
    r = (420 * 16384) / (w.f.span * 1000);
  for (let x = Math.floor(u - r); x <= Math.floor(u + r); x++)
    for (let z = Math.floor(v - r); z <= Math.floor(v + r); z++) {
      const key = keyAt(x, z);
      if (!w.failed.has(key) && (navigator.onLine || w.pack.has(key))) readTile(w, x, z);
    }
  for (const [key, b] of w.blocks)
    if (Math.abs(b.tx + 0.5 - u) > 1.8 + r || Math.abs(b.ty + 0.5 - v) > 1.8 + r) {
      w.blocks.delete(key);
      w.dirty = true;
    }
}
function mini(w) {
  const c = el('streetRadar').getContext('2d'),
    p = w.car;
  c.fillStyle = '#0f202d';
  c.fillRect(0, 0, 320, 320);
  c.save();
  c.translate(160, 191);
  c.rotate(-p.yaw);
  const zoom = w.mode === 'plane' ? 0.57 : w.mode === 'walk' ? 2.2 : 1.16;
  c.scale(zoom, zoom);
  c.translate(-p.x, -p.z);
  for (const b of w.blocks.values())
    for (const a of b.land) {
      c.beginPath();
      for (const ring of a.rings) ring.forEach((v, i) => (i ? c.lineTo(v.x, v.z) : c.moveTo(v.x, v.z)));
      c.fillStyle = a.type === 'park' ? '#1c443d' : '#235277';
      c.fill('evenodd');
    }
  c.lineCap = 'round';
  for (const major of [false, true]) {
    c.strokeStyle = major ? '#a9c5d2' : '#72909f';
    c.lineWidth = major ? 8 : 4;
    c.beginPath();
    for (const { a, b, width, kind } of w.network.roads) {
      if (
        (width >= 8 && kind !== 'residential') !== major ||
        Math.min(a.x, b.x) > p.x + 210 ||
        Math.max(a.x, b.x) < p.x - 210 ||
        Math.min(a.z, b.z) > p.z + 210 ||
        Math.max(a.z, b.z) < p.z - 210
      )
        continue;
      c.moveTo(a.x, a.z);
      c.lineTo(b.x, b.z);
    }
    c.stroke();
  }
  if (w.through) {
    c.strokeStyle = '#ffb44d';
    c.lineWidth = 4;
    c.beginPath();
    for (const { a, b } of w.through.roads) {
      if (Math.abs(a.z - p.z) > 350) continue;
      c.moveTo(a.x, a.z);
      c.lineTo(b.x, b.z);
    }
    c.stroke();
  }
  if (w.bay) {
    for (const { pos } of w.bay.units) {
      if (!pos) continue;
      c.fillStyle = '#f5f9ff';
      c.fillRect(pos.x - 1.8, pos.z - 1.8, 3.6, 3.6);
    }
    for (const host of hosts) {
      c.beginPath();
      c.arc(host.x, host.z, 4 / Math.sqrt(zoom), 0, Math.PI * 2);
      c.fillStyle = '#53ebc8';
      c.fill();
      c.strokeStyle = '#112538';
      c.lineWidth = 1.3;
      c.stroke();
    }
  }
  if (w.pass && Math.abs(p.z - 3050) < 530) {
    c.beginPath();
    c.moveTo(-85, trailZ(-85));
    for (let x = -84; x <= 228; x += 2) c.lineTo(x, trailZ(x));
    c.strokeStyle = '#8bead0';
    c.lineWidth = 3.2 / zoom;
    c.setLineDash([6 / zoom, 6 / zoom]);
    c.stroke();
    c.setLineDash([]);
    for (const b of benches) {
      c.beginPath();
      c.arc(b.x, b.z, 5 / zoom, 0, 2 * Math.PI);
      c.fillStyle = '#fff0bf';
      c.fill();
    }
  }
  if (w.pass) radar(w, c, zoom);
  if (w.job) {
    const t = w.job.points[w.job.step];
    c.beginPath();
    c.arc(t.x, t.z, 7, 0, 2 * Math.PI);
    c.fillStyle = '#ffbd52';
    c.fill();
    c.strokeStyle = 'white';
    c.lineWidth = 2;
    c.stroke();
  }
  if (w.contact) {
    const q = w.contact.point;
    c.beginPath();
    c.arc(q.x, q.z, 4, 0, 2 * Math.PI);
    c.fillStyle = '#99ffe5';
    c.fill();
  }
  c.restore();
  c.fillStyle = '#ff8c40';
  c.strokeStyle = 'white';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(160, 168);
  c.lineTo(176, 207);
  c.lineTo(160, 200);
  c.lineTo(144, 207);
  c.closePath();
  c.fill();
  c.stroke();
}
function free(w) {
  if (!w) return;
  w.controller.abort();
  w.patch?.dispose();
  w.ortho?.dispose();
  for (const mesh of w.scene.children) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}

export function motor(renderer, settings, openMap, soundOption) {
  let w,
    active = false,
    paused = false,
    hold,
    look = 0,
    refresh = 0,
    view = 0,
    dusk = false,
    model;
  let savedView = 1,
    assist = true,
    manual = 0;
  const roaming = freeRoam(
    settings,
    soundOption,
    (mode) => {
      keys.clear();
      motion.reset();
      notice('');
      camera(mode === 'car' ? savedView : 1);
    },
    () => {
      if (paused) pause();
    },
  );
  const motion = streetMotion();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let blur = !reduced.matches;
  function blurState() {
    el('streetBlur').textContent = blur ? 'Blur · Auto' : 'Blur · Off';
    el('streetBlur').setAttribute('aria-pressed', String(blur));
  }
  el('streetBlur').onclick = () => {
    blur = !blur;
    blurState();
    if (!blur) motion.reset();
    roaming.close();
  };
  blurState();
  const keys = new Set(),
    panel = el('cockpit'),
    selector = el('streetPlace');
  selector.add(new Option('⌕  Search world…', 'search'));
  const starts = { fernwood: 'Fernwood Trail', highway: 'Highway 7', north: 'Northgate', south: 'Sunvale' };
  selector.add(new Option('Highway 7', 'highway'));
  selector.add(new Option('Silverpine Pass', PASS));
  for (const key of ['fernwood', 'north', 'south']) selector.add(new Option(starts[key], key));
  selector.add(new Option('Solara Bay', BAY));
  for (const i of [...streetStops].sort((a, b) => stops[a][0].localeCompare(stops[b][0])))
    selector.add(new Option(stops[i][0], i));
  const notice = (msg) => {
    el('streetStatus').textContent = msg;
    el('streetStatus').hidden = !msg;
  };
  function light() {
    if (!w) return;
    w.idle = false;
    model.lighting(dusk);
    w.uniforms.sky.value = photo(dusk ? 'sunset.webp' : 'sky.webp');
    w.uniforms.dusk.value = Number(dusk);
    el('streetLight').textContent = dusk ? 'Daylight' : 'Sunset';
  }
  async function go(index, point, label = 'Map location') {
    const start = Object.hasOwn(starts, index) ? index : null;
    if (start) index = PASS;
    selector.options[0].textContent = label;
    const pass = index === PASS;
    roaming.detach();
    free(w);
    motion.reset();
    const bay = index === BAY;
    const [, lon, lat] = pass ? ['Silverpine Pass', 0, 0] : bay ? ['Solara Bay', 0, 0] : stops[index],
      f = frame(...(point || [lon, lat]));
    selector.value = point ? 'here' : start || String(index);
    selector.options[0].hidden = !point;
    paused = false;
    look = 0;
    keys.clear();
    refresh = 0;
    el('park').textContent = 'Pause';
    el('streetKph').textContent = '0';
    el('streetName').textContent = 'Loading streets…';
    el('streetRadar').getContext('2d').clearRect(0, 0, 320, 320);
    notice('Preparing local roads…');
    const local = (w = {
      f,
      region: index,
      start,
      controller: new AbortController(),
      scene: new T.Scene(),
      cam: new T.PerspectiveCamera(71, 1, 0.09, 23500),
      blocks: new Map(),
      inflight: new Set(),
      failed: new Set(),
      left: [9, 10, 12, 14, 16, 17, 18, 19, 20, 35, 36].includes(index),
      low: settings.quality === 'low',
      high: settings.quality === 'high',
      uniforms: {
        aerial: { value: null },
        bounds: { value: new T.Vector3(0, 0, 0.01) },
        sky: { value: null },
        stone: { value: photo('road.webp') },
        elapsed: { value: 0 },
        dusk: { value: 0 },
      },
    });
    panel.classList.remove('hideHud');
    panel.classList.toggle('bay', bay || pass);
    el('assist').hidden = !pass;
    el('streetCredit').hidden = bay || pass;
    manual = 0;

    el('wetRoad').hidden = !bay;
    if (pass) {
      dusk = false;
      light();
      const block = extendPass(circuit());
      w.blocks.set('pass', block);
      w.through = streetIndex([{ roads: block.through }]);
      w.network = streetIndex(w.blocks.values());
      w.pass = passScene(w, photo);
      w.patch = w.pass;
      w.car = startPoint(w.network, start);
      roaming.attach(w, model);
      if (start === 'fernwood') {
        roaming.keydown('Digit2');
        Object.assign(w.car, trailStart);
      }
      notice('');
      return;
    }
    if (bay) {
      dusk = true;
      light();
      w.blocks.set('bay', bayBlock());
      w.network = streetIndex(w.blocks.values());
      w.bay = bayScene(w);
      w.patch = w.bay;
      w.car = w.network.spawn(0, -24, 0, false);
      roaming.attach(w, model);
      el('wetRoad').textContent = 'Dry roads';
      notice('');
      return;
    }
    dusk = false;
    light();
    streetSky(w);
    const name = 'streets/' + index;
    const close = distance([lon, lat], [f.lon, f.lat]) < 5;
    local.pack =
      close && (!window.localAssets || window.localAssets[name + '.dat']) ? await archive(name) : new Map();
    if (w !== local) return;
    const [u, v] = tileAt(f, 0, 0);
    for (const key of local.pack.keys()) {
      const [, x, z] = key.split('/').map(Number);
      await readTile(local, x, z, true);
      if (local !== w) return;
    }
    if (!local.blocks.size || (point && !local.blocks.has(keyAt(Math.floor(u), Math.floor(v))))) {
      const x = Math.floor(u),
        z = Math.floor(v);
      if (navigator.onLine !== false) await readTile(local, x, z);
      if (w !== local) return;
    }
    if (![...local.blocks.values()].some((b) => b.roads.length) && navigator.onLine !== false) {
      const adjacent = [];
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          if (i || j) adjacent.push(readTile(local, Math.floor(u) + i, Math.floor(v) + j));
        }
      await Promise.all(adjacent);
      if (w !== local) return;
    }
    local.network = streetIndex(local.blocks.values());
    local.car =
      index === 36 && !point
        ? local.network.spawn(-40, -91, -Math.PI / 2, true)
        : local.network.spawn(0, 0, null, local.left);
    if (!local.car) {
      notice('No roads loaded nearby. Check your connection or select a bundled drive.');
      el('streetName').textContent = 'No drivable streets';
      return;
    }
    roaming.attach(local, model);
    local.dirty = true;
    horizon(local).catch(() => {});
    notice('');
  }
  function start() {
    active = true;
    document.body.dataset.mode = 'motor';
    panel.hidden = false;
    model ??= vehicle(photo);
    const params = new URLSearchParams(location.search);
    const place = params.get('place');
    savedView = params.get('camera') === 'cockpit' ? 0 : 1;
    camera(savedView);
    const i = streetStops.find((i) => stops[i][0].toLowerCase() === place?.toLowerCase());
    return go(
      i ?? (place === 'bay' ? BAY : !place ? 'highway' : Object.hasOwn(starts, place) ? place : PASS),
    );
  }
  function destinations() {
    if (w?.car && !paused) pause();
    roaming.close();
    openMap();
  }
  function travel(point, label) {
    return go(closest(point)[0], point, label);
  }
  function assistance() {
    assist = !assist;
    el('assist').textContent = assist ? 'Bend assist on' : 'Bend assist off';
  }
  el('assist').onclick = assistance;
  el('factory').onclick = () => {
    roaming.town.clearPaint();
    model.repaint(0xd53a18);
    try {
      localStorage.removeItem('world-chaos/paint');
    } catch {}
    w.idle = false;
    roaming.close();
  };
  function reset() {
    if (!w?.car) return;
    roaming.reset();
    if (w.mode !== 'car') return;
    w.idle = false;
    w.car = w.network.spawn(w.car.x, w.car.z, w.car.yaw, w.left) || w.car;
    look = 0;
    refresh = 0;
    notice('');
  }
  function pause() {
    if (!w?.car) return;
    w.idle = false;
    paused = !paused;
    el('park').textContent = paused ? 'Resume' : 'Pause';
    roaming.pause(paused);
    keys.clear();
    notice(paused ? 'Paused' : '');
  }
  function camera(next = (view + 1) % 3) {
    if (w) w.idle = false;
    if (w?.mode && w.mode !== 'car' && next === 0) next = 1;
    if (w?.mode === 'car') savedView = next;
    view = next;
    look = 0;
    hold = null;
    refresh = 0;
    panel.classList.toggle('outside', view !== 0);
    el('streetView').textContent = ['Chase', 'Overview', w?.mode === 'car' ? 'Cockpit' : 'Return'][view];
  }
  selector.onchange = () => {
    if (selector.value === 'search') {
      selector.value = selector.options[0].hidden ? w.start || String(w.region) : 'here';
      destinations();
    } else if (selector.value !== 'here')
      go(Object.hasOwn(starts, selector.value) ? selector.value : +selector.value);
    selector.blur();
  };
  el('backStreet').onclick = destinations;
  el('riverLaunch').onclick = async () => {
    const pending = go(36),
      destination = w;
    await pending;
    if (destination === w && w?.car) roaming.keydown('Digit3');
  };
  el('wetRoad').onclick = () => {
    if (!w?.bay) return;
    const wet = w.bay.wet;
    wet.value = 1 - wet.value;
    el('wetRoad').textContent = wet.value ? 'Dry roads' : 'Wet roads';
    w.idle = false;
    roaming.close();
  };
  el('streetLight').onclick = () => {
    dusk = !dusk;
    light();
    roaming.close();
  };
  el('streetView').onclick = () => camera();
  el('park').onclick = pause;
  el('recenterStreet').onclick = reset;
  const codes = {
    KeyQ: 'down',
    KeyE: 'up',
    KeyW: 'gas',
    ArrowUp: 'gas',
    KeyS: 'brake',
    ArrowDown: 'brake',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
  };
  window.addEventListener(
    'keydown',
    (e) => {
      if (!active || el('destinations').open || el('cityDialog').open) return;
      if (e.code === 'Escape') e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat && roaming.keydown(e.code)) return;
      if (e.code === 'Escape') {
        destinations();
        return;
      }
      if (e.target.tagName === 'SELECT') return;
      if (codes[e.code]) keys.add(codes[e.code]);
      else if (!e.repeat) {
        if (e.code === 'Space') pause();
        if (e.code === 'KeyR') reset();
        if (e.code === 'KeyC') camera();
        if (e.code === 'KeyB' && w?.pass) assistance();
        if (e.code === 'KeyH') panel.classList.toggle('hideHud');
      }
      if (codes[e.code] || e.code === 'Space') e.preventDefault();
    },
    true,
  );
  window.addEventListener('keyup', (e) => keys.delete(codes[e.code]));
  window.addEventListener('blur', () => {
    keys.clear();
    if (active && w?.car && !paused) pause();
  });
  for (const b of panel.querySelectorAll('[data-pedal]')) {
    b.onpointerdown = (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      keys.add(b.dataset.pedal);
    };
    b.onlostpointercapture = () => keys.delete(b.dataset.pedal);
  }
  const glass = el('streetGlass');
  glass.onpointerdown = (e) => {
    glass.setPointerCapture(e.pointerId);
    hold = e.clientX;
  };
  glass.onpointermove = (e) => {
    if (hold != null) {
      look = T.MathUtils.clamp(
        look + (e.clientX - hold) * 0.005,
        view === 1 ? -Math.PI : -1.55,
        view === 1 ? Math.PI : 1.55,
      );
      hold = e.clientX;
    }
  };
  glass.onlostpointercapture = () => {
    hold = null;
  };
  function draw(dt) {
    if (!w?.car) return;
    if (el('cityDialog').open) {
      keys.clear();
      return;
    }
    const car = w.car;
    if (
      !w.bay &&
      !w.pass &&
      (!w.patch || (w.dirty && !w.inflight.size) || Math.hypot(car.x - w.patch.cx, car.z - w.patch.cz) > 188)
    ) {
      if (w.dirty && w.patch) {
        w.network = streetIndex(w.blocks.values());
        w.terrain = terrain(w);
      }
      w.patch?.dispose();
      w.patch = buildBlock(w, car.x, car.z);
      w.dirty = false;
    }
    if (!paused) {
      const input = {
        gas: +keys.has('gas'),
        brake: +keys.has('brake'),
        turn: +keys.has('right') - +keys.has('left'),
        lift: +keys.has('up') - +keys.has('down'),
      };
      if (w.mode === 'car') {
        manual = input.turn ? 1.2 : Math.max(0, manual - dt);
        if (w.pass && assist && !manual && Math.abs(car.speed) > 0.25)
          guidedStep(car, guideNetwork(car, w), dt);
        moveCar(car, w.network, input, dt, w.bay?.blocked ?? w.pass?.blocked);
      } else moveFree(car, w, input, dt);
      if (hold == null) look *= Math.exp(-5 * dt);
      w.uniforms.elapsed.value += dt;
    }
    if (w.pass && w.mode === 'walk') {
      car.y = Math.abs(car.z) < 3990 ? w.pass.ground.height(car.x, car.z) : 0;
      const eye = car.seated === 'bench' ? 1.24 : car.seated ? 0.82 : 1.66;
      car.eye = (car.eye ?? 1.66) + (eye - (car.eye ?? 1.66)) * (1 - Math.exp(-12 * dt));
      if (Math.abs(eye - car.eye) > 0.006) w.idle = false;
    }
    // The water shader can idle at 12 Hz. Respond immediately to a pedal,
    // steering, look input, a camera change or a drawing-buffer resize.
    const canvas = renderer.domElement;
    const idle =
      paused ||
      (!w.job &&
        !keys.size &&
        !car.speed &&
        Math.abs(car.steer) < 0.001 &&
        Math.abs(look) < 0.001 &&
        hold == null);
    const skip =
      idle &&
      w.idle &&
      hold == null &&
      w.bufferWidth === canvas.width &&
      w.bufferHeight === canvas.height &&
      w.wait > 0;
    w.idle = idle;
    w.wait = skip ? w.wait - dt : 1 / 12 - dt;
    w.bufferWidth = canvas.width;
    w.bufferHeight = canvas.height;
    const cam = w.cam;
    if (!skip) {
      roaming.tick(paused ? 0 : dt);
      if (w.hills) w.hills.material.uniforms.eye.value.set(car.x, car.z);
      cam.aspect = innerWidth / innerHeight;
      if (view === 1 && w.mode !== 'car') {
        const fly = w.mode === 'plane',
          walk = w.mode === 'walk',
          yaw = car.yaw - look;
        const back = walk ? 0 : fly ? 22 : 9;
        const scale = cam.aspect < 0.85 ? 1.42 : 1;
        cam.position.set(
          car.x - Math.sin(yaw) * back * scale,
          walk ? car.y + (car.eye ?? 1.66) : fly ? car.y + 10 * scale : 3.9,
          car.z + Math.cos(yaw) * back * scale,
        );
        cam.rotation.set(walk ? -0.09 : fly ? -0.277 : -0.227, -yaw, fly ? -car.steer * 0.083 : 0, 'YXZ');
        cam.fov = walk ? 74 : 63;
      } else if (view === 1) {
        const heading = car.yaw - look;
        const back = 7.14 + Math.min(3, Math.max(0, 1 - cam.aspect) * 6);
        cam.position.set(car.x - Math.sin(heading) * back, 2.41, car.z + Math.cos(heading) * back);
        cam.rotation.set(w.pass ? -0.068 : -0.105, -heading, 0, 'YXZ');
        cam.fov = T.MathUtils.clamp(66 / cam.aspect, w.pass ? 57 : 53, 72);
      } else {
        cam.fov = view === 2 ? 55 : T.MathUtils.clamp(82 / cam.aspect, 66, 89);
        cam.position.set(car.x, view === 2 ? 138 + car.y : 1.55, car.z);
        cam.rotation.set(
          view === 2 ? -Math.PI * 0.5 : -0.047,
          -car.yaw + look,
          view === 2 ? 0 : -car.steer * car.speed * 0.0018,
          'YXZ',
        );
      }
      cam.updateProjectionMatrix();
      w.patch.draw(renderer, cam, dt);
      motion.draw(renderer, w, view, dt, blur && !paused);
      const gear = paused ? 'P' : car.speed < 0 ? 'R' : 'D';
      if (w.mode === 'car')
        model.render(renderer, cam, car, view === 0, keys.has('brake'), gear, paused ? 0 : dt);
    }
    refresh -= dt;
    if (refresh > 0) return;
    refresh = 0.13;
    stream(w);
    if (
      w.bay ||
      !w.mini ||
      w.mini.yaw !== car.yaw ||
      w.mini.x !== car.x ||
      w.mini.z !== car.z ||
      w.mini.version !== w.network
    ) {
      mini(w);
      w.mini = { x: car.x, z: car.z, yaw: car.yaw, version: w.network };
    }
    el('streetKph').textContent = Math.round(Math.abs(car.speed) * 3.6);
    el('driveGear').textContent = paused
      ? 'P'
      : w.mode === 'plane'
        ? Math.round(car.y) + ' m'
        : w.mode === 'boat'
          ? 'SEA'
          : w.mode === 'walk'
            ? 'WALK'
            : car.speed < 0
              ? 'R'
              : 'D';
    const near = w.network.nearest(car.x, car.z);
    const onTrail = w.pass && w.mode === 'walk' && car.z > 2900 && car.z < 3200;
    el('streetName').textContent =
      w.mode === 'plane'
        ? 'Flight · ' + Math.round(car.y) + ' m'
        : w.mode === 'boat'
          ? 'On the water'
          : onTrail
            ? 'Fernwood Trail'
            : near?.r.name ||
              (w.pass ? 'Silverpine Pass' : w.bay ? 'Solara Bay' : selector.selectedOptions[0].text);
    const [lon, lat] = w.f.coords(car.x * 0.001, car.z * 0.001);
    el('streetCoord').textContent =
      w.pass || w.bay
        ? w.pass
          ? onTrail
            ? car.seated
              ? 'RESTING  /  W TO STAND'
              : 'WOODLAND  /  ON FOOT'
            : routeInfo(car, w)
          : 'SOLARA BAY  /  ' + (dusk ? 'SUNSET' : 'DAYLIGHT')
        : lat.toFixed(4) + '°  ' + lon.toFixed(4) + '°';
    if (!paused)
      notice(
        car.blocked
          ? {
              car: 'Road edge · Reverse or press R to realign',
              walk: 'Path blocked · Turn to continue',
              boat: 'Shore or bridge · Turn away',
              plane: 'Map edge · Turn or choose a new place',
            }[w.mode]
          : '',
      );
  }
  return {
    start,
    draw,
    go,
    travel,
    reload() {
      return go(
        w.start || w.region,
        selector.value === 'here' ? [w.f.lon, w.f.lat] : null,
        selector.options[0].text,
      );
    },
    resume() {
      if (paused) pause();
    },
  };
}
