import { promenadeCrowd } from './locals.js';
import * as T from 'three';
import { skyVert, skyFrag, surfaceFrag, worldVert, facadeVert, facadeFrag } from './bay-shaders.js';
import { traffic } from './traffic.js';

const tau = Math.PI * 2;
const frac = (x) => x - Math.floor(x);
const rnd = (i) => frac(Math.sin(i * 447.321 + 71.23) * 5000);
const ink = 0x142436,
  white = 0xfff6db,
  gold = 0xffbc48,
  coral = 0xe94458,
  blue = 0x38dad4;
const swatches = [0xffebce, 0xefa98e, 0xf5c7cc, 0x86ddce, 0xd6e8f6, 0xb6c3cc, 0xdaece4];
const accents = [0xff5288, 0x5dfdf2, 0xffbf4c, 0xa28cff];
const names = [
  'CALYPSO',
  'PARADISO',
  'CORAL',
  'SUNDOWN',
  'LUMEN',
  'SOLARA',
  'ORBIT',
  'PACIFICO',
  'BREEZE',
  'CANARY',
  'MIRAGE',
  'ECHO',
];
const canvas = (x, y) => Object.assign(document.createElement('canvas'), { width: x, height: y });
function batches(parent) {
  const boxes = [],
    unlit = [],
    round = [],
    obj = new T.Object3D();
  function add(arr, c, x, y, z, w, h, d, rz = 0, ry = 0, rx = 0) {
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    obj.rotation.set(rx, ry, rz, 'YXZ');
    obj.updateMatrix();
    arr.push([obj.matrix.clone(), c]);
  }
  function flush(items, geometry, basic = false) {
    if (!items.length) return;
    const material = basic ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial();
    const m = new T.InstancedMesh(geometry, material, items.length);
    items.forEach(([mat, col], i) => {
      m.setMatrixAt(i, mat);
      m.setColorAt(i, new T.Color(col));
    });
    m.computeBoundingSphere();
    parent.add(m);
  }
  return {
    box: (...a) => add(boxes, ...a),
    lit: (...a) => add(unlit, ...a),
    pole: (...a) => add(round, ...a),
    finish() {
      flush(boxes, new T.BoxGeometry());
      flush(unlit, new T.BoxGeometry(), true);
      flush(round, new T.CylinderGeometry(0.5, 0.5, 1, 8));
    },
  };
}
function skyline(block, group, u, shade) {
  const p = [],
    normal = [],
    tone = [],
    uv = [],
    key = [],
    indices = [];
  function building(x, z, w, h, d, id) {
    const base = new T.Color(swatches[id % swatches.length]);
    const c = base.getRGB({}, T.SRGBColorSpace);
    function face(a, b, height, nx, nz, len, roof = false) {
      const j = p.length / 3;
      const corners = roof
        ? [
            [x - w / 2, h, z - d / 2],
            [x + w / 2, h, z - d / 2],
            [x - w / 2, h, z + d / 2],
            [x + w / 2, h, z + d / 2],
          ]
        : [[...a], [...b], [a[0], height, a[2]], [b[0], height, b[2]]];
      for (const v of corners) {
        p.push(...v);
        normal.push(nx, roof ? 1 : 0, nz);
        tone.push(c.r, c.g, c.b);
        key.push(id + 0.35);
      }
      uv.push(0, 0, len, 0, 0, height, len, height);
      indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
    }
    for (const s of [-1, 1]) {
      face([x + (s * w) / 2, 0, z - d / 2], [x + (s * w) / 2, 0, z + d / 2], h, s, 0, d);
      face([x - w / 2, 0, z + (s * d) / 2], [x + w / 2, 0, z + (s * d) / 2], h, 0, s, w);
    }
    face(null, null, h, 0, 0, w, true);
  }
  for (const b of block.buildings) {
    const { x, z, height: h, id } = b;
    if (b.distant) {
      building(x, z, b.width, h, 26, id);
      continue;
    }
    building(x, z, 32, h, 24, id);
    building(x + 2, z, 13, h + 1.6, 9, id + 3);
    shade.fillStyle = '#14101ec9';
    shade.fillRect(x - 16, z - 12, 32 + h * 0.34, 24 + h * 0.25);
  }
  const g = new T.BufferGeometry();
  for (const [k, v, n] of [
    ['position', p, 3],
    ['normal', normal, 3],
    ['tone', tone, 3],
    ['key', key, 1],
    ['uv', uv, 2],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(v, n));
  g.setIndex(indices);
  group.add(
    new T.Mesh(
      g,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: u,
        vertexShader: facadeVert,
        fragmentShader: facadeFrag,
      }),
    ),
  );
}

function palms(positions, group, shade, low) {
  const p = [],
    col = [];
  function triangle(a, b, c, color) {
    p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) col.push(color.r, color.g, color.b);
  }
  // Bark, midribs and tapered leaflets are built once and instanced.
  const tr = new T.CylinderGeometry(0.119, 0.21, 8.66, 7, 13).toNonIndexed();
  const pos = tr.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + 4.33;
    p.push(pos.getX(i) + 0.011 * y * y, y, pos.getZ(i));
    const v = 0.58 + 0.3 * Math.sin(y * 3.25) + 0.18 * pos.getX(i);
    col.push(0.129 * v, 0.067 * v, 0.042 * v);
  }
  for (let i = 0; i < (low ? 9 : 14); i++) {
    const a = i * 2.399,
      length = 2.25 + rnd(i) * 1.75,
      drop = 0.84 + rnd(i + 17) * 3.9;
    const sample = (t, s = 0) => [
      0.83 + Math.cos(a) * length * t - Math.sin(a) * s,
      8.51 + 3.34 * t - drop * t * t - Math.abs(s) * 0.74,
      Math.sin(a) * length * t + Math.cos(a) * s,
    ];
    const n = low ? 7 : 13;
    for (let j = 0; j < n; j++)
      for (const side of [-1, 1]) {
        const t = j / n,
          b = (j + 1) / n;
        const spread = (0.08 + Math.sin(t * Math.PI) * 0.464) * side;
        const c = new T.Color([0x173f32, 0x206147, 0x0e322c, 0x356239][i % 4]).multiplyScalar(
          0.54 + 0.54 * rnd(i * 30 + j),
        );
        triangle(sample(t), sample(b), sample(t + 0.118, spread), c);
        triangle(sample(b), sample(t + 0.118, spread), sample(b + 0.102, spread * 0.67), c);
      }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const leaves = new T.InstancedMesh(
    geo,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
    positions.length,
  );
  const obj = new T.Object3D(),
    matrices = [];
  for (const [i, [x, z]] of positions.entries()) {
    const scale = 0.68 + rnd(i + 112) * 0.83;
    obj.position.set(x, 0, z);
    obj.rotation.y = i * 3.858;
    obj.scale.setScalar(scale);
    obj.updateMatrix();
    matrices.push(obj.matrix.clone());
    shade.strokeStyle = '#14082e8c';
    shade.lineWidth = 0.38;
    shade.beginPath();
    shade.moveTo(x, z);
    shade.lineTo(x + 5 * scale, z + 10 * scale);
    shade.stroke();
    shade.lineWidth = 0.67;
    for (let j = 0; j < 12; j++) {
      shade.beginPath();
      shade.moveTo(x + 5 * scale, z + 10 * scale);
      shade.lineTo(x + (5 + 3 * Math.sin(j * 1.54)) * scale, z + (10 + 4 * Math.cos(j * 1.54)) * scale);
      shade.stroke();
    }
  }
  leaves.frustumCulled = false;
  group.add(leaves);
  // Compact the visible tree instances once for both direct and mirror passes.
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    sphere = new T.Sphere(new T.Vector3(), 10);
  return (cam) => {
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    leaves.count = 0;
    const max = cam.position.y > 35 ? 515 : low ? 150 : 285;
    for (let i = 0; i < positions.length; i++) {
      const [x, z] = positions[i];
      sphere.center.set(x, 5, z);
      if (sphere.center.distanceToSquared(cam.position) < max * max && frustum.intersectsSphere(sphere)) {
        leaves.setMatrixAt(leaves.count++, matrices[i]);
      }
    }
    leaves.instanceMatrix.needsUpdate = true;
  };
}

function signage(group) {
  const sheet = canvas(1024, 2048),
    ctx = sheet.getContext('2d');
  const pos = [],
    uv = [],
    idx = [];
  for (let i = 0; i < names.length; i++) {
    const tint = '#' + accents[i % 4].toString(16).padStart(6, '0');
    const y = i * 160;
    ctx.fillStyle = '#14162c';
    ctx.fillRect(0, y, 1024, 160);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 4;
    ctx.strokeRect(9, y + 9, 1006, 142);
    ctx.shadowColor = tint;
    ctx.shadowBlur = 23;
    ctx.font = 'italic bold 100px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = tint;
    ctx.fillText(names[i].split('').join(' '), 512, y + 115, 952);
    ctx.shadowBlur = 0;
  }
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  function sign(i, x, y, z, w, h, facing) {
    const k = pos.length / 3,
      a = 1 - (i * 160) / 2048,
      b = a - 160 / 2048;
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        pos.push(x + (facing ? u * w * 0.5 : 0), y + v * h * 0.5, z + (facing ? 0 : u * w * 0.5));
        uv.push(u > 0 ? 1 : 0, v > 0 ? a : b);
      }
    idx.push(k, k + 1, k + 2, k + 1, k + 2, k + 3);
  }
  function finish() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    group.add(new T.Mesh(g, new T.MeshBasicMaterial({ map, side: T.DoubleSide })));
  }
  return { sign, finish };
}

function promenade(group, block, shade, low) {
  const { box, lit, pole, finish } = batches(group),
    trees = [],
    signs = signage(group),
    lights = [];
  const lamp = (x, z, s) => {
    pole(ink, x, 3.28, z, 0.123, 6.56, 0.123);
    pole(ink, x, 0.52, z, 0.226, 1.04, 0.226);
    box(ink, x + s * 0.87, 6.48, z, 1.91, 0.105, 0.17);
    lit(0xffe0a4, x + s * 1.4, 6.372, z, 1.09, 0.117, 0.235);
    lights.push(x + s * 1.4, 6.31, z);
    shade.fillStyle = '#14052e60';
    shade.beginPath();
    shade.ellipse(x + s * 1.4, z, 0.8, 1.42, 0, 0, tau);
    shade.fill();
  };
  for (let j = -4; j < 4; j++) {
    const z = j * 100;
    for (const s of [-1, 1]) {
      box(0xb8b0a1, s * 7.15, 0.04, z + 50, 0.3, 0.17, 85.8);
      for (let t = 15; t < 95; t += 13) trees.push([s * (s === 1 ? 9.29 : 10.7), z + t]);
      for (const t of [19, 49, 79]) lamp(7.87 * s, z + t, -s);
    }
    for (let t = 9; t < 99; t += 22) trees.push([-17.54, z + t]);
    for (let t = 14; t < 95; t += 24) {
      const a = z + t;
      // Slatted benches, bollards and beach parasols.
      for (let k = 0; k < 4; k++) box(0x985638, -13.64 + k * 0.134, 0.48, a, 0.114, 0.086, 2.15);
      for (const k of [-1, 1]) box(ink, -13.4, 0.23, a + k * 0.82, 0.47, 0.46, 0.09);
      for (let k = 0; k < 3; k++) box(0x985638, -13.03, 0.648 + k * 0.157, a, 0.1, 0.122, 2.15);
      pole(white, -28, 1.24, a, 0.06, 2.49, 0.06);
      pole(t % 3 ? coral : blue, -28, 2.32, a, 3.56, 0.14, 3.56);
      pole(white, -28, 2.42, a, 2.17, 0.095, 2.17);
      for (const k of [-1, 1]) box(white, -28, 0.26, a + k * 1.16, 2.19, 0.21, 0.73);
    }
    for (let i = 0; i <= 5; i++) {
      const x = i * 100;
      for (const s of [-1, 1]) {
        if (!low || !i) {
          pole(ink, x + s * 7.7, 2.75, z + 7.7, 0.151, 5.5, 0.151);
          box(ink, x + s * 5.3, 5.46, z + 7.7, 4.86, 0.124, 0.116);
          box(ink, x + s * 3.2, 4.939, z + 7.7, 0.49, 1.143, 0.35);
          lit(
            s === 1 ? 0x54ffbc : 0xff3434,
            x + s * 3.2,
            s === 1 ? 4.62 : 5.27,
            z + 7.7,
            0.243,
            0.243,
            0.369,
          );
        }
        if (i) for (let t = 18; t < 95; t += 33) trees.push([x + s * 9, z + t]);
      }
    }
  }
  for (const b of block.buildings) {
    if (!b.front) continue;
    const { z, height: h, id } = b,
      t = id % 12,
      tint = accents[t % 4];
    for (let floor = 3.5; floor < h + 0.5; floor += 3.5) {
      box(white, 15.32, floor, z, 1.65, 0.22, 24.3);
      box(ink, 14.56, floor + 0.57, z, 0.042, 0.84, 24);
      lit(tint, 14.48, floor - 0.067, z, 0.06, 0.074, 24.35);
      for (const s of [-1, 1]) lit(tint, 21, floor - 0.05, z + s * 12.06, 13, 0.113, 0.08);
    }
    box(ink, 14.61, 4.5, z + 6, 1.03, 1.92, 11.4);
    signs.sign(t, 13.99, 4.51, z + 6, 11.3, 1.79, false);
    box(ink, 13.56, 6.43, z + 11.78, 5.47, 1.412, 0.18);
    signs.sign(t, 13.56, 6.43, z + 11.9, 5.4, 1.3, true);
    lit(tint, 15.69, h * 0.5, z + 11.984, 0.22, h, 0.21);
    for (let j = -10; j < 12; j += 4) {
      box(ink, 15.76, 1.7, z + j, 0.32, 3.4, 0.173);
      box(tint, 14.72, 3.16, z + j, 2.48, 0.147, 3.82);
      for (let k = 0; k < 3; k++) box(white, 14.72, 3.247, z + j + k * 1.13 - 1.09, 2.45, 0.04, 0.44);
      lit(0xffd894, 13.505, 3.032, z + j, 0.059, 0.097, 3.86);
    }
    for (const s of [-1, 1]) {
      pole(ink, 12.34, 0.47, z + 6 * s, 0.09, 0.94, 0.09);
      pole(white, 12.34, 0.92, z + 6 * s, 1.16, 0.08, 1.16);
      for (const k of [-1, 1]) {
        box(tint, 12.34, 0.49, z + 6 * s + 0.91 * k, 0.51, 0.095, 0.51);
        box(tint, 12.34, 0.73, z + 6 * s + 1.15 * k, 0.51, 0.54, 0.084);
        pole(ink, 12.34, 0.24, z + 6 * s + 0.91 * k, 0.11, 0.5, 0.11);
      }
    }
  }
  // Neighborhood parks, street-side arcades and roof signs away from the coast.
  for (let i = 0; i < 5; i++)
    for (let j = -4; j < 4; j++) {
      const x = i * 100,
        z = j * 100;
      const park = i === 1 && (j === -1 || j === 2);
      if (park) {
        for (let k = 0; k < 16; k++) trees.push([x + 18 + (k % 4) * 21, z + 17 + Math.floor(k / 4) * 22]);
        for (const s of [-1, 1]) {
          box(white, x + 50, 0.023, z + 50 + 23 * s, 78, 0.04, 2.5);
          box(white, x + 50 + 21 * s, 0.023, z + 50, 2.5, 0.04, 78);
        }
        pole(white, x + 50, 0.27, z + 50, 13, 0.54, 13);
        pole(blue, x + 50, 0.56, z + 50, 12.5, 0.1, 12.5);
        pole(white, x + 50, 1.4, z + 50, 1.26, 2.8, 1.26);
        pole(blue, x + 50, 2.71, z + 50, 3.8, 0.3, 3.8);
        continue;
      }
      const k = i * 8 + j + 4;
      for (const side of [-1, 1]) {
        const signX = x + 50 + 18 * side,
          accent = accents[k % 4];
        box(ink, signX, 4.25, z + 11.86, 12.5, 1.66, 0.22);
        signs.sign(k % 12, signX, 4.25, z + 11.72, 12.18, 1.56, true);
        box(accent, signX, 3.32, z + 10.85, 17, 0.18, 2.4);
        for (const dir of [-1, 1]) {
          pole(ink, signX + dir * 7.7, 1.61, z + 10.1, 0.16, 3.27, 0.16);
          lit(accent, signX + dir * 7.7, 1.98, z + 10.1, 0.2, 1.03, 0.2);
        }
      }
      if (!low) for (let k = 0; k < 3; k++) trees.push([x + 19 + k * 30, z + 91.51]);
    }
  signs.finish();
  const cull = palms(trees, group, shade, low);
  finish();
  const points = new T.BufferGeometry();
  points.setAttribute('position', new T.Float32BufferAttribute(lights, 3));
  const sprites = new T.Points(
    points,
    new T.ShaderMaterial({
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      vertexShader:
        'void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(1250./-p.z,3.,110.);gl_Position=projectionMatrix*p;}',
      fragmentShader:
        'void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.53,.185,.58*pow(max(0.,1.-d*2.),3.));}',
    }),
  );
  group.add(sprites);
  return cull;
}
function pier(group) {
  const base = batches(group),
    wheel = new T.Group(),
    w = batches(wheel);
  group.add(wheel);
  wheel.position.set(-62, 24, -100);
  wheel.rotation.y = 0.37;
  for (const s of [-1, 1]) {
    base.box(white, -62 + 6.2 * s, 12, -100, 1.1, 27, 0.98, s * 0.474);
    base.box(ink, -81, 0.62, -100 + s * 6.87, 100, 0.13, 0.14);
    for (let i = 0; i < 25; i++) base.pole(ink, -130 + i * 4, 0.32, -100 + s * 6.87, 0.105, 0.64, 0.105);
  }
  for (let i = 0; i < 40; i++) {
    const a = (tau * i) / 40,
      c = Math.cos(a),
      s = Math.sin(a);
    w.lit(i % 2 ? 0xff8ed5 : 0xffe8a4, c * 20, s * 20, 0, 0.31, 3.23, 0.5, a);
    w.box(white, 10 * c, 10 * s, 0, 20, 0.126, 0.16, a);
    if (i % 2 === 0) {
      w.box(ink, 19 * c, 19 * s, 0, 1.95, 1.9, 2.9, a);
      w.lit(0xff646d, 19 * c, 19 * s, 0, 1.27, 1.21, 2.96, a);
    }
  }
  w.lit(0xfeabd2, 0, 0, 0, 2.7, 2.7, 2.7);
  for (let j = 0; j < 12; j++) {
    const x = -61 - rnd(j + 11) * 218,
      z = rnd(j + 7) * 730 - 365;
    if (Math.abs(z + 100) < 25) continue;
    base.box(white, x, 0.46, z, 2.38, 0.86, 6.15);
    base.pole(ink, x, 4.37, z, 0.08, 8.72, 0.08);
    base.box(j % 2 ? gold : coral, x - 0.78, 4.36, z, 1.53, 6.38, 0.088, -0.157);
  }
  w.finish();
  base.finish();
  return wheel;
}
export function bayScene(world) {
  const group = new T.Group(),
    block = world.blocks.get('bay');
  world.scene.add(group);
  const can = canvas(2048, 2048),
    shade = can.getContext('2d');
  shade.scale(2, 2);
  shade.translate(100, 512);
  const texture = new T.CanvasTexture(can);
  texture.flipY = false;
  const u = {
    ...world.uniforms,
    shade: { value: texture },
    wet: { value: 1 },
    reflecting: { value: 0 },
    mirror: { value: null },
    reflectMatrix: { value: new T.Matrix4() },
  };
  skyline(block, group, u, shade);
  const cull = promenade(group, block, shade, world.low);
  const wheel = pier(group);
  const sky = new T.Mesh(
    new T.SphereGeometry(1, 32, 16),
    new T.ShaderMaterial({
      uniforms: u,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: skyVert,
      fragmentShader: skyFrag,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 9;
  group.add(sky);
  const field = new T.Mesh(
    new T.PlaneGeometry(6400, 6400).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({ uniforms: u, vertexShader: worldVert, fragmentShader: surfaceFrag }),
  );
  group.add(field);
  const fleet = traffic(group, world.low),
    crowd = promenadeCrowd(group, world.low);
  const copy = new T.PerspectiveCamera(),
    target = world.low ? null : new T.WebGLRenderTarget(world.high ? 768 : 448, world.high ? 432 : 252);
  let last = -1,
    lag = 0,
    lastDusk;
  function draw(renderer, cam, dt) {
    cull(cam);
    const time = u.elapsed.value;
    wheel.rotation.z = time * 0.078;
    fleet.update(world, time);
    crowd(world, time);
    if (!target || cam.position.y > 35 || (!u.wet.value && cam.position.x > 65)) {
      u.reflecting.value = 0;
      return;
    }
    lag = T.MathUtils.clamp(lag + (dt > 0.036 ? 1 : -0.3), 0, 12);
    if (
      last >= 0 &&
      lastDusk === u.dusk.value &&
      time - last < (lag > 6 ? 0.16 : 0.046) &&
      u.reflecting.value
    )
      return;
    last = time;
    lastDusk = u.dusk.value;
    copy.copy(cam);
    copy.position.y *= -1;
    copy.rotation.x *= -1;
    copy.rotation.z *= -1;
    copy.updateMatrixWorld();
    u.reflectMatrix.value.multiplyMatrices(copy.projectionMatrix, copy.matrixWorldInverse);
    field.visible = false;
    const old = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.render(world.scene, copy);
    } finally {
      renderer.setRenderTarget(old);
      field.visible = true;
    }
    u.mirror.value = target.texture;
    u.reflecting.value = 1;
  }
  function dispose() {
    group.removeFromParent();
    target?.dispose();
    texture.dispose();
    group.traverse((o) => {
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
  }
  return { draw, dispose, wet: u.wet, blocked: fleet.blocked, units: fleet.units };
}
