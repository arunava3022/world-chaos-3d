import * as T from 'three';
import { vertex, surface, atmosphere } from './shaders.js';

export const DEG = Math.PI / 180;
export const X = new T.Vector3(1, 0, 0),
  Y = new T.Vector3(0, 1, 0),
  Z = new T.Vector3(0, 0, 1);
export const axis = (v, t) => new T.Quaternion().setFromAxisAngle(v, t);
export const lands = [
  ['Asia', 91, 41],
  ['Africa', 19, 6],
  ['Europe', 19, 52],
  ['North America', -104, 47],
  ['South America', -60, -15],
  ['Australia', 135, -25],
  ['Antarctica', 22, -84],
].map(([name, lon, lat], i) => ({
  name,
  id: i + 1,
  center: new T.Vector3().setFromSphericalCoords(1, (90 - lat) * DEG, lon * DEG),
}));
export const homeAttitude = () =>
  axis(Z, -0.19)
    .multiply(axis(X, 23 * DEG))
    .multiply(axis(Y, 4 * DEG));

const uniform = (value) => ({ value });
const asset = (name) => window.localAssets?.[name] || 'assets/' + name;
async function texture(name) {
  let map;
  if (window.createImageBitmap && location.protocol !== 'file:' && !name.endsWith('.png')) {
    const source = await fetch(asset(name));
    const bitmap = await createImageBitmap(await source.blob(), {
      imageOrientation: 'flipY',
      premultiplyAlpha: 'none',
    });
    map = new T.Texture(bitmap);
    map.flipY = false;
    map.needsUpdate = true;
  } else map = await new T.TextureLoader().loadAsync(asset(name));
  map.wrapS = T.RepeatWrapping;
  if (name === 'detail.webp') map.wrapT = T.RepeatWrapping;
  return map;
}

// Keep only the curved grid cells touched by each continent. A shared texel
// atlas resolves the precise shoreline for rendering and hit testing alike.
function buildGrids(coast) {
  const { width: w, height: h } = coast.image,
    step = 16,
    cols = w / step,
    rows = h / step;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(coast.image, 0, 0);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const codes = new Uint8Array(w * h),
    coverage = new Uint8Array(w * h * 2);
  const ids = new Uint8Array(w * h),
    cells = new Uint8Array(cols * rows);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        code = pixels[i * 4],
        id = code >> 5;
      if (!id) continue;
      codes[i] = code;
      if ((code & 31) >= 16) {
        ids[i] = id;
        coverage[i * 2] = 255;
      }
      coverage[i * 2 + 1] = Math.max(0, 255 - Math.abs(16 - (code & 31)) * 26);
      cells[(y >> 4) * cols + (x >> 4)] |= 1 << id;
    }
  const grid = new T.SphereGeometry(1.0009, cols, rows).rotateY(-Math.PI / 2);
  const buffers = lands.map(() => []);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const flags = cells[j * cols + i];
      if (!flags) continue;
      const b = j * (cols + 1) + i,
        a = b + 1,
        c = b + cols + 1,
        d = c + 1;
      for (let k = 0; k < buffers.length; k++) if (flags & (2 << k)) buffers[k].push(a, b, d, b, c, d);
    }
  // Use exact UVs at the poles, where the grid has only one triangle per cell.
  for (let i = 0; i <= cols; i++) {
    grid.attributes.uv.setX(i, i / cols);
    grid.attributes.uv.setX(rows * (cols + 1) + i, i / cols);
  }
  const geometries = buffers.map((index) => {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', grid.attributes.position);
    geo.setAttribute('uv', grid.attributes.uv);
    geo.setIndex(index);
    geo.boundingSphere = new T.Sphere(new T.Vector3(), 1.01);
    return geo;
  });
  const mask = new T.DataTexture(codes, w, h, T.RedFormat);
  mask.flipY = true;
  mask.needsUpdate = true;
  const shore = new T.DataTexture(coverage, w, h, T.RGFormat);
  shore.generateMipmaps = true;
  shore.magFilter = T.LinearFilter;
  shore.minFilter = T.LinearMipmapLinearFilter;
  shore.flipY = true;
  shore.needsUpdate = true;
  return {
    ids,
    geometries,
    mask,
    shore,
    lookup(p) {
      const u = ((Math.atan2(p.x, p.z) / Math.PI) * 0.5 + 0.5) * w;
      const v = (0.5 - Math.asin(T.MathUtils.clamp(p.y, -1, 1)) / Math.PI) * h;
      return ids[Math.min(h - 1, Math.floor(v)) * w + (Math.floor(u) % w)];
    },
  };
}

export async function createPlanet(scene) {
  const [coast, daylight, terrain, clouds, detail] = await Promise.all(
    ['coasts.png', 'terrain.webp', 'relief.webp', 'weather.webp', 'detail.webp'].map(texture),
  );
  const { ids, geometries, mask, shore, lookup } = buildGrids(coast);
  const root = new T.Group();
  root.quaternion.copy(homeAttitude());
  scene.add(root);
  const common = {
    detail: uniform(detail),
    shore: uniform(shore),
    coast: uniform(mask),
    daylight: uniform(daylight),
    terrain: uniform(terrain),
    clouds: uniform(clouds),
    sun: uniform(new T.Vector3()),
    toCloud: uniform(new T.Matrix3()),
    toOcean: uniform(new T.Matrix3()),
    cloudLevel: uniform(1),
    ambient: uniform(0.1),
    quality: uniform(1),
    flight: uniform(0),
  };
  function layer(geometry, defines = {}, extra = {}, opts = {}) {
    const material = new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: surface,
      uniforms: { ...common, landId: uniform(0), highlight: uniform(0), ...extra },
      defines,
      ...opts,
    });
    const object = new T.Mesh(geometry, material);
    root.add(object);
    return object;
  }
  // Stars stay fixed in space when the pilot changes heading or pitch.
  const stars = new T.Mesh(
    new T.SphereGeometry(1, 64, 36).rotateX(1.14).rotateY(0.23),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
      uniforms: { skyMap: uniform(null), fade: common.flight },
      vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv=uv;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
      fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D skyMap;
      uniform float fade;
      void main(){
        gl_FragColor=vec4(texture2D(skyMap,vUv*vec2(2.,1.)).rgb,fade);
      }`,
    }),
  );
  stars.frustumCulled = false;
  stars.renderOrder = 11;
  scene.add(stars);
  texture('deep-space.webp')
    .then((map) => {
      map.wrapS = T.MirroredRepeatWrapping;
      stars.material.uniforms.skyMap.value = map;
    })
    .catch(() => {}); // The CSS star field remains visible if the optional sphere fails.
  const ocean = layer(new T.SphereGeometry(1, 160, 96).rotateY(-Math.PI / 2));
  const meshes = lands.map((land, i) =>
    layer(
      geometries[i],
      { LAND: 1 },
      {
        landId: uniform(land.id),
        landToWorld: uniform(new T.Matrix3()),
        other: uniform(Array.from({ length: 6 }, () => new T.Matrix3())),
        pairs: uniform(new Float32Array(6)),
        inside: uniform(null),
      },
      { depthWrite: true, depthFunc: T.AlwaysDepth },
    ),
  );
  const sky = layer(
    new T.SphereGeometry(1.008, 160, 88).rotateY(-Math.PI / 2),
    { WEATHER: 1 },
    {},
    { transparent: true, depthWrite: false },
  );
  sky.renderOrder = 12;
  const aura = layer(
    new T.SphereGeometry(1.33, 80, 48),
    {},
    {},
    {
      fragmentShader: atmosphere,
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
      blending: T.AdditiveBlending,
      premultipliedAlpha: true,
    },
  );
  aura.renderOrder = 13;

  const order = lands.map((_, i) => i);
  const reorder = () =>
    order.forEach((i, z) => {
      meshes[i].renderOrder = z + 1;
    });
  reorder();
  const local = new T.Vector3(),
    inv = new T.Quaternion();
  // Selection temporarily exposes a buried continent without committing a layer change.
  let preview = -1;
  function pick(normal) {
    if (!normal) return -1;
    for (let i = order.length; i >= 0; i--) {
      const k = i === order.length ? preview : order[i];
      if (k < 0) continue;
      local.copy(normal).applyQuaternion(inv.copy(meshes[k].quaternion).invert());
      if (lookup(local) === k + 1) return k;
    }
    return -1;
  }
  const mat = new T.Matrix4();
  function update(t, dt, editor, flight, selected, hover, settings) {
    const fill = editor * (1 - flight);
    preview = fill > 0.5 ? selected : -1;
    reorder();
    if (preview >= 0) meshes[preview].renderOrder = 10;
    common.sun.value
      .set(-0.83 + Math.sin(t * 0.038) * 0.11, 0.54, 0.405 + fill * 0.8 + flight * 0.32)
      .normalize();
    common.ambient.value = 0.065 + fill * 0.56 + 0.27 * flight;
    common.flight.value = flight;
    stars.visible = flight > 0 && !!stars.material.uniforms.skyMap.value;
    common.quality.value = settings.quality === 'low' ? 0 : settings.quality === 'medium' ? 0.7 : 1;
    common.cloudLevel.value = settings.clouds ? (1 - fill * 0.82 - flight * 0.27) * 0.97 : 0;
    sky.visible = common.cloudLevel.value > 0;
    sky.rotation.y += dt * 0.0036;
    sky.rotation.x = 0.065;
    root.updateMatrixWorld(true);
    common.toOcean.value.setFromMatrix4(root.matrixWorld).transpose();
    common.toCloud.value.setFromMatrix4(mat.copy(sky.matrixWorld).invert());
    meshes.forEach((mesh, i) => {
      const u = mesh.material.uniforms;
      u.landToWorld.value.setFromMatrix4(mesh.matrixWorld);
      u.highlight.value = fill * (selected === i ? 1 : hover === i ? 0.53 : 0);
    });
  }
  let depths = null;
  function syncFaults(sites, transforms, distance) {
    const impacts = sites.filter((s) => s.type === 'Collision');
    if (!depths && impacts.length) {
      // Encode the inverse distance field with finer precision at the coast.
      const encoded = new Uint8Array(distance.length);
      for (let i = 0; i < encoded.length; i++)
        encoded[i] = Math.min(255, Math.round(5 * Math.sqrt(distance[i])));
      depths = new T.DataTexture(encoded, 4096, 2048, T.RedFormat);
      depths.magFilter = depths.minFilter = T.LinearFilter;
      depths.flipY = true;
      depths.needsUpdate = true;
    }
    meshes.forEach((m, i) => {
      const u = m.material.uniforms;
      u.pairs.value.fill(0);
      u.inside.value = depths;
      let n = 0;
      for (const contact of impacts) {
        if (!contact.ids.includes(i)) continue;
        const partner = contact.ids.find((k) => k !== i);
        u.other.value[n].setFromMatrix4(mat.makeRotationFromQuaternion(transforms[partner]));
        u.pairs.value[n++] = partner + 1;
      }
    });
  }
  return {
    syncFaults,
    ids,
    detail,
    clouds,
    root,
    ocean,
    meshes,
    pick,
    update,
    getCenter(i) {
      return lands[i].center.clone().applyQuaternion(meshes[i].quaternion);
    },
    front(i) {
      order.splice(order.indexOf(i), 1);
      order.push(i);
      reorder();
    },
    snapshot() {
      return { order: [...order], q: meshes.map((m) => m.quaternion.toArray()) };
    },
    apply(data) {
      order.splice(0, 7, ...data.order);
      reorder();
      meshes.forEach((m, i) => m.quaternion.fromArray(data.q[i]).normalize());
    },
  };
}
