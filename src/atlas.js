import { modal, $ } from './ui.js';
import { roadPoint, project, anchored } from './terrain-features.js';
import { parseLocation } from './coordinates.js';
import { title, angles, landmarks } from './geography.js';

// All navigation and colors come from the same height field as the 3D mesh.
export function openMap(world, visit) {
  const { region: r, site, pose: p, geo } = world;
  const links = (site.ids.length ? site.ids : [-1])
    .map((i) => {
      const [lon, lat] = angles(geo.origin(site, i));
      const url =
        'https://www.google.com/maps/@?api=1&map_action=map&center=' +
        lat.toFixed(5) +
        '%2C' +
        lon.toFixed(5) +
        '&zoom=9&basemap=satellite';
      return (
        '<a href="' +
        url +
        '" target="_blank" rel="noopener noreferrer">' +
        geo.originName(site, i) +
        ' ↗</a>'
      );
    })
    .join('');
  modal(
    'Terrain map',
    `
   <p class="regionTitle">${title(site)}</p>
   <canvas id="regionMap" width="520" height="400" aria-label="Relief map. Click to fly here"></canvas>
   <div class="mapTools"><button id="wider" aria-label="Zoom out">−</button><button id="recenter">Recenter</button><button id="closer" aria-label="Zoom in">+</button></div>
   <p class="mapLabel">Drag to pan or tap to travel. Gold roads turn white inside tunnels. The arrow shows your heading.</p>
   <p class="mapLabel">View the original ${site.banks ? 'shorelines' : 'landing coordinates'} on Google Maps</p>
   <div class="sources">${links}</div>
   <details id="find"><summary>Find a Google Maps location</summary>
    <p class="mapLabel">Paste latitude, longitude or a full Maps link with coordinates. We’ll follow the original land to its new position.</p>
    <form id="locate"><input aria-label="Original latitude and longitude or a Google Maps link" id="coords" spellcheck="false" autocomplete="off" required placeholder="46.577, 8.005"><button class="secondary" type="submit">Go</button></form>
    <p class="mapLabel" id="coordError" role="alert" hidden>Use decimal latitude and longitude. Short links have no coordinates.</p>
   </details>
   <div class="row"><button class="secondary" data-action="restart">Back to landing</button><button class="primary" data-action="close">Fly</button></div>`,
  );
  $('#modal').scrollTop = 0;
  $('#find').ontoggle = () => {
    if ($('#find')?.open) $('#locate').scrollIntoView({ block: 'nearest' });
  };
  $('#locate').onsubmit = (event) => {
    event.preventDefault();
    const pos = parseLocation($('#coords').value);
    if (!pos) {
      $('#coordError').hidden = false;
      $('#coordError').scrollIntoView({ block: 'nearest' });
      return;
    }
    $('#modal').close();
    visit(geo.fromOriginal(pos));
  };
  const canvas = $('#regionMap'),
    ctx = canvas.getContext('2d');
  const w = canvas.width,
    h = canvas.height;
  let cx = p.x,
    cz = p.z,
    zoom = 2,
    scale,
    ox,
    oz,
    drag;
  const points = [];
  const mask = world.u.riverMask.value.image;
  const maskData = mask.getContext('2d').getImageData(0, 0, mask.width, mask.height).data;
  function draw() {
    scale = (w * zoom) / r.size;
    cx = Math.max(r.x + w / (2 * scale), Math.min(r.x + r.size - w / (2 * scale), cx));
    cz = Math.max(r.z + h / (2 * scale), Math.min(r.z + r.size - h / (2 * scale), cz));
    ox = cx - w / (2 * scale);
    oz = cz - h / (2 * scale);
    const im = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = ox + i / scale,
          z = oz + j / scale,
          y = r.get(x, z);
        const k = Math.round((z - r.z) / r.step) * r.n + Math.round((x - r.x) / r.step);
        const a = Math.floor(((x - r.x) / r.size) * mask.width),
          b = Math.floor(((z - r.z) / r.size) * mask.width);
        const wet = maskData[(a + b * mask.width) * 4] > 0.2 * 255;
        const light = Math.max(0.45, Math.min(1.47, 1 + 0.4 * (y - r.get(x - 0.9, z - 0.9))));
        const col =
          y <= 0
            ? [10, 95 + 6 * y, 140 + 6 * y]
            : r.heat[k] > 0.85
              ? [255, 103, 37]
              : r.heat[k] > 0.31
                ? [72, 66, 67]
                : wet
                  ? [42, 169, 214]
                  : y > 7 || r.ice[k] > 0.76
                    ? [205, 221, 221]
                    : y > 4
                      ? [134, 128, 103]
                      : [86 + 26 * y, 134 + 4 * y, 77 + y];
        for (let n = 0; n < 3; n++) im.data[(i + w * j) * 4 + n] = col[n] * (y > 0 ? light : 1);
        im.data[(i + w * j) * 4 + 3] = 255;
      }
    ctx.putImageData(im, 0, 0);
    const X = (x) => (x - ox) * scale,
      Z = (z) => (z - oz) * scale;
    const path = (road, from, to, color, width) => {
      ctx.beginPath();
      for (let s = from; s <= to; s++) {
        const pt = roadPoint(road, s);
        ctx.lineTo(X(pt.x), Z(pt.z));
      }
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    for (const road of r.roads) {
      if (zoom >= 4)
        for (const street of road.branches) {
          ctx.beginPath();
          for (const pt of street.points) ctx.lineTo(X(pt.x), Z(pt.z));
          ctx.strokeStyle = '#fff1cd';
          ctx.lineWidth = zoom * 0.38;
          ctx.stroke();
          const width = zoom * 0.52;
          for (const home of street.homes) {
            ctx.fillStyle = '#835c41';
            ctx.fillRect(X(home.x) - width / 2, Z(home.z) - width / 2, width, width);
            ctx.fillStyle = '#d3c1a8';
            ctx.fillRect(X(home.x) - width / 2, Z(home.z) - width / 2, width, 0.33 * width);
          }
        }
      path(road, -32, 32, '#32260e', Math.max(5, zoom));
      path(road, -32, 32, '#ffca59', Math.max(3, zoom - 2));
      if (road.tunnel) path(road, -6, 6, 'white', 3);
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'white';
    ctx.beginPath();
    ctx.arc(X(0), Z(0), 7, 0, 2 * Math.PI);
    ctx.stroke();
    points.length = 0;
    ctx.font = 'bold 16px sans-serif';
    function label(pt, text, color, action) {
      if (!pt) return;
      const x = X(pt.x),
        z = Z(pt.z);
      if (x < 0 || z < 0 || x > w || z > h) return;
      const width = ctx.measureText(text).width + 14;
      const left = Math.min(w - width - 2, Math.max(2, x - width / 2));
      let top = z > 40 ? z - 36 : z + 11;
      for (const prev of points)
        if (Math.abs(top - prev.top) < 26 && left < prev.left + prev.width && left + width > prev.left)
          top = prev.top + 27;
      if (top > h - 24) return;
      ctx.fillStyle = '#0a1326e8';
      ctx.fillRect(left, top, width, 24);
      ctx.fillStyle = color;
      ctx.fillText(text, left + 7, top + 18);
      ctx.beginPath();
      ctx.arc(x, z, 5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      points.push({ left, top, width, action });
    }
    if (world.preserve)
      label(world.preserve, world.preserve.residents.map(([a]) => a).join(' × '), '#b4f497', () =>
        world.visit('wild'),
      );
    for (const road of r.roads) {
      if (road !== world.route && zoom < 2) continue;
      label(roadPoint(road, -14), road.tunnel ? 'Tunnel drive' : 'Drive', '#ffdf86', () => {
        world.route = road;
        world.visit('road');
      });
    }
    for (const v of r.vents)
      label(v, v.name, '#ff965b', () => {
        world.vent = v;
        world.visit('lava');
      });
    for (const d of landmarks) {
      const dest = anchored(geo, d);
      label(project(r, dest.point), d[0], '#c7eaff', () => visit(dest));
    }
    ctx.save();
    ctx.translate(X(p.x), Z(p.z));
    ctx.rotate(p.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(10, 11);
    ctx.lineTo(0, 6);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fillStyle = '#f56922';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#061327ba';
    ctx.fillRect(8, h - 32, 102, 24);
    ctx.fillStyle = '#fff';
    ctx.fillText(Math.round(80 / scale) + ' km   ↑N', 14, h - 14);
    $('#wider').disabled = zoom <= 1;
    $('#closer').disabled = zoom >= 16;
  }
  $('#closer').onclick = () => {
    zoom *= 2;
    draw();
  };
  $('#wider').onclick = () => {
    zoom /= 2;
    draw();
  };
  $('#recenter').onclick = () => {
    cx = p.x;
    cz = p.z;
    draw();
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, z: e.clientY, cx, cz };
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const dist = w / canvas.clientWidth / scale;
    if (Math.hypot(drag.x - e.clientX, drag.z - e.clientY) > 5) drag.moved = true;
    if (!drag.moved) return;
    cx = drag.cx + (drag.x - e.clientX) * dist;
    cz = drag.cz + (drag.z - e.clientY) * dist;
    draw();
  };
  canvas.onpointercancel = () => {
    drag = null;
  };
  canvas.onpointerup = (e) => {
    const click = drag && !drag.moved;
    drag = null;
    if (!click) return;
    const rect = canvas.getBoundingClientRect(),
      x = ((e.clientX - rect.left) * w) / rect.width,
      z = ((e.clientY - rect.top) * h) / rect.height;
    const point = points.find(
      (pt) => x >= pt.left && x <= pt.left + pt.width && z >= pt.top && z <= pt.top + 24,
    );
    $('#modal').close();
    if (point) point.action();
    else world.teleport(ox + x / scale, oz + z / scale);
  };
  draw();
}
