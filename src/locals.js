import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { offset, heading, distance } from './roam.js';

const pi = Math.PI,
  navy = 0x162539,
  white = 0xf9fcfb,
  flame = 0xff5724,
  teal = 0x18c5ae;
function kit() {
  const pieces = [];
  function add(g, color, x, y, z) {
    const c = new T.Color(color),
      a = new Float32Array(g.attributes.position.count * 3);
    for (let j = 0; j < a.length; j += 3) c.toArray(a, j);
    g.setAttribute('color', new T.BufferAttribute(a, 3));
    g.translate(x, y, z);
    pieces.push(g.index ? g.toNonIndexed() : g);
  }
  function box(c, x, y, z, w, h, d, rz = 0, rx = 0) {
    add(new T.BoxGeometry(w, h, d).rotateZ(rz).rotateX(rx), c, x, y, z);
  }
  function oval(c, x, y, z, w, h, d) {
    add(new T.SphereGeometry(1, 14, 10).scale(w, h, d), c, x, y, z);
  }
  function tube(c, x, y, z, top, bottom, h, rx = 0, rz = 0) {
    add(new T.CylinderGeometry(top, bottom, h, 16).rotateX(rx).rotateZ(rz), c, x, y, z);
  }
  function finish() {
    return new T.Mesh(
      mergeGeometries(pieces),
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    );
  }
  return { add, box, oval, tube, finish };
}
function propPlane() {
  const { box, oval, tube, finish } = kit();
  oval(white, 0, 0, 0, 0.85, 0.83, 3.33);
  oval(navy, 0, 0.53, -0.53, 0.742, 0.692, 1.53);
  tube(flame, 0, 0, -2.63, 0.58, 0.49, 0.76, pi / 2);
  oval(white, 0, 0, -3.12, 0.29, 0.29, 0.32);
  tube(white, 0, 0.21, 3.27, 0.215, 0.82, 4.76, pi / 2);
  oval(flame, 0, 1.07, 4.97, 0.11, 1.3, 0.88);
  box(white, 0, 1.36, 4.98, 0.23, 0.26, 1.46);
  oval(white, 0, 0.68, 4.64, 2.27, 0.105, 0.68);
  for (const s of [-1, 1]) {
    box(flame, s * 0.72, 0.01, 0.18, 0.127, 0.148, 3.32);
    box(white, s * 0.67, 0.67, -0.95, 0.09, 1.09, 0.09, 0, -0.39);
    box(white, s * 3.05, -0.12, 0, 5.4, 0.184, 1.68, s * 0.085);
    oval(white, s * 3, -0.12, -0.7, 2.83, 0.16, 0.32);
    box(flame, s * 5.76, 0.118, 0, 1, 0.18, 1.68, s * 0.085);
    box(navy, s * 5.04, 0.062, 0, 0.13, 0.195, 1.69, s * 0.085);
    oval(flame, s * 6.19, 0.16, 0, 0.21, 0.11, 0.84);
    box(navy, s * 3.54, 0.01, 0.51, 3.38, 0.03, 0.06, s * 0.085);
    tube(navy, s * 1.14, -0.57, 0.18, 0.06, 0.06, 1.15, 0, -s * 0.27);
    oval(navy, s * 1.29, -1.05, 0.18, 0.14, 0.316, 0.35);
    oval(flame, s * 1.29, -0.963, 0.18, 0.165, 0.221, 0.48);
    oval(flame, s * 2.03, 0.69, 4.64, 0.32, 0.09, 0.39);
  }
  const plane = finish(),
    blade = kit();
  for (let j = 0; j < 3; j++)
    blade.add(new T.BoxGeometry(0.145, 1.37, 0.065).translate(0, 0.76, 0).rotateZ((j * 2 * pi) / 3), navy, 0, 0, 0);
  const prop = blade.finish();
  prop.position.z = -3.053;
  plane.add(prop);
  return { plane, prop };
}
function launch() {
  const { box, oval, tube, finish, add } = kit();
  const sections = [
    [-3, 0.04, 0.92],
    [-2, 0.83, 0.78],
    [-1, 1.09, 0.63],
    [1.25, 1.1, 0.59],
    [2.45, 1, 0.59],
  ];
  for (const s of [-1, 1]) {
    for (let i = 1; i < sections.length; i++) {
      const [a, b] = sections.slice(i - 1, i + 1);
      const hull = ([z, w, y], u) => [w * s * (0.6 + 0.4 * u), -0.2 + (y + 0.2) * u, z];
      for (const [from, to, c] of [
        [0, 0.67, navy],
        [0.67, 0.81, teal],
        [0.81, 1, white],
      ]) {
        const g = new T.PlaneGeometry(1, 1);
        [hull(a, from), hull(b, from), hull(a, to), hull(b, to)].forEach((v, n) =>
          g.attributes.position.setXYZ(n, ...v),
        );
        g.computeVertexNormals();
        add(g, c, 0, 0, 0);
      }
      const g = new T.PlaneGeometry(1, 1);
      [[0, a[2], a[0]], hull(a, 1), [0, b[2], b[0]], hull(b, 1)].forEach((v, n) =>
        g.attributes.position.setXYZ(n, ...v),
      );
      g.computeVertexNormals();
      add(g, white, 0, 0, 0);
    }
    box(navy, s * 0.85, 0.91, -0.47, 0.04, 0.54, 0.9);
    box(0xc1804d, s * 0.36, 0.81, 0.41, 0.56, 0.38, 0.5);
    box(0xe6ac79, s * 0.36, 0.97, 0.6, 0.55, 0.57, 0.15, 0, 0.13);
    tube(white, s * 0.86, 1.28, 0.16, 0.032, 0.032, 1.43, -0.18);
  }
  box(navy, 0, 0.93, -0.97, 1.77, 0.65, 0.072, 0, 0.456);
  box(teal, 0, 1.99, 0.06, 1.99, 0.135, 1.76);
  box(white, 0, 1.91, 0.06, 1.91, 0.071, 1.72);
  box(0xbb805a, 0, 0.594, 1.69, 1.73, 0.032, 1.32);
  for (let i = -5; i <= 5; i++) box(0x644733, i * 0.15, 0.613, 1.69, 0.012, 0.005, 1.3);
  box(white, 0, 0.35, 2.41, 1.88, 0.49, 0.09);
  box(navy, 0, 0.52, 2.54, 0.58, 0.78, 0.508);
  oval(navy, 0, 0.88, 2.54, 0.292, 0.153, 0.26);
  box(teal, 0, 0.74, 2.807, 0.55, 0.083, 0.012);
  const boat = finish(),
    wake = new T.Group();
  const foam = new T.MeshBasicMaterial({ color: 0xd9fdff, transparent: true, opacity: 0.56, depthWrite: false });
  for (const s of [-1, 1])
    for (let j = 0; j < 24; j++) {
      const t = j / 24;
      const dot = new T.Mesh(new T.CircleGeometry(1, 8).rotateX(-pi / 2), foam);
      dot.position.set(s * (0.79 + 1.7 * t + 0.125 * Math.sin(j * 4)), 0.061, 1 + 6.3 * t);
      dot.scale.set(0.19 + 0.25 * t, 0.01, 0.47);
      wake.add(dot);
    }
  const batch = new T.InstancedMesh(wake.children[0].geometry, foam, wake.children.length);
  wake.children.forEach((d, i) => {
    d.updateMatrix();
    batch.setMatrixAt(i, d.matrix);
  });
  return { boat, wake: batch };
}
function person(index) {
  const { box, oval, tube, finish } = kit();
  const skins = [0xcb8861, 0x834528, 0xffbb94, 0x995635],
    skin = skins[index % 4],
    hair = [0x55311c, 0x221d20, 0x361d16, 0xda9349][index % 4];
  const top = [0xffb127, 0x0cb4ad, 0x4286d1, 0xf07865, 0xa393df, 0xdbdfdc][index % 6];
  const pants = [0x20374c, 0x293043, 0x786353][index % 3];
  tube(top, 0, 1.15, 0, 0.223, 0.181, 0.551);
  oval(top, 0, 1.374, 0, 0.243, 0.119, 0.182);
  tube(skin, 0, 1.49, 0, 0.076, 0.08, 0.16);
  oval(skin, 0, 1.648, 0, 0.132, 0.173, 0.133);
  oval(hair, 0, 1.723, 0.021, 0.145, 0.122, 0.146);
  oval(hair, 0, 1.645, 0.087, 0.131, 0.147, 0.082);
  if (index % 2 === 0) oval(hair, 0, 1.76, 0.134, 0.092, 0.101, 0.102);
  else {
    oval(navy, 0, 1.775, 0, 0.15, 0.088, 0.151);
    oval(navy, 0, 1.752, -0.11, 0.151, 0.018, 0.123);
  }
  box(white, 0, 1.264, -0.19, 0.07, 0.091, 0.049);
  for (const s of [-1, 1]) {
    oval(skin, s * 0.128, 1.637, 0, 0.023, 0.038, 0.022);
    box(navy, s * 0.054, 1.663, -0.124, 0.092, 0.046, 0.026);
    box(navy, s * 0.086, 1.333, -0.176, 0.036, 0.24, 0.034, s * -0.26);
  }
  box(navy, 0, 1.667, -0.13, 0.055, 0.009, 0.008);
  oval(skin, 0, 1.627, -0.126, 0.022, 0.029, 0.027);
  box(0x87402c, 0, 1.58, -0.122, 0.057, 0.012, 0.01);
  oval(pants, 0, 0.896, 0, 0.204, 0.124, 0.153);
  const body = finish(),
    limbs = [];
  for (const s of [-1, 1]) {
    const arm = kit(),
      leg = kit();
    arm.tube(top, 0, -0.129, 0, 0.077, 0.065, 0.319);
    arm.oval(top, 0, 0, 0, 0.08, 0.091, 0.082);
    arm.tube(skin, 0, -0.427, -0.035, 0.058, 0.039, 0.297, 0.23);
    arm.oval(skin, 0, -0.602, -0.078, 0.05, 0.085, 0.052);
    leg.tube(pants, 0, -0.403, 0, 0.1, 0.063, 0.787);
    leg.box(navy, 0, -0.798, -0.043, 0.144, 0.1, 0.246);
    leg.box(white, 0, -0.851, -0.043, 0.15, 0.036, 0.249);
    const a = arm.finish(),
      l = leg.finish();
    a.position.set(s * 0.21, 1.37, 0);
    a.rotation.z = s * 0.119;
    l.position.set(s * 0.1, 0.873, 0);
    body.add(a, l);
    limbs.push(a, l);
  }
  const shade = new T.Mesh(
    new T.CircleGeometry(0.42, 12).rotateX(-pi / 2),
    new T.MeshBasicMaterial({ color: 0x141422, transparent: true, opacity: 0.36, depthWrite: false }),
  );
  shade.position.set(0.08, 0.025, -0.051);
  body.add(shade);
  return { body, limbs };
}
function marker(mode) {
  const k = kit();
  if (mode === 'plane') {
    k.add(new T.TorusGeometry(13, 0.53, 8, 56), flame, 0, 0, 0);
    for (let i = 0; i < 8; i++)
      k.add(new T.TorusGeometry(13, 0.55, 8, 8, 0.21).rotateZ((i * pi) / 4), white, 0, 0, 0);
  } else if (mode === 'boat') {
    k.tube(flame, 0, 0.47, 0, 0.49, 0.715, 0.94);
    k.tube(white, 0, 1.01, 0, 0.41, 0.5, 0.21);
    k.tube(flame, 0, 1.4, 0, 0.24, 0.41, 0.59);
    k.oval(white, 0, 1.78, 0, 0.19, 0.19, 0.19);
  } else if (mode === 'walk') {
    k.box(white, 0, 1.23, 0, 0.9, 0.63, 0.06);
    k.box(teal, 0, 1.23, 0, 0.81, 0.52, 0.08);
    k.oval(0xffd45a, 0.18, 1.32, 0, 0.098, 0.098, 0.049);
    k.box(white, 0, 1.12, 0, 0.66, 0.048, 0.09);
    k.box(flame, 0, 1.55, 0, 0.91, 0.07, 0.09);
  } else {
    for (const s of [-1, 1]) {
      k.tube(flame, s * 3.23, 1.66, 0, 0.075, 0.075, 3.3);
      k.box(white, s * 3.23, 3, 0, 0.33, 1.4, 0.14);
      k.box(flame, s * 3.23, 3, 0, 0.34, 0.53, 0.15);
    }
    k.box(teal, 0, 0.044, 0, 6.44, 0.048, 0.48);
  }
  const m = k.finish();
  m.material.emissive.setHex(0x60300c);
  return m;
}
export function locals() {
  const root = new T.Group(),
    { boat, wake } = launch(),
    { plane, prop } = propPlane();
  const cast = Array.from({ length: 8 }, (_, i) => person(i));
  const marks = Object.fromEntries(['car', 'walk', 'boat', 'plane'].map((id) => [id, marker(id)]));
  const sky = new T.HemisphereLight(0xfff8ef, 0x9da4bf, 1.84),
    sun = new T.DirectionalLight(0xffefd8, 2.05);
  sun.position.set(-0.82, 1, 0.43);
  root.add(sky, sun, boat, wake, plane, ...Object.values(marks), ...cast.map((p) => p.body));
  function arrange(w) {
    const p = w.mode === 'walk' ? w.car : w.parked,
      road = w.network.nearest(p.x, p.z);
    if (!road) {
      for (const npc of cast) npc.ok = false;
      w.center = { ...p };
      return;
    }
    const center = { x: road.x, z: road.z, yaw: p.yaw };
    const side = w.left ? -1 : 1;
    cast.forEach((npc, i) => {
      const edge = (road.r.width * 0.5 + 0.28) * side * (i % 3 === 2 ? -1 : 1);
      const base = offset(center, [6, 11, 13, 22, 38, 54, 69, 89][i], edge);
      npc.base = base;
      npc.ok = w.terrain.walkable(base);
      if (i < 2 && !npc.ok) {
        for (const d of [5, 3, 7, 10, 14]) {
          const q = offset(center, d, i === 0 ? edge : -edge);
          if (w.terrain.walkable(q)) {
            npc.ok = true;
            npc.base = q;
            break;
          }
        }
      }
    });
    w.center = { ...p };
  }
  function update(w, dt) {
    const p = w.car,
      time = w.uniforms.elapsed.value,
      fly = w.mode === 'plane',
      sail = w.mode === 'boat';
    if (!w.center || (!fly && !sail && distance(p, w.center) > 102)) {
      if (w.mode === 'car') w.parked = { ...p };
      arrange(w);
    }
    sky.intensity = w.uniforms.dusk.value ? 1.03 : 1.84;
    sky.color.setHex(w.uniforms.dusk.value ? 0xffb884 : 0xfff8ef);
    w.contact = null;
    cast.forEach(({ body, limbs, base, ok }, i) => {
      body.visible = !!ok && !fly && (!w.low || i < 4);
      if (!body.visible) return;
      const point = offset(base, i < 2 ? 0 : Math.sin(time * 0.235 + i) * 6);
      if (!w.terrain.walkable(point)) {
        body.visible = false;
        return;
      }
      const range = distance(p, point);
      if (range > 115) {
        body.visible = false;
        return;
      }
      body.position.set(point.x, 0, point.z);
      body.rotation.y = -(i < 2 ? heading(point, p) : base.yaw + (Math.cos(time * 0.235 + i) < 0 ? pi : 0));
      const stride = i < 2 ? 0 : Math.sin(time * 6 + i) * 0.43;
      limbs.forEach((limb, n) => (limb.rotation.x = [stride, -stride, -stride, stride][n]));
      if (i < 2 && range < 16) {
        limbs[0].rotation.x = 2.24 + 0.28 * Math.sin(time * 4);
        limbs[0].rotation.z = -0.58 + 0.18 * Math.sin(time * 4);
      } else limbs[0].rotation.z = -0.119;
      if (i < 2 && range < 9 && (!w.contact || w.contact.range > range))
        w.contact = { name: i ? 'Max' : 'Jo', range, point };
    });
    boat.visible = wake.visible = sail;
    plane.visible = fly;
    if (sail) {
      boat.position.set(p.x, 0.03 + Math.sin(time * 2.6) * 0.045, p.z);
      boat.rotation.set(0.025 * Math.sin(time * 2.6) + p.speed * 0.003, -p.yaw, -p.steer * 0.085, 'YXZ');
      wake.position.set(p.x, 0, p.z);
      wake.rotation.y = -p.yaw;
      wake.material.opacity = Math.min(0.64, Math.abs(p.speed) * 0.045);
    }
    if (fly) {
      plane.position.set(p.x, p.y, p.z);
      plane.rotation.set(p.pitch, -p.yaw, -p.steer * 0.48, 'YXZ');
      prop.rotation.z += dt * 34;
    }
    for (const [mode, m] of Object.entries(marks)) {
      m.visible = mode === w.job?.mode;
      if (m.visible) {
        const t = w.job.points[w.job.step];
        m.position.set(t.x, t.y || 0, t.z);
        m.rotation.y = -t.yaw + (mode === 'walk' ? Math.sin(time * 2) * 0.55 : 0);
      }
    }
  }
  return { root, update };
}
