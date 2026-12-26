import * as T from 'three';
import { grade, roadPoint, bend } from './terrain-features.js';

export const random = (seed) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
// Each batch has just one draw call per shape and material.
const shapes = {
  box: () => new T.BoxGeometry(),
  ball: () => new T.IcosahedronGeometry(0.5, 1),
  leaf: () => new T.IcosahedronGeometry(0.5, 0),
  cylinder: () => new T.CylinderGeometry(0.5, 0.5, 1, 10),
  spike: () => new T.ConeGeometry(0.5, 1, 8),
  roof: () => new T.ConeGeometry(0.707, 1, 4).rotateY(Math.PI / 4),
};
export class Batch {
  constructor() {
    this.parts = new Map();
    this.frame = new T.Matrix4();
  }
  at(x = 0, y = 0, z = 0, yaw = 0, scale = 1) {
    this.frame
      .makeRotationY(yaw)
      .scale(new T.Vector3(scale, scale, scale))
      .setPosition(x, y, z);
  }
  add(kind, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, lit = false) {
    const k = kind + (lit ? '*' : '');
    if (!this.parts.has(k)) this.parts.set(k, []);
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
    m.scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z)
      .premultiply(this.frame);
    this.parts.get(k).push([m, color]);
  }
  rod(color, a, b, width, kind = 'cylinder') {
    const v = new T.Vector3(...a),
      w = new T.Vector3(...b);
    const dir = w.clone().sub(v),
      h = dir.length();
    const rot = new T.Euler().setFromQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()),
      'YXZ',
    );
    this.add(kind, color, ...v.lerp(w, 0.5).toArray(), width, h, width, rot.x, rot.y, rot.z);
  }
  build(root) {
    for (const [key, list] of this.parts) {
      const lit = key.endsWith('*');
      const g = shapes[key.replace('*', '')]();
      const mat = lit ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial({ flatShading: true });
      const mesh = new T.InstancedMesh(g, mat, list.length);
      const color = new T.Color();
      list.forEach(([m, c], i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, color.set(c));
      });
      root.add(mesh);
    }
  }
}
export function dispose(root) {
  if (!root) return;
  root.removeFromParent();
  const resources = new Set();
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) resources.add(o.geometry);
    if (o.material) resources.add(o.material);
  });
  resources.forEach((r) => r.dispose());
}

// Move the eye along the same curve and grade used by the asphalt and lane paint.
export function drivePose(road, s) {
  const p = roadPoint(road, s, 0.144),
    t = roadPoint(road, s + 1.4, 0.144);
  return {
    ...p,
    y: grade(road, s) + 0.196,
    yaw: Math.atan2(t.x - p.x, p.z - t.z),
    pitch: Math.atan2(grade(road, s + 1.4) - grade(road, s), 1.4) - 0.055,
  };
}
function tunnel(batch, road) {
  batch.at(road.x, road.low, road.z, -Math.atan2(road.q, road.c));
  const box = (...a) => batch.add('box', ...a);
  for (const side of [-1, 1]) {
    box(0x484f56, 0, 0.155, side * 0.59, 12.6, 0.52, 0.16);
    box(0xc99c58, 0, 0.2, side * 0.505, 12.6, 0.034, 0.01);
    box(0xffd288, 0, 0.48, side * 0.442, 12.6, 0.016, 0.016, 0, 0, 0, true);
    for (let i = -6; i <= 6; i++) {
      box(0x75767a, i, 0.16, side * 0.505, 0.055, 0.35, 0.036);
      box(0xffeac0, i, 0.57, side * 0.4, 0.44, 0.024, 0.056, 0, 0, 0, true);
    }
  }
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.5) * Math.PI) / 20;
    const y = Math.sin(a),
      z = Math.cos(a);
    box(i % 2 ? 0x424348 : 0x48484d, 0, 0.31 + 0.6 * y, 0.6 * z, 12.55, 0.129, 0.18, -a);
    for (const side of [-1, 1])
      box(i % 2 ? 0xada596 : 0x988f85, side * 6.27, 0.31 + 0.62 * y, 0.62 * z, 0.34, 0.13, 0.238, -a);
  }
  for (const side of [-1, 1])
    for (const edge of [-1, 1]) {
      box(0x999389, side * 6.27, 0.115, edge * 0.62, 0.34, 0.405, 0.245);
      for (let i = 0; i < 4; i++)
        box(i % 2 ? 0xf4b42b : 0x272932, side * 6.45, i * 0.075 + 0.043, edge * 0.59, 0.022, 0.076, 0.134);
    }
}
function town(b, r, road, rand, station) {
  const p = roadPoint(road, station),
    y = grade(road, station);
  const rot = -Math.atan2(road.q, road.c) - Math.atan((bend(station + 0.1) - bend(station - 0.1)) * 5);
  const side = rand() > 0.5 ? 1 : -1;
  const branch = { station, side, points: [p], homes: [] };
  function project(x, d) {
    return { x: p.x + x * Math.cos(rot) + d * Math.sin(rot), z: p.z - x * Math.sin(rot) + d * Math.cos(rot) };
  }
  // Side streets with a paved sidewalk and two compact housing blocks.
  b.at(p.x, y, p.z, rot);
  let last = [0, -0.02, side * 0.4];
  for (let i = 0; i < 6; i++) {
    const z = side * (1 + i * 0.7);
    const at = (x, d) =>
      r.get(p.x + x * Math.cos(rot) + d * Math.sin(rot), p.z - x * Math.sin(rot) + d * Math.cos(rot));
    const floor = at(0, z);
    if (floor < 0.12 || Math.abs(floor - last[1] - y) > 0.57) break;
    const next = [0, Math.max(floor - y + 0.045, last[1] - 0.12), z];
    const dy = next[1] - last[1],
      dz = next[2] - last[2];
    b.add(
      'box',
      0x6c6860,
      0,
      (next[1] + last[1]) / 2,
      (z + last[2]) / 2,
      0.39,
      0.076,
      Math.hypot(dy, dz) + 0.035,
      -Math.atan(dy / dz),
    );
    last = next;
    branch.points.push(project(0, z));
    for (const flank of [-1, 1]) {
      if (rand() < 0.16) continue;
      const x = flank * (0.55 + rand() * 0.14);
      const base = at(x, z);
      if (base < 0.12 || Math.abs(base - floor) > 0.32) continue;
      branch.homes.push(project(x, z));
      const h = 0.22 + rand() * 0.43;
      const color = [0xae643f, 0x613f32, 0x384a54, 0x816553][Math.floor(rand() * 4)];
      const top = base - y + h;
      b.add('box', 0xd0c0a2, x, top - h / 2 - 0.1, z, 0.43, h + 0.2, 0.44);
      b.add('roof', color, x, top + 0.08, z, 0.52, 0.18, 0.53);
      b.add('box', 0x7d6660, x + 0.097, top + 0.14, z + 0.067, 0.064, 0.2, 0.063);
      for (let j = 0; j < 2; j++)
        for (let k = 0; k < 2; k++) {
          b.add(
            'box',
            0x354457,
            x + (0.09 - j * 0.18),
            top - 0.1 - k * 0.16,
            z - side * 0.222,
            0.085,
            0.085,
            0.009,
          );
          b.add(
            'box',
            0x445158,
            x - flank * 0.216,
            top - 0.1 - k * 0.16,
            z + 0.108 - j * 0.216,
            0.008,
            0.087,
            0.089,
          );
        }
    }
  }
  if (branch.points.length > 1) road.branches.push(branch);
}
export function roads(r, group) {
  const b = new Batch(),
    positions = [],
    colors = [];
  const shade = new T.Color();
  for (const road of r.roads) {
    const rand = random(3241 + Math.round(road.x * 63 + road.z * 4327));
    const rot = -Math.atan2(road.q, road.c);
    if (road.tunnel) tunnel(b, road);
    road.branches = [];
    if (Math.abs(r.frame.point(road.x, road.z).y) < 0.92) {
      for (const s of [-28, -23, -18, -13, 13, 18, 23, 28]) town(b, r, road, rand, s);
    }
    for (let i = 0; i < 256; i++) {
      const s = -32 + i * 0.25,
        t = s + 0.25;
      const dark = road.tunnel ? T.MathUtils.smoothstep(Math.abs(s), 4.9, 6.6) : 1;
      function strip(left, right, color, lift = 0, sink = 0) {
        shade.set(color).multiplyScalar(0.48 + dark * 0.52);
        for (const f of [0, 1, 2, 2, 1, 3]) {
          const a = f < 2 ? s : t;
          const p = roadPoint(road, a, f % 2 ? right : left);
          positions.push(p.x, grade(road, a) + lift - (f % 2 ? sink : 0), p.z);
          colors.push(shade.r, shade.g, shade.b);
        }
      }
      strip(-0.43, 0.43, 0x43474b);
      strip(-0.43, -0.43, 0x787571, 0, 0.095);
      strip(0.43, 0.43, 0x787571, 0, 0.095);
      if (i % 4 < 2) strip(-0.011, 0.011, 0xffcb62, 0.006);
      for (const edge of [-1, 1]) {
        if (road.branches.some((a) => a.side === edge && Math.abs(a.station - s - 0.125) < 0.38)) continue;
        strip(edge * 0.328, edge * 0.344, 0xe8e9dc, 0.005);
        const point = roadPoint(road, s, edge * 0.405);
        if (road.tunnel && Math.abs(s) < 6.6) continue;
        const end = roadPoint(road, t, edge * 0.405);
        const h = grade(road, s);
        b.at();
        b.rod(0x9a9c9a, [point.x, h + 0.096, point.z], [end.x, grade(road, t) + 0.096, end.z], 0.026, 'box');
        if (i % 3 === 0) {
          b.add('box', 0x565960, point.x, h + 0.05, point.z, 0.029, 0.114, 0.029);
          b.add('box', 0xffb948, point.x, h + 0.11, point.z, 0.046, 0.025, 0.045, 0, rot, 0, true);
        }
      }
      if (i % 4 === 0 && (!road.tunnel || Math.abs(s) > 6)) {
        const p = roadPoint(road, s);
        const h = grade(road, s),
          floor = r.get(p.x, p.z);
        b.at(p.x, h, p.z, rot);
        if (h - floor > 0.2) {
          b.add('box', 0x878882, 0, -(h - floor) / 2 - 0.1, 0, 0.24, h - floor + 0.14, 0.55);
          b.add('box', 0xa29e99, 0, -0.136, 0, 0.39, 0.107, 0.834);
        }
        if (i % 16 === 0 && !road.branches.some((a) => Math.abs(a.station - s) < 0.8)) {
          b.add('cylinder', 0x707474, 0, 0.36, 0.424, 0.022, 0.77, 0.022);
          b.add('box', 0x6c777d, 0, 0.74, 0.32, 0.03, 0.035, 0.22);
          b.add('box', 0xffe7ac, 0, 0.72, 0.232, 0.06, 0.012, 0.1, 0, 0, 0, true);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  // Add asphalt grain near the camera without aliasing at long distances.
  const asphalt = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  asphalt.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 roadPos;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nroadPos=position;');
    shader.fragmentShader =
      'varying vec3 roadPos;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 grain=floor(roadPos.xz*355.);
      float grit=fract(52.982*fract(dot(grain,vec2(.06711056,.00583715))));
      float fade=1.-smoothstep(1.,9.,length(cameraPosition-roadPos));
      diffuseColor.rgb*=1.+fade*(grit-.5)*.48;
      diffuseColor.rgb+=vec3(.018,.015,.011)*fade;
    `,
      );
  };
  group.add(new T.Mesh(g, asphalt));
  b.build(group);
}

// Ballistic ejecta and drifting ash share the crater clock with the land shader.
export function eruptions(r, parent) {
  const effects = [];
  for (const v of r.vents) {
    const root = new T.Group();
    root.position.set(v.x, v.rim, v.z);
    parent.add(root);
    const lava = new T.Mesh(new T.CircleGeometry(2.65, 48), new T.MeshBasicMaterial({ color: 0xff6610 }));
    lava.rotation.x = -Math.PI / 2;
    lava.position.y = -0.88;
    root.add(lava);
    const smoke = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 disc;
        varying vec3 tint;
        void main(){
          vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
          center.xy+=position.xy*length(instanceMatrix[0].xyz);
          disc=position.xy;
          tint=instanceColor;
          gl_Position=projectionMatrix*center;
        }`,
      fragmentShader: `
        varying vec2 disc;
        varying vec3 tint;
        float hash(vec2 u){
          vec3 p=fract(u.xyx*vec3(.1031,.103,.0973));
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z);
        }
        float cloud(vec2 p){
          vec2 i=floor(p),f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
        }
        void main(){
          vec2 p=disc*3.+tint.r*143.;
          float n=.54*cloud(p)+.27*cloud(p*2.1)+.13*cloud(p*4.3)+.06*cloud(p*9.);
          float a=1.-smoothstep(.02,.98,length(disc)+.47*(n-.5));
          gl_FragColor=vec4(tint+.18*n,.54*a);
        }`,
    });
    const ash = new T.InstancedMesh(new T.PlaneGeometry(2, 2), smoke, 38);
    const sparks = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial(), 120);
    ash.frustumCulled = sparks.frustumCulled = false;
    root.add(ash, sparks);
    const rand = random(3502),
      tmp = new T.Object3D(),
      color = new T.Color();
    const plume = Array.from({ length: ash.count }, (_, i) => {
      ash.setColorAt(i, color.setScalar(0.06 + rand() * 0.14));
      return [rand() * 6.28, rand() * 0.9, rand() * 0.4 + 0.65];
    });
    const debris = Array.from({ length: sparks.count }, (_, i) => {
      sparks.setColorAt(i, color.set(rand() < 0.28 ? 0xff5210 : 0xffc134));
      return [rand() * 6.28, 0.4 + rand() * 0.65, rand() * 0.08 + 0.04];
    });
    effects.push((time, p) => {
      root.visible = Math.hypot(v.x - p.x, v.z - p.z) < 146;
      if (!root.visible) return;
      const power = (0.5 + 0.5 * Math.sin(time * 0.69)) ** 4;
      lava.material.color.setRGB(1, 0.075 + 0.36 * power, 0.007);
      for (let i = 0; i < ash.count; i++) {
        const f = (time * 0.083 + i / ash.count) % 1,
          [a, w, size] = plume[i];
        const radius = (1 + f * 4) * w;
        tmp.position.set(Math.cos(a + f) * radius + f * f * 8, f * 17, Math.sin(a + f) * radius + f * f * 3);
        tmp.scale.setScalar(size * (1.05 + 6 * f) * (1 - f ** 6));
        tmp.rotation.set(a + time * 0.06, f * 2, a);
        tmp.updateMatrix();
        ash.setMatrixAt(i, tmp.matrix);
      }
      ash.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < sparks.count; i++) {
        const [a, w, size] = debris[i],
          f = (time * 0.59 + i / sparks.count) % 1;
        const burst = (0.5 + 0.5 * Math.sin((time - f / 0.59) * 0.69)) ** 4;
        const radius = 0.35 + f * w * (3.6 + burst * 4);
        tmp.position.set(
          Math.cos(a) * radius,
          -0.8 + 4 * f * (1 - f) * w * (2.2 + burst * 7 * v.pressure) - 1.4 * f,
          Math.sin(a) * radius,
        );
        tmp.scale.setScalar(size * (1 + burst));
        tmp.updateMatrix();
        sparks.setMatrixAt(i, tmp.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
    });
  }
  return (t, p) => effects.forEach((fn) => fn(t, p));
}
