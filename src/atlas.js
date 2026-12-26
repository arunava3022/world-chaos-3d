import { modal, $ } from './ui.js';
import { parseLocation } from './coordinates.js';
import { title, angles } from './geography.js';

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
   <p class="mapLabel">Tap to travel. The arrow shows your heading and the white ring marks your landing site.</p>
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
    h = canvas.height,
    scale = w / r.size,
    ox = r.x,
    oz = r.z + (r.size - h / scale) * 0.5;
  const im = ctx.createImageData(w, h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = ox + i / scale,
        z = oz + j / scale;
      const y = r.get(x, z),
        s = Math.max(0.52, Math.min(1.4, 1 + 0.38 * (y - r.get(x - 1, z - 1))));
      const idx = 4 * (j * w + i);
      const col =
        y <= 0
          ? [10, 95 + 6 * y, 140 + 6 * y]
          : y > 13
            ? [217, 226, 223]
            : y > 7
              ? [132, 126, 112]
              : [56 + y * 6, 114 + y * 2, 87 + y];
      for (let a = 0; a < 3; a++) im.data[idx + a] = col[a] * (y > 0 ? s : 1);
      im.data[idx + 3] = 255;
    }
  ctx.putImageData(im, 0, 0);
  ctx.strokeStyle = '#ffffffed';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(-ox * scale, -oz * scale, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'white';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('↑ N', w - 55, 28);
  ctx.translate((p.x - ox) * scale, (p.z - oz) * scale);
  ctx.rotate(p.yaw);
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(10, 11);
  ctx.lineTo(0, 6);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fillStyle = '#ff721a';
  ctx.fill();
  ctx.stroke();
  canvas.onclick = (e) => {
    const b = canvas.getBoundingClientRect();
    world.teleport(
      ox + (((e.clientX - b.left) / b.width) * w) / scale,
      oz + (((e.clientY - b.top) / b.height) * h) / scale,
    );
    $('#modal').close();
  };
}
