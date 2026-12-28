// Tangent-space distances in km, web Mercator at the center latitude.
import * as T from 'three';
import { stops, distance } from './route.js';
const circumference = 40075.017;
const degree = Math.PI / 180;
export function frame(lon, lat) {
  lat = T.MathUtils.clamp(lat, -85, 85);
  const u = (lon + 180) / 360,
    v = (1 - Math.asinh(Math.tan(lat * degree)) / Math.PI) / 2;
  const span = circumference * Math.cos(lat * degree);
  return {
    u,
    v,
    span,
    lon,
    lat,
    offset(x, y) {
      return [(x - u) * span, (y - v) * span];
    },
    coords(x, z) {
      return [
        (((u + x / span) * 360 + 360) % 360) - 180,
        Math.atan(Math.sinh(Math.PI * (1 - 2 * (v + z / span)))) / degree,
      ];
    },
  };
}
export const tours = [
  ['Matterhorn', 2, 7.6586, 45.9763, 5.05, 213, 77, 'Swiss Alps'],
  ['Midtown Manhattan', 3, -73.9857, 40.74845, 1.12, 12, 74, 'New York City'],
  ['Yosemite Valley', 3, -119.59, 37.74, 8, 80, 58, 'California'],
  ['Grand Canyon', 3, -112.12, 36.103, 9, 53, 59, 'Arizona'],
  ['Venice', 2, 12.337, 45.436, 4.8, 20, 22, 'Veneto'],
  ['Mount Everest', 0, 86.925, 27.988, 13, 24, 62, 'Himalayas'],
  ['Mount Fuji', 0, 138.727, 35.361, 12, 324, 62, 'Japan'],
  ['Rio de Janeiro', 4, -43.18, -22.949, 9, 108, 46, 'Brazil'],
  ['Cape Town', 1, 18.414, -33.958, 9, 198, 53, 'South Africa'],
  ['Milford Sound', 5, 167.9, -44.62, 9, 294, 57, 'New Zealand'],
  ['Kolkata', 0, 88.35, 22.55, 7, 35, 18, 'India'],
  ['Dubai', 0, 55.14, 25.116, 6, 190, 16, 'United Arab Emirates'],
];
const stores = new Map();
export async function data(name) {
  const file = name + '.dat';
  const response = await fetch(window.localAssets?.[file] || 'assets/' + file);
  if (!response.ok) throw Error('Map pack unavailable');
  return response.arrayBuffer();
}
export async function archive(name) {
  if (!stores.has(name) && stores.size>=5) stores.delete(stores.keys().next().value);
  if (!stores.has(name))
    stores.set(
      name,
      data(name)
        .then((buf) => {
          const size = new DataView(buf).getUint32(0, true);
          const index = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size)));
          let cursor = 4 + size;
          const result = new Map();
          for (const [key, len] of Object.entries(index)) {
            if (len)
              result.set(
                key,
                new Blob([new Uint8Array(buf, cursor, len)], {
                  type: key.startsWith('osm') ? 'application/x-protobuf' : key.startsWith('dem') ? 'image/png' : 'image/jpeg',
                }),
              );
            cursor += len;
          }
          return result;
        })
        .catch(() => {stores.delete(name);return new Map();}),
    );
  return stores.get(name);
}
export const sheetFor = ({ lon, lat }) =>
  lon > 5.95 && lon < 10.4 && lat > 45.9 && lat < 47.8
    ? 'ch'
    : lon > -124.7 && lon < -67 && lat > 25 && lat < 49
      ? 'us'
      : 'eo';
function url(p, z, x, y) {
  if (p === 'ch')
    return (
      'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/' +
      [z, x, y].join('/') +
      '.jpeg'
    );
  if (p === 'us')
    return (
      'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/' +
      [z, y, x].join('/')
    );
  if (p === 'dem')
    return 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/' + [z, x, y].join('/') + '.png';
  return 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/' + [z, y, x].join('/') + '.jpg';
}
// Avoid queuing hundreds of GPU-backed ImageBitmaps on a regional jump.
let decoding=0;
const decodeQueue=[];
async function paintTile(blob,surface,x,y,signal){
  if(decoding>=5)await new Promise(resolve=>decodeQueue.push(resolve));
  decoding++;
  try{
    if(signal.aborted)return;
    const img=await createImageBitmap(blob,{colorSpaceConversion:'none'});
    try{surface.drawImage(img,x,y,256,256);}finally{img.close();}
  }finally{decoding--;decodeQueue.shift()?.();}
}
const cache = new Map();
let busy = 0;
const waiters = [];
export async function retrieve(key, src, signal) {
  if (cache.has(key)) return cache.get(key);
  if (navigator.onLine === false) throw Error('Offline');
  if (busy >= 6) await new Promise((resolve) => waiters.push(resolve));
  busy++;
  try {
    if (signal.aborted) throw Error('Cancelled');
    const cancel =
      AbortSignal.any && AbortSignal.timeout ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : signal;
    const response = await fetch(src, { signal: cancel });
    if (!response.ok) throw Error(response.status);
    const blob = await response.blob();
    if (cache.size >= 196) cache.delete(cache.keys().next().value);
    cache.set(key, blob);
    return blob;
  } finally {
    busy--;
    waiters.shift()?.();
  }
}
// Window 38 covers the Songhua basin independently of the drive loop.
export function closestRegion(f){
  if(distance([f.lon,f.lat],[124.14,45.9158])<10)return 38;
  let best=11,index=-1;
  for(const [i,[,x,y]] of stops.entries()){
    const d=distance([f.lon,f.lat],[x,y]);
    if(d<best){best=d;index=i;}
  }
  return index;
}
export async function regionalPack(f){
  const i=closestRegion(f);
  const name='regions/'+i;
  if(i<0 || (window.localAssets&&!window.localAssets[name+'.dat'])) return localPack(f);
  const [local,extra]=await Promise.all([localPack(f),archive(name)]);
  const all=new Map([...local,...extra]);
  all.regional=extra.size>0;
  return all;
}
export function localPack(f) {
  if (Math.abs(f.lon - 7.6586) < 0.09 && Math.abs(f.lat - 45.9763) < 0.07) return archive('alps');
  if (Math.abs(f.lon + 73.983) < 0.08 && Math.abs(f.lat - 40.752) < 0.07) return archive('manhattan');
  return Promise.resolve(new Map());
}
export async function mosaic(f, pack, provider, zoom, n, signal, bundledOnly=false) {
  const scale = 2 ** zoom,
    x0 = Math.round(f.u * scale - n / 2),
    y0 = Math.round(f.v * scale - n / 2);
  const [left, top] = f.offset(x0 / scale, y0 / scale);
  const size = (f.span * n) / scale;
  const bounds = new T.Vector3(left, top, size);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256 * n;
  const surface = canvas.getContext('2d',{willReadFrequently:provider==='dem'});
  let tiles = 0,
    usesEO = false;
  await Promise.all(
    Array.from({ length: n * n }, async (_, i) => {
      const x = (x0 + (i % n) + scale) % scale,
        y = y0 + Math.floor(i / n);
      if (y < 0 || y >= scale) return;
      async function load(p) {
        const key = [p, zoom, x, y].join('-');
        if (bundledOnly&&!pack.has(key)) return;
        const blob = pack.get(key) || (await retrieve(key, url(p, zoom, x, y), signal));
        if (signal.aborted) return;
        await paintTile(blob,surface,(i%n)*256,Math.floor(i/n)*256,signal);
        tiles++;
        if (p === 'eo') usesEO = true;
      }
      try {
        await load(provider);
      } catch {
        if (!signal.aborted && provider !== 'dem' && provider !== 'eo' && zoom <= 13)
          try {
            await load('eo');
          } catch {}
      }
    }),
  );
  if (signal.aborted || !tiles) return null;
  if (provider === 'dem') {
    const w = canvas.width,
      px = surface.getImageData(0, 0, w, w).data;
    const height = new Float32Array(w * w);
    for (let j = 0; j < height.length; j++)
      height[j] = px[4 * j + 3]
        ? Math.max(0, (px[4 * j] * 256 + px[4 * j + 1] - 32768 + px[4 * j + 2] / 256) * 0.001)
        : -1;
    return (x, z, base = 0) => {
      const u = (x - left) / size,
        v = (z - top) / size;
      if (u < 0.002 || v < 0.002 || u > 0.998 || v > 0.998) return base;
      const sx = u * w - 0.5,
        sz = v * w - 0.5,
        ix = Math.floor(sx),
        iz = Math.floor(sz);
      const k = iz * w + ix,
        tx = sx - ix,
        tz = sz - iz;
      const a = height[k],
        b = height[k + 1],
        c = height[k + w],
        d = height[k + w + 1];
      if (Math.min(a, b, c, d) < 0) return base;
      const h = (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
      return T.MathUtils.lerp(base, h, T.MathUtils.smoothstep(Math.min(u, 1 - u, v, 1 - v), 0, 0.085));
    };
  }
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  texture.anisotropy = zoom>=14 ? 4 : 2;
  return { texture, bounds, tiles, zoom, usesEO };
}
