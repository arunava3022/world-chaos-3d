import { sit, restingSpot } from './woodland-map.js';
import { cityUI } from './city-ui.js';
import { errands } from './bay-map.js';
import { terrain, offset, heading, distance, trail, jobs, reached } from './roam.js';
import { locals } from './locals.js';
import { roamAudio } from './roam-audio.js';
const el = (id) => document.getElementById(id);
const modes = Object.keys(jobs);
const activities = { ...jobs, ...errands };
const labels = { car: 'Car', walk: 'On foot', boat: 'Speedboat', plane: 'Plane' };
export function freeRoam(settings, soundOption, change, resume) {
  const town = cityUI({ switchTo, cancel, close, resume });
  const audio = roamAudio(settings),
    dock = el('roamDock'),
    list = el('jobList');
  let w,
    cast,
    model,
    noteUntil = 0,
    toastUntil = 0,
    filter = '',
    best = {};
  try {
    best = JSON.parse(localStorage.getItem('world-chaos/activities')) || {};
  } catch {}
  const panel = el('jobPanel'),
    more = el('morePanel');
  function toast(message) {
    el('roamToast').textContent = message;
    el('roamToast').hidden = false;
    toastUntil = performance.now() + 4200;
  }
  function close() {
    panel.hidden = more.hidden = true;
    el('roamMore').setAttribute('aria-expanded', 'false');
  }
  function cancel() {
    if (w) {
      w.job = null;
      w.mini = null;
    }
    el('taskLine').hidden = el('noteLine').hidden = true;
    audio.stopNote();
  }
  function detach() {
    town.detach();
    close();
    cancel();
    audio.stop();
    if (w) {
      model.park(null, null);
      cast.root.removeFromParent();
      w = null;
    }
    for (const id of ['talk', 'flightKeys', 'roamToast', 'riverLaunch']) el(id).hidden = true;
  }
  function attach(world, vehicle) {
    w = world;
    model = vehicle;
    try {
      const finish = localStorage.getItem('world-chaos/paint');
      if (Object.hasOwn(errands, finish)) model.repaint(errands[finish].paint);
    } catch {}
    cast ??= locals();
    w.scene.add(cast.root);
    w.terrain = terrain(w);
    if (w.pass) town.attach(w, model);
    w.parked = { ...w.car };
    audio.start();
    soundLabel();
    switchTo('car');
  }
  function soundLabel() {
    el('roamSound').textContent = settings.sound ? 'Sound on' : 'Sound off';
    el('roamSound').setAttribute('aria-pressed', String(settings.sound));
  }
  function switchTo(mode, force = false) {
    if (!w) return false;
    close();
    el('riverLaunch').hidden = true;
    el('roamToast').hidden = true;
    if (mode === w.mode && !force) return true;
    const from = w.car;
    let p = { ...from, speed: 0, steer: 0, blocked: false, y: 0, pitch: 0 };
    if (w.mode === 'car') w.parked = { ...p };
    if (mode === 'car') {
      p =
        w.mode === 'plane' ||
        w.mode === 'boat' ||
        (w.mode === 'walk' && (!w.pass || Math.abs(from.z) > 3990) && distance(from, w.parked) > 12)
          ? w.network.spawn(p.x, p.z, p.yaw, w.left) || w.parked
          : w.parked;
      p = { ...p, speed: 0, steer: 0, y: 0, pitch: 0 };
      w.parked = { ...p };
    }
    if (mode === 'walk') {
      if (w.mode === 'boat' || w.mode === 'plane')
        p = { ...(w.network.spawn(p.x, p.z, p.yaw, w.left) || w.parked), y: 0, pitch: 0 };
      if (w.mode === 'car' || distance(p, w.parked) < 1.4) {
        const side = w.left ? -1 : 1;
        const q = [offset(p, 0.3, 1.58 * side), offset(p, 0.3, -1.58 * side), offset(p, 3)].find((q) =>
          w.terrain.walkable(q),
        );
        if (q) Object.assign(p, q);
      }
    }
    if (mode === 'boat') {
      const berth = w.terrain.launch(from);
      if (!berth) {
        toast('No open water nearby. You can launch in London.');
        el('riverLaunch').hidden = false;
        return false;
      }
      Object.assign(p, berth);
    }
    if (mode === 'plane') p.y = Math.max(110, w.terrain.ceiling(p) + 12);
    cancel();
    audio.vehicle(mode);
    p.seated = false;
    w.mode = mode;
    el('horn').hidden = mode !== 'car';
    w.car = p;
    w.contact = null;
    w.mini = null;
    model.park(w.scene, mode === 'car' ? null : w.parked);
    w.center = null;
    dock
      .querySelectorAll('[data-mode]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    el('cockpit').dataset.travel = mode;
    el('flightKeys').hidden = mode !== 'plane';
    el('recenterStreet').textContent = mode === 'car' ? 'Realign' : 'Reset';
    for (const [id, text] of [
      ['gas', mode === 'walk' ? 'Walk' : mode === 'car' ? 'Gas' : 'Faster'],
      ['brake', mode === 'walk' ? 'Back' : mode === 'plane' ? 'Slow' : 'Brake / R'],
    ])
      document.querySelector('[data-pedal="' + id + '"]').textContent = text;
    el('motorHelp').textContent =
      mode === 'plane'
        ? 'W / S  Speed  ·  A / D  Bank  ·  E / Q  Altitude'
        : 'W / S  Move  ·  A / D  Turn  ·  C  View  ·  F  Talk  ·  R  Reset  ·  H  HUD';
    change(mode);
    return true;
  }
  function note(id) {
    el('noteFrom').textContent =
      activities[id].npc + (activities[id].textOnly ? '  ·  Message' : '  ·  Voice note');
    el('noteText').textContent = activities[id].description;
    el('noteLine').hidden = false;
    noteUntil = performance.now() + 10000;
    if (!activities[id].textOnly) audio.note(id);
    else audio.stopNote();
  }
  const key = (id) => w.region + '-' + id;
  function start(id) {
    const task = activities[id],
      mode = task.mode || id;
    if (!switchTo(mode, mode === 'boat')) return;
    cancel();
    resume();
    const points = task.points || trail(w, w.car, mode);
    if (points.length !== 3) {
      toast('Turn toward an open stretch and try again.');
      return;
    }
    w.job = { points, mode, id, step: 0, elapsed: 0 };
    w.mini = null;
    el('taskLine').hidden = false;
    el('taskName').textContent = task.name;
    note(id);
    progress(0);
  }
  function show(name = '') {
    if (!w) return;
    if (!panel.hidden && filter === name) {
      close();
      return;
    }
    close();
    filter = name;
    panel.hidden = false;
    el('noteLine').hidden = true;
    el('jobTitle').textContent = name
      ? name + (errands.pier.npc === name ? ' · Message' : ' · Voice notes')
      : 'Activities';
    list.replaceChildren();
    panel.scrollTop = 0;
    if (name && w.bay) {
      const greeting = document.createElement('div');
      greeting.className = 'greeting';
      greeting.textContent = {
        Jo: 'I’m running the café solo today. Can you spare a minute?',
        Max: 'The bay looks great from the water. Even better from the air.',
        Isla: 'See that pink wheel? The last stamp is right underneath it.',
        Ravi: 'The audience is already here. Only thing missing is the movie.',
        Kai: 'I’ve set a course around the pier. Watch for the orange buoys.',
        Zoe: 'That shoreline would look great on the cover of my magazine.',
      }[name];
      list.append(greeting);
    }
    for (const id of w.bay ? [...Object.keys(errands), ...modes] : modes) {
      const j = activities[id];
      if (name && name !== j.npc) continue;
      const row = document.createElement('button');
      row.className = 'jobRow';
      row.dataset.job = id;
      const mark = best[key(id)];
      row.innerHTML =
        '<span><strong>' +
        j.name +
        '</strong><small>' +
        j.npc +
        ' · ' +
        labels[j.mode || id] +
        (j.finish ? ' · ' + j.finish + ' paint' : '') +
        (mark ? ' · Best ' + Number(mark).toFixed(1) + 's' : '') +
        '</small></span><b>›</b>';
      row.onclick = () => start(id);
      list.append(row);
    }
    if (w.job) {
      const b = document.createElement('button');
      b.className = 'jobRow';
      b.textContent = activities[w.job.id].textOnly ? 'Read message' : 'Replay voice note';
      b.onclick = () => {
        close();
        if (w.job) note(w.job.id);
      };
      list.append(b);
    }
  }
  function progress(dt) {
    const j = w.job;
    if (!j) return;
    const spec = activities[j.id];
    j.elapsed += dt;
    if (reached(w.car, j)) {
      j.step++;
      w.mini = null;
      if (j.step === 3) {
        const k = key(j.id);
        if (spec.paint) {
          town.clearPaint();
          model.repaint(spec.paint);
          try {
            localStorage.setItem('world-chaos/paint', j.id);
          } catch {}
        }
        best[k] = Math.min(best[k] || Infinity, j.elapsed);
        try {
          localStorage.setItem('world-chaos/activities', JSON.stringify(best));
        } catch {}
        toast(
          (spec.paint ? spec.finish + ' paint applied' : spec.name + ' complete') +
            ' · ' +
            j.elapsed.toFixed(1) +
            's · Best ' +
            best[k].toFixed(1) +
            's',
        );
        cancel();
        return;
      }
    }
    const target = j.points[j.step],
      dy = target.y - w.car.y;
    const hint =
      Math.abs(dy) > 6 ? (dy > 0 ? ' · Climb ' : ' · Descend ') + Math.round(Math.abs(dy)) + ' m' : '';
    el('taskGoal').textContent =
      spec.unit + ' ' + (j.step + 1) + '/3 · ' + Math.round(distance(w.car, target)) + ' m' + hint;
    el('taskArrow').style.transform = 'rotate(' + (heading(w.car, target) - w.car.yaw) + 'rad)';
  }
  function tick(dt) {
    if (!w) return;
    const now = performance.now();
    if (now > toastUntil) el('roamToast').hidden = true;
    if (now > noteUntil) el('noteLine').hidden = true;
    const rest = el('rest');
    rest.hidden = !(w.pass && w.mode === 'walk' && Math.abs(w.car.z) < 3960);
    if (!rest.hidden) {
      const label = w.car.seated ? 'Stand · X' : restingSpot(w.car) ? 'Sit on bench · X' : 'Sit · X';
      if (rest.textContent !== label) rest.textContent = label;
    }
    if (dt) progress(dt);
    cast.update(w, dt);
    if (w.pass) town.tick();
    audio.update(w.car, dt);
    const target = w.contact;
    el('talk').hidden = !target;
    if (target && el('talk').dataset.person !== target.name) {
      el('talk').dataset.person = target.name;
      el('talk').textContent = 'Talk to ' + target.name + ' · F';
    }
  }
  function talk() {
    if (!w) return;
    if (w.contact?.person) town.talk(w.contact.person);
    else if (w.contact) show(w.contact.name);
    else show();
  }
  function reset() {
    if (!w) return;
    cancel();
    if (w.mode === 'walk') {
      Object.assign(w.car, w.network.spawn(w.car.x, w.car.z, w.car.yaw, w.left) || w.parked);
    }
    if (w.mode !== 'car') switchTo(w.mode, true);
  }
  el('missions').onclick = () => show();
  el('talk').onclick = talk;
  el('closeJobs').onclick = close;
  el('cancelTask').onclick = cancel;
  el('roamMore').onclick = () => {
    const open = more.hidden;
    close();
    more.hidden = !open;
    el('roamMore').setAttribute('aria-expanded', String(open));
  };
  el('roamSound').onclick = () => {
    soundOption(!settings.sound);
    soundLabel();
    audio.sync();
  };
  for (const b of dock.querySelectorAll('[data-mode]'))
    b.onclick = () => {
      if (switchTo(b.dataset.mode)) resume();
    };
  window.addEventListener('pointerdown', audio.unlock, true);
  window.addEventListener('keydown', audio.unlock, true);
  function honk() {
    if (!w || w.mode !== 'car') return;
    const time = w.uniforms.elapsed.value;
    if (time - (w.honk ?? -1) < 0.42) return;
    w.honk = time;
    w.idle = false;
    audio.horn();
  }
  el('horn').onclick = honk;
  el('rest').onclick = () => {
    if (!w?.pass || w.mode !== 'walk' || Math.abs(w.car.z) >= 3960) return;
    sit(w.car);
    w.idle = false;
  };
  function keydown(code) {
    if (code === 'KeyX' && w?.mode === 'walk') {
      el('rest').click();
      return true;
    }
    if (code === 'KeyJ') {
      honk();
      return true;
    }
    if (code === 'Escape' && (!panel.hidden || !more.hidden)) {
      close();
      return true;
    }
    if (code === 'KeyN') town.openMap();
    if (code === 'KeyF') talk();
    if (code === 'KeyM') show();
    if (/^Digit[1-4]$/.test(code) && switchTo(modes[+code[5] - 1])) resume();
    return false;
  }
  return { attach, detach, tick, keydown, reset, pause: audio.pause, close, town };
}
