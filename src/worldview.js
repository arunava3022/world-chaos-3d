import { frame } from './imagery.js';
import { $ } from './ui.js';

export const collections = {
  viirs: ['VIIRS_NOAA20_CorrectedReflectance_TrueColor', 9, '2018-01-05'],
  aqua: ['MODIS_Aqua_CorrectedReflectance_TrueColor', 9, '2002-07-03'],
  night: ['VIIRS_CityLights_2012', 8],
  marble: ['BlueMarble_ShadedRelief_Bathymetry', 8],
};
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const wrap = (n) => n - Math.floor(n);
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
export function nasaTile(layer, date, zoom, x, y) {
  const [id, max, start] = collections[layer];
  const day = start ? date + '/' : '';
  const n = 2 ** zoom;
  if (zoom > max || zoom < 0 || y < 0 || y >= n) return null;
  return (
    'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/' +
    id +
    '/default/' +
    day +
    'GoogleMapsCompatible_Level' +
    max +
    '/' +
    zoom +
    '/' +
    y +
    '/' +
    (((x % n) + n) % n) +
    '.jpeg'
  );
}
export function earthLink([lon, lat], range = 14) {
  return (
    'https://earth.google.com/web/@' +
    lat.toFixed(6) +
    ',' +
    lon.toFixed(6) +
    ',0a,' +
    Math.round(Math.max(0.4, range) * 1000) +
    'd,35y,0h,50t,0r'
  );
}

// GIBS supplies full 256-pixel Web Mercator tiles. Keep this map independent
// of the scene's lighting so the colors and cloud cover come from NASA.
export function setupWorldview(visit) {
  const dialog = $('#worldview'),
    map = $('#observations'),
    date = $('#obsDate'),
    layer = $('#obsLayer');
  const origin = frame(0, 0);
  const points = new Map(),
    tiles = new Map();
  let u,
    v,
    z = 7,
    redrawTimer;
  const center = () => origin.coords((u - 0.5) * origin.span, (v - 0.5) * origin.span);
  const unit = () => 256 * 2 ** z;
  const step = 86400000;
  date.max = iso(Date.now());
  date.value = iso(Date.now() - step * 3);
  function status() {
    const all = Array.from(tiles.values());
    const missing = all.filter((img) => img.dataset.state === 'missing').length;
    $('#obsStatus').textContent = all.some((img) => !img.dataset.state)
      ? 'Loading NASA tiles'
      : missing === all.length
        ? 'No imagery received. Try another date or layer.'
        : missing
          ? 'Partial coverage'
          : '';
  }
  function draw() {
    if (!dialog.open) return;
    const [id, max, start] = collections[layer.value];
    $('#obsTime').hidden = !start;
    if (start) {
      date.min = start;
      if (!date.value || date.value > date.max) date.value = date.max;
      if (date.value < start) date.value = start;
      $('#obsPrevious').disabled = date.value === start;
      $('#obsNext').disabled = date.value === date.max;
    }
    z = clamp(z, 1, max);
    $('#obsIn').disabled = z === max;
    $('#obsOut').disabled = z === 1;
    const w = map.clientWidth,
      h = map.clientHeight;
    u = wrap(u);
    v = clamp(v, 0.0017, 0.9983);
    const size = unit(),
      left = Math.round(u * size - w / 2),
      top = Math.round(v * size - h / 2);
    const visible = new Set();
    for (let j = Math.floor(top / 256); j <= Math.floor((top + h - 1) / 256); j++) {
      for (let i = Math.floor(left / 256); i <= Math.floor((left + w - 1) / 256); i++) {
        const src = nasaTile(layer.value, date.value, z, i, j);
        if (!src) continue;
        const key = src + '@' + i;
        visible.add(key);
        let img = tiles.get(key);
        if (!img) {
          img = new Image(256, 256);
          img.draggable = false;
          img.alt = '';
          img.onload = () => {
            img.dataset.state = 'ready';
            status();
          };
          img.onerror = () => {
            img.dataset.state = 'missing';
            status();
          };
          img.src = src;
          tiles.set(key, img);
          map.append(img);
        }
        img.style.transform = 'translate(' + (i * 256 - left) + 'px,' + (j * 256 - top) + 'px)';
      }
    }
    for (const [key, img] of tiles)
      if (!visible.has(key)) {
        img.remove();
        tiles.delete(key);
      }
    status();
    const [lon, lat] = center();
    $('#obsPoint').textContent = lat.toFixed(4) + '°, ' + lon.toFixed(4) + '°';
    $('#obsEarth').href = earthLink([lon, lat], (Math.cos((lat * Math.PI) / 180) * 40075 * h) / size);
    const span = Math.min(180, (180 * w) / size);
    const rectHeight = Math.min(90, ((span * h) / w) * Math.cos((lat * Math.PI) / 180));
    const box = [lon - span, Math.max(-90, lat - rectHeight), lon + span, Math.min(90, lat + rectHeight)];
    $('#obsLink').href =
      'https://worldview.earthdata.nasa.gov/?v=' +
      box.map((n) => n.toFixed(4)).join(',') +
      '&l=' +
      id +
      (start ? '&t=' + date.value : '');
  }
  function zoom(d, x = map.clientWidth / 2, y = map.clientHeight / 2) {
    const prev = unit();
    z = clamp(z + d, 1, collections[layer.value][1]);
    u += (x - map.clientWidth / 2) * (1 / prev - 1 / unit());
    v += (y - map.clientHeight / 2) * (1 / prev - 1 / unit());
    draw();
  }
  map.onwheel = (e) => {
    e.preventDefault();
    zoom(-Math.sign(e.deltaY), e.clientX, e.clientY);
  };
  map.ondblclick = (e) => zoom(1, e.clientX, e.clientY);
  let pinch = 0;
  const distance = () => {
    const [a, b] = points.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  map.onpointerdown = (e) => {
    map.setPointerCapture(e.pointerId);
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (points.size === 2) pinch = distance();
  };
  map.onpointermove = (e) => {
    const pt = points.get(e.pointerId);
    if (!pt) return;
    const dx = e.clientX - pt.x,
      dy = e.clientY - pt.y;
    pt.x = e.clientX;
    pt.y = e.clientY;
    if (points.size > 1) {
      const len = distance();
      if (len > pinch * 1.41 || len < pinch * 0.71) {
        zoom(len > pinch ? 1 : -1);
        pinch = len;
      }
    } else {
      u -= dx / unit();
      v -= dy / unit();
      if (!redrawTimer)
        redrawTimer = setTimeout(() => {
          redrawTimer = null;
          draw();
        }, 16);
    }
  };
  map.onlostpointercapture = (e) => points.delete(e.pointerId);
  $('#obsIn').onclick = () => zoom(1);
  $('#obsOut').onclick = () => zoom(-1);
  $('#obsPrevious').onclick = () => {
    date.value = iso(date.valueAsNumber - step);
    draw();
  };
  $('#obsNext').onclick = () => {
    date.value = iso(date.valueAsNumber + step);
    draw();
  };
  date.onchange = layer.onchange = draw;
  $('#obsClose').onclick = () => dialog.close();
  $('#obsDive').onclick = () => {
    const [lon, lat] = center();
    dialog.close();
    visit({ lat, lon });
  };
  dialog.onclose = () => {
    points.clear();
    tiles.clear();
    map.replaceChildren();
  };
  window.addEventListener('resize', draw);
  return ([lon, lat]) => {
    const f = frame(lon, lat);
    u = f.u;
    v = f.v;
    z = 7;
    dialog.showModal();
    draw();
  };
}
