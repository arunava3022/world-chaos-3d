import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import * as T from 'three';
import { retrieve } from './imagery.js';

// Shortbread tiles use tile-local pixel coordinates. Draw the network once
// per square, then project the names separately so they stay upright.
const pixels = 640;
export function networkFrame(f, x, z, range) {
  const level = T.MathUtils.clamp(Math.round(Math.log2(f.span / range)), 9, 14);
  const count = 2 ** level;
  const left = Math.floor((f.u + x / f.span) * count) - 1;
  const top = Math.floor((f.v + z / f.span) * count) - 1;
  const bounds = new T.Vector3(...f.offset(left / count, top / count), (f.span * 3) / count);
  return { level, count, left, top, bounds, key: [level, left, top].join('/') };
}

function paint(tile, ctx, i, j, labels) {
  const major = /^(motorway|trunk|primary|secondary)/;
  const named = [
    'mountain_peaks',
    'place_labels',
    'street_labels',
    'water_lines_labels',
    'water_polygons_labels',
    'pois',
  ];
  const strokes = Array.from({ length: 7 }, () => new Path2D());
  for (const name of ['water_lines', 'streets', ...named]) {
    const layer = tile.layers[name];
    if (!layer) continue;
    const scale = pixels / layer.extent;
    for (let k = 0; k < layer.length; k++) {
      const feature = layer.feature(k);
      const p = feature.properties;
      if (named.includes(name)) {
        const text = p.name_en || p.name;
        if (!text || text.length > 44 || labels.length > 3500) continue;
        if (name === 'pois' && !(p.historic || p.tourism === 'attraction' || p.tourism === 'museum'))
          continue;
        const path = feature.loadGeometry()[0];
        if (!path?.length) continue;
        const mid = path[path.length >> 1];
        if (mid.x < 0 || mid.x >= layer.extent || mid.y < 0 || mid.y >= layer.extent) continue;
        const rank =
          name === 'mountain_peaks'
            ? 5
            : name === 'place_labels'
              ? 4
              : name === 'pois'
                ? 3
                : name.startsWith('water')
                  ? 2
                  : major.test(p.kind)
                    ? 1
                    : 0;
        labels.push({
          text: (rank === 5 ? '▲ ' : '') + text,
          x: (i + mid.x / layer.extent) / 3,
          z: (j + mid.y / layer.extent) / 3,
          rank,
        });
        continue;
      }
      const road = name === 'streets';
      if (road && /^(steps|path|service|cycleway|footway|pedestrian|track|bridleway)$/.test(p.kind)) continue;
      const index = !road
        ? 0
        : p.tunnel
          ? 1
          : p.rail
            ? 2
            : p.bridge
              ? 6
              : major.test(p.kind)
                ? 5
                : p.kind === 'tertiary'
                  ? 4
                  : 3;
      for (const line of feature.loadGeometry()) {
        line.forEach(({ x, y }, a) =>
          a ? strokes[index].lineTo(x * scale, y * scale) : strokes[index].moveTo(x * scale, y * scale),
        );
      }
    }
  }
  ctx.save();
  ctx.translate(i * pixels, j * pixels);
  ctx.beginPath();
  ctx.rect(0, 0, pixels, pixels);
  ctx.clip();
  ctx.lineJoin = ctx.lineCap = 'round';
  const styles = [
    ['#6ed8ff', 2.8],
    ['#ffd799', 3, [6, 6]],
    ['#ece9db', 1.5, [2, 5]],
    ['#fffef8', 1.45],
    ['#fffde7', 2.6],
    ['#ffca73', 4],
    ['#ffefb4', 4.2],
  ];
  styles.forEach(([color, width, dash], k) => {
    ctx.setLineDash(dash || []);
    ctx.strokeStyle = '#152b3f9c';
    ctx.lineWidth = width + (k === 6 ? 4 : 1.7);
    ctx.stroke(strokes[k]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(strokes[k]);
  });
  ctx.restore();
}
export async function network(square, signal) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = pixels * 3;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }),
    labels = [];
  const { level, count, left, top, bounds } = square;
  let received = 0;
  await Promise.all(
    Array.from({ length: 9 }, async (_, k) => {
      const i = k % 3,
        j = Math.floor(k / 3),
        x = (left + i + count) % count,
        y = top + j;
      if (y < 0 || y >= count) return;
      const path = [level, x, y].join('/');
      try {
        const blob = await retrieve(
          'osm-' + path,
          'https://tiles.versatiles.org/tiles/osm-vector/' + path,
          signal,
        );
        const bytes = await blob.arrayBuffer();
        if (signal.aborted) return;
        paint(new VectorTile(new PbfReader(new Uint8Array(bytes))), ctx, i, j, labels);
        received++;
      } catch {
        /* A missing tile leaves aerial photography visible. */
      }
    }),
  );
  if (!received || signal.aborted) return;
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  texture.anisotropy = 4;
  for (const pt of labels) {
    pt.x = bounds.x + pt.x * bounds.z;
    pt.z = bounds.y + pt.z * bounds.z;
  }
  labels.sort((a, b) => b.rank - a.rank);
  return { texture, bounds, labels };
}

export function drawNames(canvas, survey) {
  const w = innerWidth,
    h = innerHeight,
    ratio = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.2;
  const taken = [],
    unique = new Set(),
    v = new T.Vector3();
  for (const p of survey.names) {
    if (unique.has(p.text)) continue;
    v.set(p.x, survey.height(p.x, p.z) + 0.002, p.z).project(survey.cam);
    if (v.z >= 1 || v.z < -1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
    const x = (1 + v.x) * w * 0.5,
      y = (1 - v.y) * h * 0.5;
    if (y < 90 || (y < 135 && x < 342) || x > w - 85 || (y > h - 205 && x < 435) || y > h - 35) continue;
    const size = p.rank >= 4 ? 14 : 12;
    ctx.font = 'bold ' + size + 'px Space, sans-serif';
    const r = ctx.measureText(p.text).width * 0.5;
    if (
      x < r + 9 ||
      x + r > w - 10 ||
      taken.some((b) => Math.abs(x - b.x) < b.r + r + 28 && Math.abs(y - b.y) < 40)
    )
      continue;
    ctx.strokeStyle = 'rgba(10,21,30,.81)';
    ctx.fillStyle = p.rank === 2 ? '#a8ecff' : p.rank === 3 ? '#ffe6aa' : 'white';
    ctx.strokeText(p.text, x, y);
    ctx.fillText(p.text, x, y);
    unique.add(p.text);
    taken.push({ x, y, r });
    if (taken.length >= (w * h) / 26500) break;
  }
}
