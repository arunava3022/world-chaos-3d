import {
  respond,
  venues,
  byId,
  memory,
  loadLife,
  saveLife,
  inTown,
  greet,
  act,
  actions,
  consume,
  cityRoute,
  tones,
  palette,
} from './city-life.js';
import { distance, heading } from './roam.js';
const el = (id) => document.getElementById(id);
const pin = (v) => String(v.index + 1).padStart(2, '0');
function portrait(p, m) {
  const n = p.index,
    skin = tones[n % 4],
    hair = ['#54301e', '#261e29', '#3d2219', '#cb8145'][n % 4];
  const hurt = ['Hurt', 'Concerned'].includes(m.mood),
    happy = ['Delighted', 'Grateful', 'Relieved', 'Cheerful'].includes(m.mood);
  const mouth = hurt ? 'M40 68 Q50 59 60 68' : happy ? 'M38 61 Q50 77 62 61Z' : 'M41 64 Q50 68 59 64';
  return `<svg viewBox="0 0 100 100" width="88" height="88" aria-hidden="true">
 <circle cx="50" cy="50" r="50" fill="${p.color || '#285a79'}"/>
 <path fill="${hair}" d="M18 77V37Q21 6 49 7Q82 6 82 42V78Z"/>
 <path fill="${palette[n % 6]}" d="M13 100Q17 76 50 76T87 100Z"/>
 <g fill="${skin}"><rect x="40" y="66" width="20" height="19" rx="8"/><ellipse cx="50" cy="48" rx="27" ry="30"/><circle cx="23" cy="51" r="5"/><circle cx="77" cy="51" r="5"/></g>
 <path fill="${hair}" d="${n % 2 ? 'M23 40Q19 10 54 12Q79 12 78 40L70 28Q43 38 23 27Z' : 'M20 46Q15 12 48 9Q79 7 80 42Q63 38 58 24Q44 40 20 46Z'}"/>
 <g stroke="#341c21" stroke-linecap="round" stroke-width="3" fill="none">
 <path d="${hurt ? 'M31 42L42 37M58 37L69 42' : 'M31 40Q37 37 42 40M58 40Q63 37 69 40'}"/>
 <path d="${mouth}" fill="${happy ? '#fff9ec' : 'none'}" stroke-width="2"/></g>
 <g fill="#211625" class="cityEyes"><ellipse cx="37" cy="48" rx="3.1" ry="4"/><ellipse cx="63" cy="48" rx="3.1" ry="4"/></g>
 <path d="M50 50L47 57H52" stroke="#773c2f" fill="none" stroke-width="1.5"/></svg>`;
}
function atlas(w, selected) {
  let shapes = '';
  const line = cityRoute(w.car, selected)
    .map((q) => q.x + ',' + (q.z + 4280))
    .join(' ');
  for (const b of w.blocks.get('pass').buildings) {
    if (b.ring[0].z > -4050 || b.height < 4) continue;
    shapes +=
      '<polygon points="' + b.ring.map((q) => q.x + ',' + (q.z + 4280)).join(' ') + '" fill="#304c5d"/>';
  }
  for (const x of [-112, 0, 112])
    shapes += '<path d="M' + x + ' -200v400" stroke="' + (x ? '#517384' : '#d99456') + '" stroke-width="6"/>';
  for (const j of [-168, -56, 56, 168])
    shapes += '<path d="M-220 ' + j + 'h440" stroke="#517384" stroke-width="6"/>';
  const markers = venues
    .map(
      (v) =>
        `<button data-pin="${v.id}" title="${v.name}" aria-label="${v.name}" aria-pressed="${selected === v}" style="left:${50 + (v.road + v.dir * 24) / 4.4}%;top:${50 + (v.z + 4280) / 4}%">${pin(v)}</button>`,
    )
    .join('');
  const { x, z } = w.car;
  return `<div class="townAtlas"><svg viewBox="-220 -200 440 400">${shapes}
 <polyline points="${line}" fill="none" stroke="#6bffd3" stroke-linejoin="round" stroke-width="4"/>
 <circle cx="${x}" cy="${z + 4280}" r="7" fill="#ff8d48" stroke="white" stroke-width="3"/>
 <g font-family="Space" font-weight="bold" font-size="11" fill="#b3d4dc">
 <text x="-212" y="-63">CENTRAL SQ</text><text x="-212" y="49">MARKET ST</text>
 <text x="-212" y="161">PARK ST</text><text x="188" y="-178">N ↑</text>
 </g></svg>${markers}</div>`;
}
export function radar(w, c, zoom) {
  if (!inTown(w.car)) return;
  const v = w.destination;
  if (v) {
    const path = cityRoute(w.car, v);
    c.beginPath();
    for (const q of path) c.lineTo(q.x, q.z);
    c.strokeStyle = '#74ffe2';
    c.lineWidth = 4 / zoom;
    c.stroke();
  }
  for (const q of venues) {
    if (distance(q, w.car) > 220) continue;
    c.save();
    c.translate(q.x, q.z);
    c.rotate(w.car.yaw);
    c.scale(1 / zoom, 1 / zoom);
    c.beginPath();
    c.arc(0, 0, v === q ? 13 : 9.6, 0, Math.PI * 2);
    c.fillStyle = q === v ? '#8bffe2' : '#f6eed5';
    c.fill();
    c.textAlign = 'center';
    c.fillStyle = '#122b36';
    c.font = 'bold 12px Space';
    c.fillText(q.index + 1, 0, 4);
    c.restore();
  }
}
export function cityUI({ switchTo, cancel, close, resume }) {
  const dialog = el('cityDialog'),
    guide = el('cityGuide'),
    route = el('cityRoute');
  let w,
    model,
    s = loadLife(),
    selected = venues[0],
    actor,
    message = '';
  function select(v) {
    w.destination = v;
    w.mini = null;
  }
  function attach(world, vehicle) {
    w = world;
    model = vehicle;
    if (s.parcel) select(byId[s.parcel]);
    if (s.paint !== null) model.repaint(s.paint);
  }
  function detach() {
    if (dialog.open) dialog.close();
    guide.hidden = route.hidden = true;
    w = null;
    actor = null;
  }
  function begin() {
    close();
    w.car.speed = 0;
    w.car.steer = 0;
    w.idle = false;
    if (!dialog.open) dialog.showModal();
  }
  function finish() {
    if (dialog.open) dialog.close();
    if (w) {
      w.chat = null;
      w.idle = false;
    }
  }
  dialog.onclose = () => {
    if (!dialog.open) {
      if (w) w.chat = null;
      actor = null;
    }
  };
  function page(title, sub, body) {
    dialog.scrollTop = 0;
    dialog.innerHTML = `<header><div><small>${sub}</small><h2>${title}</h2></div><button id="townClose" aria-label="Close">×</button></header>
   <nav><button id="directory">City map</button><button id="inventory">Bag · ${Object.values(s.bag).reduce((a, b) => a + b, 0)}</button><b>${s.cash} cr</b></nav>
   <div class="townStats"><span>Energy ${s.energy}</span><span>Joy ${s.joy}</span><span>Savings ${s.bank}</span></div>${body}`;
    el('townClose').onclick = finish;
    el('directory').onclick = openMap;
    el('inventory').onclick = () => bag();
  }
  function openMap() {
    if (!w || !inTown(w.car)) return;
    begin();
    w.chat = null;
    selected = w.destination || selected;
    const rows = venues
      .map(
        (v) =>
          `<button data-shop="${v.id}"><span style="background:${v.color}">${pin(v)}</span><div><strong>${v.name}</strong><small>${v.type} · ${v.owner}</small></div><em>${Math.round(distance(w.car, v))} m</em></button>`,
      )
      .join('');
    page(
      'Northgate',
      'CITY GUIDE   /   16 PLACES',
      `<div class="townGrid"><section><div id="atlas"></div>
    <div id="townChoice"></div></section><div id="townList">${rows}</div></div>`,
    );
    function pick(v, scroll) {
      selected = v;
      el('atlas').innerHTML = atlas(w, v);
      el('townChoice').innerHTML =
        `<strong>${v.name}</strong> · ${v.type}<div><button id="trackStore">Set route</button><button id="visitStore">Visit on foot →</button></div>`;
      dialog
        .querySelectorAll('[data-pin]')
        .forEach((b) => (b.onclick = () => pick(byId[b.dataset.pin], true)));
      dialog.querySelectorAll('[data-shop]').forEach((b) => {
        b.setAttribute('aria-pressed', b.dataset.shop === v.id);
        if (scroll && b.dataset.shop === v.id)
          el('townList').scrollTop = b.offsetTop - el('townList').offsetTop;
      });
      el('trackStore').onclick = () => {
        select(v);
        finish();
        resume();
      };
      el('visitStore').onclick = () => {
        finish();
        cancel();
        switchTo('walk', true);
        const car = w.network.spawn(v.road, v.z, Math.PI, false);
        w.parked = { ...car, y: 0, pitch: 0 };
        model.park(w.scene, w.parked);
        Object.assign(w.car, {
          x: v.road + v.dir * 10.3,
          z: v.z,
          yaw: (v.dir * Math.PI) / 2,
          speed: 0,
          steer: 0,
          y: 0,
        });
        w.center = null;
        w.contact = null;
        w.idle = false;
        select(v);
        resume();
      };
    }
    dialog.querySelectorAll('[data-shop]').forEach((b) => (b.onclick = () => pick(byId[b.dataset.shop])));
    pick(selected, true);
  }
  function bag(line = '') {
    const rows = Object.entries(s.bag)
      .map(
        ([k, count]) =>
          `<button class="townAction" data-item="${encodeURIComponent(k)}">${k} × ${count}<b>Use / info</b></button>`,
      )
      .join('');
    page(
      'Your bag',
      'NORTHGATE  /  BELONGINGS',
      `<p class="townMsg">${line || 'Select food to eat it. You can offer flowers or a clay cup while talking.'}</p>
   <div class="townActions">${rows || 'Your bag is empty.'}</div>
   <p class="townMsg">${s.fitness} gym sessions · ${s.finished} deliveries${s.parcel ? ' · Parcel for ' + byId[s.parcel].name : ''}</p>
   ${actor ? '<button id="backChat">Return to conversation</button>' : ''}`,
    );
    if (actor) el('backChat').onclick = conversation;
    dialog.querySelectorAll('[data-item]').forEach(
      (b) =>
        (b.onclick = () => {
          const msg = consume(s, decodeURIComponent(b.dataset.item));
          saveLife(s);
          bag(msg);
        }),
    );
  }
  function conversation() {
    const p = actor,
      m = memory(s, p);
    w.chat = p.id;
    const options = actions(s, p);
    const render = (a) =>
      `<button class="townAction" data-act="${a.id}"><span>${a.label}</span><b>${a.info}${a.cost ? '  ' + a.cost + ' cr' : ''}</b></button>`;
    const social = ['listen', 'sorry', 'catch', 'tip', 'rude', 'gift'];
    const sales = options
      .filter((a) => !social.includes(a.id))
      .map(render)
      .join('');
    page(
      p.name,
      'NORTHGATE  /  ' + (p.type || 'NEIGHBOUR').toUpperCase(),
      `
    <div class="speaker">${portrait(p, m)}<div><strong>${p.owner || p.name}</strong><small>${m.mood} · ${m.bond >= 2 ? 'Friend' : m.visits > 1 ? 'Familiar face' : 'First meeting'}</small><p aria-live="polite">${message}</p></div></div>
    ${sales ? '<div class="townActions">' + sales + '</div>' : ''}
    <form id="townSay"><input id="townText" autocomplete="off" maxlength="100" aria-label="Message" placeholder="Ask about their day, places, food or work"><button>Send</button></form>
    <small class="answerLabel">YOUR REPLY</small>
    <div class="townActions answers">${options
      .filter((a) => social.includes(a.id))
      .map(render)
      .join('')}</div>`,
    );
    el('townSay').onsubmit = (e) => {
      e.preventDefault();
      const text = el('townText').value.trim();
      if (!text) return;
      message = respond(s, p, text, w.uniforms.dusk.value);
      saveLife(s);
      conversation();
      el('townText').focus({ preventScroll: true });
    };
    dialog.querySelectorAll('[data-act]').forEach(
      (b) =>
        (b.onclick = () => {
          const id = b.dataset.act;
          message = act(s, p, id);
          if (id.startsWith('paint:') && s.paint !== null) model.repaint(s.paint);
          if ((id === 'track' || id === 'post') && s.parcel) select(byId[s.parcel]);
          if (id === 'deliver') select(null);
          saveLife(s);
          conversation();
        }),
    );
  }
  function talk(person) {
    begin();
    actor = person;
    message = greet(s, actor);
    if (actor === w.destination && !s.parcel) select(null);
    saveLife(s);
    conversation();
  }
  function tick() {
    if (!w) return;
    guide.hidden = !inTown(w.car);
    w.pass.people(w, s);
    const v = w.destination;
    route.hidden = guide.hidden || !v;
    if (!route.hidden) {
      const path = cityRoute(w.car, v);
      const q = path.find((q) => distance(q, w.car) > 6) || path.at(-1);
      const d = distance(w.car, v);
      el('cityArrow').textContent = d < 7 ? '✓' : '↑';
      el('cityArrow').style.transform = 'rotate(' + (d < 7 ? 0 : heading(w.car, q) - w.car.yaw) + 'rad)';
      el('cityGoal').textContent = v.name + ' · ' + (d < 7 ? 'Talk · F' : Math.round(d) + ' m');
    }
  }
  guide.onclick = openMap;
  el('cityClear').onclick = () => select(null);
  return {
    attach,
    detach,
    tick,
    talk,
    openMap,
    clearPaint() {
      s.paint = null;
      saveLife(s);
    },
  };
}
