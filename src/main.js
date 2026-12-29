import { motor } from './motor.js';
import { recovery } from './recovery.js';
import { rivers, riverId, requestedRiver } from './river-view.js';
import { installUpgrade } from './portable.js';
import { earthLink, setupWorldview } from './worldview.js';
import { Landscape as Survey } from './landscape.js';
import { expedition } from './expedition.js';
import { tours } from './imagery.js';
import { anchored } from './terrain-features.js';
import { places } from './places.js';
import { Geography, loadGeology, ll, title, angles } from './geography.js';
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

const backup=recovery();
const params=new URLSearchParams(location.search);
async function init() {
  if(params.get('map')==='1'){
    backup.show('Satellite map · Drag to pan');
    return;
  }
  if(requestedRiver())$('#quickMap').href='?map=1&river='+riverId(requestedRiver());
  initIcons();
  installUpgrade();
  let firstAction;
  function queue(e) {
    const button = e.target.closest('button');
    if(button?.closest('#mapBackup'))return;
    if (!button) return;
    firstAction = button;
    $('#loadMessage').textContent = 'Preparing world';
  }
  document.addEventListener('click', queue);
  const canvas = $('#planet'),
    dialog = $('#modal');
  const settings = { quality: 'medium', resolution: 'auto', sound: true, clouds: true, spin: true };
  try {
    Object.assign(settings, JSON.parse(localStorage.getItem('world-chaos/options')));
  } catch {}
  // Safe launch and graphics recovery are session overrides. Never store
  // them over the user's quality preference when toggling sound, etc.
  const preferences = {...settings};
  if(params.get('safe')==='1') settings.resolution='auto';
  const scene = new T.Scene();
  const renderer = new T.WebGLRenderer({
    canvas,
    // UHD already uses a large drawing buffer. Avoid a second multisampled
    // color/depth allocation, especially on integrated graphics.
    antialias: false,
    alpha: true,
    powerPreference: 'high-performance',
  });
  let activeMap=()=>null;
  let failed=false;
  const recover=message=>{
    if(failed)return;
    failed=true;
    backup.show(message,activeMap());
  };
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    recover('3D interrupted · Satellite map');
  });
  renderer.debug.onShaderError=(gl,program)=>{
    console.error(gl.getProgramInfoLog(program));
    recover('3D unavailable · Satellite map');
  };
  $('#loadMessage').textContent='Reading Earth data…';
  const [planet, data] = await Promise.all([createPlanet(scene), loadGeology()]);
  const history = new WorldHistory(planet);
  const view = new View(planet, renderer);
  if(params.get('safe')==='1') view.performance.reduce();
  const root = planet.root;
  const geography = new Geography(planet, data);
  let world;
  const air = new Survey(geography, renderer, (message, busy, failed) => {
    $('#survey').classList.toggle('waiting', !!busy || !!failed);
    $('#mapStatus').textContent = failed
      ? 'Map unavailable here · Try Simulation or search for Midtown'
      : message;
    $('#mapStatus').classList.toggle('busy', busy);
  });
  const destination = (t) => ({ ...anchored(geography, t), tour: t, original: [t[2], t[3]] });
  const worldview = setupWorldview((pos) => {
    const preset = tours.find((t) => Math.abs(t[2] - pos.lon) < 0.0001 && Math.abs(t[3] - pos.lat) < 0.0001);
    launch(preset ? destination(preset) : { ...geography.fromOriginal(pos), original: [pos.lon, pos.lat] });
  });
  const drive = expedition(air, geography, renderer, settings, launch);
  const car=motor(renderer,settings,()=>drive.start(),([lon,lat])=>{
    launch({...geography.fromOriginal({lon,lat}),original:[lon,lat]});
  },value=>option('sound',value));
  function localDrive(){
    // The terrain approach camera starts 38 km away from its destination.
    // Drive at the chosen landing site, on its original map coordinates.
    car.start(angles(geography.origin(world.site,world.site.ids[0]??-1)));
  }
  $('#worldDrive').onclick=()=>car.start(air.f.coords(air.x,air.z));
  activeMap=()=>drive.map||(air.active?air:null);
  canvas.addEventListener('webglcontextrestored',()=>{
    // Three.js rebuilds its GL state before this handler. Re-upload buffers
    // with a smaller footprint and keep the live editor and camera intact.
    settings.resolution='auto';view.performance.reduce();
    view.resize(settings);
    if(activeMap())activeMap().rebuild=true;
    failed=false;
    backup.hide();
    toast('3D restored · Reduced graphics');
  });
  const picker=$('#riverMenu');
  for(const t of rivers)picker.add(new Option(t[0],riverId(t)));
  const riverSite=t=>({...destination(t),ids:[t[1]]});
  picker.onchange=()=>{
    const river=rivers.find(t=>riverId(t)===picker.value);
    if(river)launch(riverSite(river));
    picker.blur();
  };
  let trip = 0,
    panMode = false,
    lastRead = 0;
  function launch(site) {
    if (Math.abs(site.original?.[1] ?? angles(geography.origin(site, site.ids[0] ?? -1))[1]) > 85) {
      mode('explore');
      sites = [site, ...geography.destinations(selected)];
      siteIndex = 0;
      groundStart();
      toast('Polar region · Using simulated terrain beyond the aerial map');
      return;
    }
    if (document.pointerLockElement) document.exitPointerLock();
    finish();
    pointers.clear();
    view.setMode('explore');
    if (picking) pin();
    document.body.dataset.mode = 'survey';
    descending = ground = false;
    syncLanding();
    air.spin = false;
    btn('motion').setAttribute('aria-pressed', false);
    $('#toast').classList.remove('show');
    canvas.style.cursor = 'grab';
    if (tours.includes(site.tour)) trip = tours.indexOf(site.tour);
    picker.value=rivers.includes(site.tour)?riverId(site.tour):'';
    const names = site.ids.map((i) => geography.originName(site, i)).join(' × ');
    $('#pointName').textContent =
      site.type === 'Map coordinates' || site.type === 'Landing pin' || site.type === 'Wilderness'
        ? names || 'Open ocean'
        : site.type;
    air.province = site.tour?.[7] || (site.ids.length > 1 ? names : 'Aerial explorer');
    $('#positionText').textContent = '';
    const done = air.begin(site, settings.quality).catch((error) => {
      console.error(error);
      air.status('Unable to load terrain', false, true);
    });
    numbers();
    return done;
  }
  let creditKey;
  function credits() {
    const key = [air.provider, !!air.border, air.u.urban.value, air.usesEO].join('/');
    if (key === creditKey) return;
    creditKey = key;
    $('#mapCredits').innerHTML =
      (air.provider === 'ch' ? '© swisstopo · ' : air.provider === 'us' ? 'USGS · ' : '') +
      (air.u.urban.value
        ? 'NYC Open Data'
        : (air.provider === 'eo' || air.border || air.usesEO
            ? '<a href="https://tiles.maps.eox.at/" target="_blank" rel="noopener">EOX · Sentinel-2</a> · '
            : '') + 'Mapzen');
  }
  function numbers() {
    credits();
    const inside = !!air.panorama;
    $('#survey').classList.toggle('inside', inside);
    const photo = btn('panorama');
    photo.hidden = !air.groundImage;
    const text = inside ? 'Back to 3D' : 'AI ground view';
    if (photo.textContent !== text) photo.textContent = text;
    $('#province').textContent = inside ? 'AI panorama' : air.province;
    if (inside) {
      $('#positionText').textContent = 'Drag to look around · Scroll or pinch to zoom';
      return;
    }
    const [lon, lat] = air.f.coords(air.x, air.z);
    $('#googleEarth').href = earthLink([lon, lat], air.range);
    const range = air.range < 1 ? Math.round(air.range * 1000) + ' m' : air.range.toFixed(1) + ' km';
    $('#positionText').textContent =
      Math.abs(lat).toFixed(4) +
      '° ' +
      (lat >= 0 ? 'N' : 'S') +
      '  ' +
      Math.abs(lon).toFixed(4) +
      '° ' +
      (lon >= 0 ? 'E' : 'W') +
      '   /   ' +
      range;
    $('#needle').style.transform = 'rotate(' + -air.yaw + 'rad)';
    const plan = air.pitch < 0.08;
    btn('plan').textContent = plan ? '3D' : '2D';
    btn('plan').title = plan ? 'Tilt into 3D' : 'Top-down map';
  }
  function fromAir() {
    const loc = air.location();
    mode('explore');
    descending = false;
    view.flight = 1;
    view.travel.identity();
    view.tilt = 0;
    view.height = view.targetHeight = 0.08;
    aimAt(loc.point);
    root.quaternion.copy(view.focusTarget);
    view.focusTarget = null;
    syncLanding();
  }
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
    $('#trips').hidden = false;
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
    world ??= new Wilderness(geography, renderer);
    world.begin(sites[siteIndex], settings.quality);
    $('#dive').style.opacity = 0;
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
      sites=[{point:p,ids,type:ids.length>1?'Collision':'Landing pin'},...geography.destinations(selected)];
      siteIndex=0;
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
    if (air.active) {
      if (!air.panorama && factor < 1 && air.target >= Math.min(34, air.f.span / 1000) - 0.01) {
        fromAir();
        return;
      }
      air.scale(factor);
      return;
    }
    if (view.flying && !ground && !descending && view.targetHeight <= 0.032 && factor > 1) {
      orbit();
      return;
    }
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
  $('#pixels').onchange=e=>{option('resolution',e.target.value);e.target.blur();};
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
    if (air.active) air.close();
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
      view.targetHeight = 0.011;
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
      preferences[key] = value;
      localStorage.setItem('world-chaos/options', JSON.stringify(preferences));
    } catch {}
    if (key === 'quality'||key==='resolution') {
      view.performance.reset();
      view.resize(settings);
    }
    reflect();
  }
  const actions = {
    aerial: () => launch(destination(tours[trip])),
    highway: () => car.start(),
    localDrive,
    simulate: () => {
      mode('explore');
      groundStart();
    },
    tourNext: () => launch(destination(tours[(trip + 1) % tours.length])),
    worldview: () => worldview(air.f.coords(air.x, air.z)),
    streets: (b) => {
      air.streets = !air.streets;
      b.setAttribute('aria-pressed', air.streets);
      $('#osm').hidden = !air.streets;
      if (air.streets) air.requestRoutes();
      else air.clearRoutes();
    },
    panorama: () => {
      air.toggleGround();
      numbers();
    },
    motion: (b) => {
      air.spin = !air.spin;
      b.setAttribute('aria-pressed', air.spin);
    },
    dragMode: (b) => {
      panMode = !panMode;
      b.setAttribute('aria-pressed', panMode);
      toast(panMode ? 'Drag to pan' : 'Drag to rotate');
    },
    north: () => {
      air.yaw = 0;
      air.spin = false;
      btn('motion').setAttribute('aria-pressed', false);
    },
    plan: () => {
      air.pitch = air.pitch < 0.08 ? 1.08 : 0.001;
      numbers();
    },
    airIn: () => scale(1.52),
    airOut: () => scale(1 / 1.52),
    airSite: () => launch(world.site),
    planetView: fromAir,
    sandbox: () => {
      const site = air.location();
      mode('explore');
      sites = [site, ...geography.destinations(selected)];
      siteIndex = 0;
      groundStart();
    },
    tips: () =>
      modal(
        'Explore Earth',
        `
      <p>Drag to circle and tilt. Scroll, pinch or use + and − to zoom. Choose the four arrows to pan, or use WASD. Right-drag always pans. In 2D, drag to pan.</p>
      <p><strong>Open world</strong> starts in Solara Bay. Use the place menu for mapped streets. Use 1–4 for car, walking, boat or flight. W and S control speed, A and D turn, E and Q change altitude, C switches views, R resets and Space pauses. Press F to talk to a local or M for all activities. H toggles the controls. The ••• menu includes the Highway tour around Earth.</p>
      <p>Use Rivers to fly to a waterway. At a plate collision the game computes drainage on the new mountain slopes. Elsewhere, mapped water follows OpenStreetMap geometry. Select Local weather for model estimates from Open-Meteo. Snowstorm simulates winter conditions. The road follows the original planet even after edits.</p>
      <p><strong>NASA Worldview</strong> shows daily true-color imagery from NASA GIBS, plus Blue Marble and 2012 city lights. Drag the satellite map and choose Explore in 3D to visit the center. Google Earth opens the original location in a separate tab.</p>
      <p><strong>Roads</strong> overlays mapped streets, bridges, dashed tunnels, rivers and place names. Choose 2D for an overhead map. In a collision zone the roads refer to the first source continent.</p>
      <p>Search Earth accepts city names, landmarks, decimal coordinates and full Google Maps, Google Earth and NASA Worldview links with coordinates. Satellite and aerial coverage varies. The Matterhorn and Midtown views include local map data and an AI ground view. Each panorama is an imagined scene from one fixed viewpoint.</p>
      <p><strong>Orbit</strong> returns to the globe. Aim the crosshair and press Dive. <strong>World editor</strong> lets you move continents. <strong>Simulation</strong> opens the generated scenery with wildlife, volcanoes and roads.</p>
    `,
      ),
    sources: () =>
      modal(
        'Map data',
        `
      <p>Swiss aerial imagery © <a href="https://www.swisstopo.admin.ch/" target="_blank" rel="noopener">swisstopo</a>. USGS The National Map, USGS Imagery Only. Building outlines and roof heights from <a href="https://data.cityofnewyork.us/d/5zhs-2jue" target="_blank" rel="noopener">NYC Open Data</a>. Facades and roof details are generated.</p>
      <p><a href="https://tiles.maps.eox.at/" target="_blank" rel="noopener">EOX::Maps</a> · EOxCloudless by EOX IT Services GmbH. Contains modified Copernicus Sentinel data 2016, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Imagery is shaded and projected onto terrain.</p>
      <p>Elevation from <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain Tiles and contributors</a>. Collision terrain is fictional. Coordinates show original locations. Tile providers receive requests for viewed areas.</p>
      <p>Water geometry © OpenStreetMap contributors via VersaTiles. Current conditions from <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> under CC BY 4.0. Weather and terrain requests include the viewed area. Water movement, precipitation and snow cover are rendered approximations.</p>
      <p>Satellite map imagery provided by NASA’s Global Imagery Browse Services (GIBS), part of NASA EOSDIS. Cloud cover, missing swaths and processing delays can affect daily imagery.</p>
      <p>Roads, waterways and map labels © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> under ODbL, via <a href="https://versatiles.org/" target="_blank" rel="noopener">VersaTiles</a>.</p><p>City search uses Natural Earth populated places. Ground panoramas are AI-generated interpretations of the Matterhorn and Midtown.</p><details><summary>Elevation credits</summary><p>* ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and   funded under National Science Foundation awards 1043681, 1559691, and 1542736; * Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017; * Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM)   Österreich; * Canada terrain data contains information licensed under the Open Government   Licence – Canada; * Europe terrain data produced using Copernicus data and information funded by the   European Union - EU-DEM layers; * Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration * Mexico terrain data source: INEGI, Continental relief, 2016; * New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New   Zealand and the New Zealand Government (All rights reserved); * Norway terrain data © Kartverket; * United Kingdom terrain data © Environment Agency copyright and/or database right   2015. All rights reserved; * United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data   courtesy of the U.S. Geological Survey.</p></details>`,
      ),
    places: () =>
      places(geography, (site, focus) => {
        if (focus === 'aerial') {
          launch(site);
          return;
        }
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
      option(key, key === 'quality' || key === 'resolution' ? value : value === 'true');
      settingsPanel(settings);
    } else actions[b.dataset.action]?.(b);
    if (settings.sound) clickSound();
    if (dialog.open || $('#worldview').open) view.keys.clear();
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
    if (air.active) {
      drag = { id, x, y, pan: !air.panorama && (e.button === 2 || panMode || air.pitch < 0.08), hit: -1 };
      canvas.style.cursor = 'grabbing';
      return;
    }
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
    if (air.active) {
      if (drag.pan) air.pan((-dx * air.range) / innerHeight, (-dy * air.range) / innerHeight);
      else air.rotate(dx, dy);
    } else if (view.flying) look(dx, dy);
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
    if (dialog.open || $('#worldview').open) return;
    const k = e.code;
    if (k === 'Escape' && !document.pointerLockElement && !e.repeat) {
      if (air.panorama) actions.panorama();
      else if (air.active) mode('menu');
      else if (picking) pin();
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
    try{render(now);}catch(error){
      console.error(error);
      recover('3D interrupted · Satellite map');
    }
    requestAnimationFrame(frame);
  }
  function render(now) {
    const dt = Math.min(0.65, Math.max(0, (now - last) * 0.001));
    last = now;
    if (!failed && !dialog.open && !$('#worldview').open && !document.hidden) {
      if ((!settings.resolution || settings.resolution === 'auto') &&
          !(air.active && !air.loaded) && !(drive.active && !drive.map.loaded) &&
          view.performance.sample(dt)) view.resize(settings);
      elapsed += dt;
      if(car.active){
        car.draw(Math.min(dt,.12));
        return;
      }
      // Enter and Dive stay on the player's transformed planet.
      if (descending && view.flight >= 1) groundStart();
      const delta=Math.min(dt,.18);
      if (!drive.active) drive.update(delta);
      if (drive.active) drive.drive(delta);
      else if (air.active) {
        air.draw(Math.min(dt, 0.18), view, settings);
        if (now - lastRead > 90) {
          numbers();
          lastRead = now;
        }
      } else if (ground) {
        world.fly(Math.min(0.22, dt), view, settings);
        refreshTrip();
        world.render();
        km.textContent = world.cam.position.y.toFixed(2);
        flare.style.opacity = 0;
      } else {
        view.update(descending ? Math.min(.12,dt) : dt, settings, !!drag);
        if (descending) $('#dive').style.opacity = .25 * T.MathUtils.smoothstep(view.flight, 0.68, 0.93);
        updateSite();
        planet.update(elapsed, dt, view.edit, view.flight, selected, hover, settings);
        const { x, y, r } = view.frame;
        const size = r * 0.93 + 'px';
        flare.style.width = flare.style.height = size;
        flare.style.left = x - r * 0.715 + 'px';
        flare.style.top = y - r * 0.699 + 'px';
        flare.style.opacity = Math.max(0, 1.08 - view.edit * 1.2 - view.flight);
        if (view.flying) {
          const height = Math.round((view.camera.position.length()-1) * 6371).toLocaleString('en-US');
          if (km.textContent !== height) km.textContent = height;
        }
        renderer.render(scene, view.camera);
      }
    }
  }
  reflect();
  document.removeEventListener('click', queue);
  const river=requestedRiver();
  // Keep the globe, editor and simulation independent of regional downloads.
  // A river link still goes straight to the requested camera.
  $('#loading').hidden = true;
  if (firstAction) firstAction.click();
  else if (river) launch(riverSite(river));
  else if (params.get('view')==='enter') actions.enter();
  else if (params.get('view')==='earth') actions.aerial();
  else if (['drive','open'].includes(params.get('view'))) car.start();
  else if (params.get('view')==='highway') drive.start();
  requestAnimationFrame(frame);
}
init().catch((error) => {
  console.error(error);
  backup.show('3D unavailable · Satellite map');
});
