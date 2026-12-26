import { places } from './places.js';
import { Geography, loadGeology, ll, title } from './geography.js';
import { Wilderness } from './wilderness.js';
import { openMap } from './atlas.js';
import * as T from 'three';
import { createPlanet, lands, axis, DEG, homeAttitude, X, Y } from './planet.js';
import { View } from './view.js';
import { WorldHistory } from './history.js';
import {
  $,
  $$,
  btn,
  icon,
  label,
  initIcons,
  toast,
  modal,
  settingsPanel,
  instructions,
  clickSound,
} from './ui.js';

async function init() {
  initIcons();
  let firstAction;
  function queue(e) {
    const button = e.target.closest('button');
    if (!button) return;
    firstAction = button;
    $('#loading').lastChild.textContent = 'Preparing world';
  }
  document.addEventListener('click', queue);
  const canvas = $('#planet'),
    dialog = $('#modal');
  const settings = { quality: 'high', sound: true, clouds: true, spin: true };
  try {
    Object.assign(settings, JSON.parse(localStorage.getItem('world-chaos/options')));
  } catch {}
  const scene = new T.Scene();
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: true,
    powerPreference: 'high-performance',
  });
  const [planet, data] = await Promise.all([createPlanet(scene), loadGeology()]);
  const history = new WorldHistory(planet);
  const view = new View(planet, renderer);
  const root = planet.root;
  const geography = new Geography(planet, data);
  const world = new Wilderness(geography, renderer);
  let picking = false,
    ground = false,
    descending = false,
    siteIndex = 0,
    sites = [];
  const marker = $('#siteMarker');
  let lastTrip = '';
  function refreshTrip() {
    const { ride, focus, preserve, route, vent } = world;
    const key = [
      focus,
      ride?.paused,
      ride?.s >= 30,
      route?.x,
      route?.z,
      vent?.name,
      preserve?.x,
      preserve?.z,
    ].join('/');
    if (lastTrip === key) return;
    lastTrip = key;
    btn('road').hidden = !route || !!ride;
    btn('wild').hidden = !preserve;
    btn('lava').hidden = !vent;
    btn('pauseRide').hidden = !ride;
    btn('pauseRide').textContent = ride?.s >= 30 ? 'Replay' : ride?.paused ? 'Resume' : 'Pause';
    btn('free').hidden = !focus;
    for (const name of ['wild', 'lava']) btn(name).setAttribute('aria-pressed', name === focus);
    $('#trips').hidden = !(route || vent || preserve);
    const { site } = world;
    let tag = site.type === 'Collision' ? 'Collision zone' : site.type;
    let text = site.ids.map((i) => geography.originName(site, i)).join(' × ') || title(site);
    if (focus === 'wild' && preserve) {
      tag = preserve.marine
        ? 'Open sea'
        : preserve.joined
          ? 'Wildlife crossing'
          : preserve.residents[0][1] === 'Ice'
            ? 'Polar coast'
            : preserve.residents[0][1] + ' grove';
      text = preserve.residents.map(([name]) => name).join(' × ');
    } else if (ride) {
      tag = ride.road.tunnel ? 'Mountain tunnel' : 'Scenic road';
      text = ride.s >= 30 ? 'End of route' : ride.paused ? 'Drive paused' : 'Auto drive';
    } else if (focus === 'lava' && vent) {
      tag = 'Active crater';
      text = vent.name;
    } else if (preserve?.joined) tag = 'Land bridge · mixed wildlife';
    $('#location small').textContent = tag;
    $('#location strong').textContent = text;
  }
  function syncLanding() {
    $('#location').hidden = !ground;
    btn('map').disabled = !ground;
    btn('look').disabled = descending;
    btn('in').disabled = btn('out').disabled = descending;
    btn('orbit').disabled = descending;
    btn('orbit').innerHTML =
      icon(ground ? 'globe' : 'pin') + '<span>' + (ground ? 'Orbit' : 'Dive') + '</span>';
    label(btn('orbit'), ground ? 'View from orbit' : 'Dive at crosshair');
    label(btn('in'), view.flying ? 'Descend' : 'Zoom in');
    label(btn('out'), view.flying ? 'Ascend' : 'Zoom out');
    lastTrip = '';
    if (ground) refreshTrip();
    else $('#trips').hidden = true;
  }
  function updateSite() {
    const site = geography.pin || geography.sites.find((s) => s.ids.includes(selected)) || geography.sites[0];
    if (!site || drag || picking || view.mode !== 'edit') {
      marker.hidden = true;
      return;
    }
    const pos = site.point.clone().applyQuaternion(root.quaternion);
    const visible = pos.dot(view.camera.position) > 1;
    if (!visible) {
      marker.hidden = true;
      return;
    }
    const v = pos.project(view.camera);
    marker.hidden = false;
    marker.style.left = ((v.x + 1) * innerWidth) / 2 + 'px';
    marker.style.top = ((1 - v.y) * innerHeight) / 2 + 'px';
    const tag = site.vent ? 'Volcanic ridge' : site.overlap > 60 ? 'Land bridge' : site.type;
    if (marker.lastElementChild.textContent !== tag) marker.lastElementChild.textContent = tag;
  }
  function aimAt(p) {
    const to = p.clone().applyQuaternion(root.quaternion);
    view.focusTarget = new T.Quaternion()
      .setFromUnitVectors(to, new T.Vector3(0, 0, 1))
      .multiply(root.quaternion);
  }
  function groundStart() {
    world.begin(sites[siteIndex], settings.quality);
    descending = false;
    ground = true;
    $('#km').textContent = world.pose.y.toFixed(2);
    syncLanding();
  }
  function orbit() {
    if (ground) {
      const position = world.region.frame.point(world.pose.x, world.pose.z);
      aimAt(position);
      ground = false;
      view.travel.identity();
      view.height = view.targetHeight = 0.155;
      view.tilt = 0;
      $('#dive').style.opacity = 0;
      syncLanding();
    } else if (!descending) {
      const p = view.local(view.point(innerWidth / 2, innerHeight / 2));
      if (!p) {
        toast('Aim the crosshair at Earth to dive');
        return;
      }
      const ids = geography.under(p);
      sites = [
        { point: p, ids, type: ids.length > 1 ? 'Collision' : 'Landing pin' },
        ...geography.destinations(selected),
      ];
      siteIndex = 0;
      groundStart();
    }
  }
  function pin() {
    picking = !picking;
    btn('pin').setAttribute('aria-pressed', picking);
    canvas.style.cursor = picking ? 'crosshair' : 'grab';
    if (picking) toast('Tap Earth to set your landing site');
  }
  function demo() {
    if (picking) pin();
    history.record(planet.snapshot());
    planet.meshes[1].quaternion.identity();
    planet.meshes[4].quaternion.setFromUnitVectors(ll(-38, -8), ll(1, 5));
    selected = 4;
    planet.front(4);
    geography.refresh();
    const contact = geography.sites.find((s) => s.ids.includes(1) && s.ids.includes(4));
    if (contact) {
      geography.sites.splice(geography.sites.indexOf(contact), 1);
      geography.sites.unshift(contact);
      aimAt(contact.point);
    }
    view.targetZoom = 1.1;
    reflect();
    toast('South America × Africa · Enter world to explore');
  }
  function scale(factor) {
    if (ground) world.scale(factor);
    else if (!descending) view.scale(factor);
  }
  function look(x, y) {
    if (ground) world.look(x, y);
    else if (!descending) view.look(x, y);
  }

  const pointers = new Map();
  let drag = null,
    selected = -1,
    hover = -1,
    pinch = 0,
    joystick = null;
  view.resize(settings);
  window.addEventListener('resize', () => view.resize(settings));
  $('#continents').innerHTML = lands
    .map(
      (land, i) => `<button data-action="select" data-i="${i}"><span>0${i + 1}</span>${land.name}</button>`,
    )
    .join('');

  function reflect() {
    btn('undo').disabled = !history.past.length;
    btn('redo').disabled = !history.future.length;
    for (const name of ['focus', 'left', 'right']) btn(name).disabled = selected < 0;
    $$('#continents button').forEach((el, i) => {
      el.classList.toggle('active', i === selected);
      el.setAttribute('aria-pressed', i === selected);
    });
    $('#selection').textContent = selected >= 0 ? lands[selected].name : '';
    btn('sound').innerHTML = icon(settings.sound ? 'sound' : 'mute');
    label(btn('sound'), settings.sound ? 'Mute sound' : 'Enable sound');
    const full = !!document.fullscreenElement;
    btn('fullscreen').innerHTML = icon(full ? 'restore' : 'full');
    label(btn('fullscreen'), full ? 'Exit fullscreen' : 'Fullscreen');
    label(btn('in'), view.flying ? 'Descend' : 'Zoom in');
    label(btn('out'), view.flying ? 'Ascend' : 'Zoom out');
    $('.touch-hint').textContent = {
      menu: 'Drag to rotate  ·  Pinch to zoom',
      edit: 'Drag land to move',
      explore: 'Drag to look',
    }[view.mode];
  }
  function finish() {
    if (drag?.before && drag.changed) {
      history.record(drag.before);
      geography.refresh();
    }
    drag = null;
    hover = -1;
    canvas.style.cursor = view.flying ? 'crosshair' : 'grab';
    reflect();
  }
  function mode(next) {
    if (document.pointerLockElement) document.exitPointerLock();
    finish();
    pointers.clear();
    document.body.dataset.mode = next;
    if (picking) pin();
    view.setMode(next);
    ground = false;
    descending = next === 'explore';
    $('#dive').style.opacity = 0;
    if (descending) {
      sites = geography.destinations(selected);
      siteIndex = 0;
      aimAt(sites[0].point);
      view.targetHeight = 0.05;
      view.tilt = 0;
      view.flight = 0;
      $('#toast').classList.remove('show');
    }
    syncLanding();
    canvas.style.cursor = view.flying ? 'crosshair' : 'grab';
    if (next === 'edit') view.targetHeight = view.height;
    if (next === 'menu') {
      selected = -1;
      view.focusTarget = homeAttitude();
    }
    reflect();
  }
  function rotate(sign) {
    if (selected < 0 || view.mode !== 'edit') return;
    history.record(planet.snapshot());
    planet.front(selected);
    planet.meshes[selected].quaternion
      .premultiply(axis(planet.getCenter(selected), -sign * 15 * DEG))
      .normalize();
    geography.refresh();
    reflect();
  }
  function save() {
    try {
      history.save();
      toast('World saved in this browser');
    } catch {
      toast('Storage unavailable. Enable browser storage to save.');
    }
  }
  function reset() {
    modal(
      'Reset Earth?',
      `<p>Put all seven continents back in their original locations. You can undo this change in the editor.</p>
      ${history.saved ? '<p id="save-note">Your saved world will stay available.</p>' : ''}
      <div class="row"><button class="secondary" data-action="close">Cancel</button><button class="primary" data-action="confirm">Reset Earth</button></div>`,
    );
  }
  function savePanel() {
    modal(
      'Save world',
      `<p>Save this layout in this browser. It will load the next time you open the game here.</p>
    <p id="save-note">Saving replaces the previous layout. Load it first to restore those continents instead.</p>
    <div class="row"><button class="secondary" data-action="load">Load saved</button><button class="primary" data-action="overwrite">Save world</button></div>`,
    );
  }
  function editStep(back) {
    if (drag) return;
    history.step(back);
    geography.refresh();
    view.focusTarget = null;
    hover = -1;
    reflect();
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast('Fullscreen is unavailable in this window');
    }
  }
  if (!document.fullscreenEnabled) btn('fullscreen').hidden = true;
  document.addEventListener('fullscreenchange', reflect);
  async function capture() {
    try {
      await canvas.requestPointerLock();
    } catch {
      toast('Mouse capture unavailable. Drag to look around.');
    }
  }
  if (!canvas.requestPointerLock) btn('look').hidden = true;
  document.addEventListener('pointerlockchange', () => {
    const active = !!document.pointerLockElement;
    $('#look-hint').innerHTML = active ? '<kbd>Esc</kbd> Release mouse' : icon('mouse') + 'Drag to look';
    btn('look').hidden = active;
    if (active && !view.flying) document.exitPointerLock();
  });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas && view.flying) look(e.movementX, e.movementY);
  });
  function option(key, value) {
    settings[key] = value;
    try {
      localStorage.setItem('world-chaos/options', JSON.stringify(settings));
    } catch {}
    if (key === 'quality') view.resize(settings);
    reflect();
  }
  const actions = {
    places: () =>
      places(geography, (site, focus) => {
        mode('explore');
        sites = [site, ...geography.destinations(selected)];
        siteIndex = 0;
        groundStart();
        if (focus) world.visit(focus);
        $('#dive').style.opacity = 0;
      }),
    road: () => world.visit('road'),
    wild: () => world.visit('wild'),
    lava: () => world.visit('lava'),
    free: () => world.free(),
    pauseRide: () => {
      if (!world.ride) return;
      if (world.ride.s >= 30) world.visit('road');
      else world.ride.paused = !world.ride.paused;
    },
    demo,
    pin,
    orbit,
    next: () => {
      siteIndex = (siteIndex + 1) % sites.length;
      groundStart();
    },
    restart: () => {
      dialog.close();
      groundStart();
    },
    map: () =>
      openMap(world, (site) => {
        sites = [site, ...geography.destinations(selected)];
        siteIndex = 0;
        groundStart();
      }),
    menu: () => mode('menu'),
    edit: () => mode('edit'),
    enter: () => mode('explore'),
    select: (b) => {
      selected = Number(b.dataset.i);
      view.focus(selected);
      reflect();
    },
    undo: () => editStep(true),
    redo: () => editStep(false),
    save: () => (history.saved ? savePanel() : save()),
    overwrite: () => {
      dialog.close();
      save();
    },
    load: () => {
      history.set(history.saved);
      geography.refresh();
      selected = -1;
      dialog.close();
      reflect();
      toast('Saved world restored');
    },
    reset,
    confirm: () => {
      history.set(history.original);
      geography.refresh();
      selected = -1;
      view.focusTarget = homeAttitude();
      view.targetZoom = 1;
      dialog.close();
      reflect();
      toast('Original Earth restored');
    },
    left: () => rotate(-1),
    right: () => rotate(1),
    focus: () => view.focus(selected),
    fullscreen,
    look: capture,
    help: instructions,
    close: () => dialog.close(),
    settings: () => settingsPanel(settings),
    sound: () => option('sound', !settings.sound),
    in: () => scale(1.25),
    out: () => scale(0.8),
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    b.blur();
    if (b.dataset.option) {
      const { option: key, value } = b.dataset;
      option(key, key === 'quality' ? value : value === 'true');
      settingsPanel(settings);
    } else actions[b.dataset.action]?.(b);
    if (settings.sound) clickSound();
    if (dialog.open) view.keys.clear();
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        dialog.close();
    }
  });

  // A press starts a single edit transaction. Pinches never move land.
  const distance = () => {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (document.pointerLockElement || dialog.open || descending) return;
    const { clientX: x, clientY: y, pointerId: id } = e;
    canvas.setPointerCapture(id);
    pointers.set(id, { x, y });
    if (pointers.size > 1) {
      finish();
      pinch = distance();
      return;
    }
    view.focusTarget = null;
    view.pauseSpin = 5;
    const p = view.point(x, y);
    if (picking && p && e.button === 0) {
      geography.place(view.local(p));
      pin();
      toast('Landing set · Enter world');
      return;
    }
    const hit = view.mode === 'edit' && e.button === 0 && !e.altKey ? planet.pick(view.local(p)) : -1;
    if (hit !== -1) {
      selected = hit;
      reflect();
    }
    drag = { id, x, y, p, hit, changed: false, before: hit < 0 ? null : planet.snapshot() };
    hover = -1;
    canvas.style.cursor = hit < 0 ? 'grabbing' : 'move';
  });
  canvas.addEventListener('pointermove', (e) => {
    const { clientX: x, clientY: y, pointerId: id } = e;
    if (pointers.has(id)) pointers.set(id, { x, y });
    if (pointers.size > 1) {
      const d = distance();
      if (pinch > 1) scale(d / pinch);
      pinch = d;
      return;
    }
    if (!drag) {
      if (view.mode === 'edit' && !pointers.size) {
        hover = planet.pick(view.local(view.point(x, y)));
        canvas.style.cursor = picking ? 'crosshair' : hover >= 0 ? 'move' : 'grab';
      }
      return;
    }
    if (drag.id !== id) return;
    const dx = x - drag.x,
      dy = y - drag.y;
    if (!drag.changed && Math.hypot(dx, dy) < 2) return;
    if (view.flying) look(dx, dy);
    else if (drag.hit >= 0) {
      if (!drag.changed) planet.front(drag.hit);
      const p = view.point(x, y, true);
      const turn = new T.Quaternion().setFromUnitVectors(view.local(drag.p), view.local(p));
      planet.meshes[drag.hit].quaternion.premultiply(turn).normalize();
      drag.p = p;
    } else {
      const gain = 1 / Math.max(70, view.frame.r);
      root.quaternion
        .premultiply(axis(Y, dx * gain))
        .premultiply(axis(X, dy * gain))
        .normalize();
    }
    drag.changed = true;
    drag.x = x;
    drag.y = y;
  });
  const end = (e) => {
    pointers.delete(e.pointerId);
    if (drag?.id === e.pointerId) {
      if (!drag.changed && drag.hit === -1 && view.mode === 'edit' && e.button === 0) selected = -1;
      finish();
    }
  };
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(event, end);
  canvas.addEventListener('pointerleave', () => {
    hover = -1;
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      scale(Math.exp(-T.MathUtils.clamp(e.deltaY * (e.deltaMode ? 14 : 1), -240, 240) * 0.00136));
    },
    { passive: false },
  );
  const stick = $('#stick');
  function nudge(e) {
    if (joystick !== e.pointerId) return;
    const r = stick.getBoundingClientRect();
    view.stick
      .set(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2)
      .divideScalar(32)
      .clampLength(0, 1);
    stick.firstElementChild.style.transform =
      'translate(' + view.stick.x * 32 + 'px,' + view.stick.y * 32 + 'px)';
  }
  stick.addEventListener('pointerdown', (e) => {
    joystick = e.pointerId;
    stick.setPointerCapture(joystick);
    nudge(e);
  });
  stick.addEventListener('pointermove', nudge);
  stick.addEventListener('lostpointercapture', () => {
    joystick = null;
    view.stick.set(0, 0);
    stick.firstElementChild.style.transform = '';
  });
  window.addEventListener('keydown', (e) => {
    if (dialog.open) return;
    const k = e.code;
    if (k === 'Escape' && !document.pointerLockElement && !e.repeat) {
      if (picking) pin();
      else if (view.flying) mode('edit');
      else if (view.mode === 'edit') mode('menu');
      return;
    }
    if (view.flying) {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'Space', 'ShiftLeft', 'ShiftRight'].includes(k)) {
        if (e.target.tagName === 'BUTTON' && k === 'Space') return;
        e.preventDefault();
        view.keys.add(k);
      }
    } else if (view.mode === 'edit' && !drag) {
      if (e.ctrlKey || e.metaKey) {
        if (['KeyZ', 'KeyY', 'KeyS'].includes(k)) {
          e.preventDefault();
          if (k === 'KeyS') actions.save();
          else editStep(k === 'KeyZ' && !e.shiftKey);
        }
      } else if (k === 'KeyQ' || k === 'KeyE') rotate(k === 'KeyE' ? 1 : -1);
    }
  });
  window.addEventListener('keyup', (e) => view.keys.delete(e.code));
  window.addEventListener('blur', () => {
    view.keys.clear();
    pointers.clear();
    finish();
  });
  let last = performance.now(),
    elapsed = 0;
  const flare = $('#flare'),
    km = $('#km');
  function frame(now) {
    const dt = Math.min(0.65, Math.max(0, (now - last) * 0.001));
    last = now;
    if (!dialog.open) {
      elapsed += dt;
      if (descending && view.flight >= 0.93) groundStart();
      if (ground) {
        world.fly(Math.min(0.22, dt), view, settings);
        refreshTrip();
        world.render();
        $('#dive').style.opacity = 1 - T.MathUtils.smoothstep(world.timer, 0, 0.72);
        km.textContent = world.pose.y.toFixed(2);
        flare.style.opacity = 0;
      } else {
        view.update(dt, settings, !!drag);
        if (descending) $('#dive').style.opacity = T.MathUtils.smoothstep(view.flight, 0.68, 0.93);
        updateSite();
        planet.update(elapsed, dt, view.edit, view.flight, selected, hover, settings);
        const { x, y, r } = view.frame;
        const size = r * 0.93 + 'px';
        flare.style.width = flare.style.height = size;
        flare.style.left = x - r * 0.715 + 'px';
        flare.style.top = y - r * 0.699 + 'px';
        flare.style.opacity = Math.max(0, 1.08 - view.edit * 1.2 - view.flight);
        if (view.flying) {
          const height = Math.round(view.height * 6371).toLocaleString('en-US');
          if (km.textContent !== height) km.textContent = height;
        }
        renderer.render(scene, view.camera);
      }
    }
    requestAnimationFrame(frame);
  }
  reflect();
  frame(last);
  $('#loading').hidden = true;
  document.removeEventListener('click', queue);
  firstAction?.click();
}
init().catch((error) => {
  console.error(error);
  $('#loading').innerHTML = error.message?.includes('WebGL')
    ? 'Enable WebGL 2 to play'
    : 'Could not load Earth. Reload to retry.';
});
