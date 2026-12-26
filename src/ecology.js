import * as T from 'three';
import { habitat, local } from './terrain-features.js';
import { Batch, random } from './scenery.js';
const { cos, sin, PI } = Math;
const dark = 0x272323,
  ivory = 0xffedd1;
const at = (r, x, z) => Math.round((x - r.x) / r.step) + Math.round((z - r.z) / r.step) * r.n;

export function clearGround(r, x, z) {
  const k = at(r, x, z);
  if (r.river[k] > 0.18 || r.heat[k] > 0.12) return false;
  for (const road of r.roads) {
    if (Math.abs(x - road.x) > 39 || Math.abs(z - road.z) > 39) continue;
    const { s, b } = local(road, x, z);
    if (Math.abs(s) < 34 && (Math.abs(b) < 1.3 || (Math.abs(s) > 10 && Math.abs(b) < 5))) return false;
  }
  return true;
}

// Tree silhouettes and foliage layers are batched across each region.
function tree(b, kind, rand) {
  const wood = 0x654128;
  const leaf = (c, ...args) => b.add('leaf', c, ...args);
  const trunk = (a, t, w = 0.12) => b.rod(wood, a, t, w);
  if (kind === 'Ice') return;
  if (kind === 'Palm' || kind === 'Date palm') {
    trunk([0, -0.09, 0], [0.07, 1, 0], 0.083);
    for (let i = 0; i < 10; i++) {
      const a = i * PI * 0.2;
      const c = i % 2 ? 0x648a35 : 0x365e25;
      leaf(c, 0.07 + 0.28 * sin(a), 1.08, 0.28 * cos(a), 0.19, 0.083, 0.67, -0.28, a);
      leaf(c, 0.07 + 0.66 * sin(a), 1.06, 0.66 * cos(a), 0.134, 0.062, 0.3, 0.62, a);
    }
  } else if (kind === 'Acacia') {
    trunk([0, -0.1, 0], [0, 0.66, 0]);
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4,
        x = 0.45 * cos(a),
        z = 0.45 * sin(a),
        h = 0.79 + rand() * 0.25;
      trunk([0, 0.45, 0], [x, h, z], 0.057);
      leaf(i % 2 ? 0x65732b : 0x88923e, x, h, z, 0.99, 0.33, 0.88);
    }
  } else if (['Spruce', 'Larch', 'Cedar', 'Pine', 'Cypress'].includes(kind)) {
    trunk([0, -0.12, 0], [0, 0.83, 0], 0.095);
    for (let j = 0; j < 3; j++) {
      const w = (kind === 'Cypress' ? 0.48 : 0.91) - j * 0.14;
      b.add('spike', j === 2 ? 0x477343 : 0x234937, 0, 0.49 + j * 0.29, 0, w, 0.86, w);
    }
  } else {
    const gum = kind === 'Eucalyptus',
      tropical = kind === 'Kapok' || kind === 'Banyan';
    const a = gum ? 0x698161 : tropical ? 0x235b26 : 0x527632;
    const light = gum ? 0x8f9f72 : tropical ? 0x448331 : 0x76963b;
    const h = gum ? 1.43 : tropical ? 1.24 : 0.87;
    b.add('cylinder', gum ? 0xada28a : wood, 0, h * 0.43, 0, 0.136, h + 0.17, 0.136);
    for (let j = 0; j < 6; j++) {
      const x = 0.31 * cos(2.4 * j),
        z = 0.31 * sin(2.4 * j),
        y = h + 0.19 * (rand() - 0.5);
      trunk([0, h * 0.61, 0], [x, y, z], 0.065);
      leaf(j % 2 ? a : light, x, y, z, gum ? 0.55 : 0.88, 0.71, 0.77);
      if (kind === 'Banyan' && j % 2) trunk([x, -0.06, z], [x, y, z], 0.035);
    }
    leaf(light, 0, h + 0.22, 0, 0.83, 0.8, 0.87);
  }
}

function animal(kind) {
  const body = new Batch(),
    limbs = [new Batch(), new Batch()];
  const ball = (c, ...a) => body.add('ball', c, ...a);
  const rod = (...a) => body.rod(...a);
  const face = (x, y, z, size = 0.033) => {
    for (const side of [-1, 1]) ball(0x151008, x, y, side * z, size, size, size);
  };
  const root = new T.Group();
  const bird = kind === 'Macaw',
    penguin = kind === 'Penguin',
    roo = kind === 'Kangaroo';
  if (penguin) {
    ball(0x192531, 0, 0.42, 0, 0.46, 0.82, 0.43);
    ball(0xe9f1ed, 0.1, 0.38, 0, 0.34, 0.64, 0.386);
    ball(0x151a24, 0.03, 0.846, 0, 0.37, 0.368, 0.36);
    rod(0xffad42, [0.15, 0.82, 0], [0.33, 0.78, 0], 0.086, 'spike');
    for (const i of [-1, 1]) {
      ball(0xf0ae41, -0.012, 0.755, 0.146 * i, 0.189, 0.14, 0.042);
      ball(0x1e2932, 0, 0.48, 0.239 * i, 0.16, 0.55, 0.084, i * 0.46, 0, 0.23);
      ball(0xf18f2b, 0.07, 0.037, 0.104 * i, 0.26, 0.072, 0.143);
    }
    face(0.146, 0.886, 0.103);
  } else if (bird) {
    ball(0xbf2916, 0, 0, 0, 0.57, 0.25, 0.24);
    ball(0xff3817, 0.225, 0.079, 0, 0.262, 0.267, 0.255);
    face(0.304, 0.12, 0.085, 0.032);
    rod(ivory, [0.3, 0.076, 0], [0.45, 0.031, 0], 0.12, 'spike');
    rod(0x284fb1, [-0.16, 0.014, 0], [-0.87, -0.12, 0], 0.146, 'spike');
    for (const i of [-1, 1]) {
      const wing = limbs[Number(i > 0)];
      wing.add('leaf', 0xeba31b, -0.015, 0, 0.281 * i, 0.416, 0.103, 0.617);
      wing.add('leaf', 0x0860a9, -0.15, 0, 0.67 * i, 0.397, 0.083, 0.635, 0, -i * 0.32);
      for (let j = 0; j < 4; j++)
        wing.add(
          'leaf',
          0x192d66,
          -0.36 + 0.085 * j,
          0,
          (0.82 + 0.045 * j) * i,
          0.124,
          0.061,
          0.39,
          0,
          -i * 0.34,
        );
    }
  } else if (roo) {
    const fur = 0xab663c;
    ball(fur, 0, 0.64, 0, 0.47, 0.91, 0.39, 0, 0, -0.37);
    ball(fur, 0.26, 1.103, 0, 0.327, 0.285, 0.265);
    ball(0xe9be90, 0.39, 1.067, 0, 0.235, 0.154, 0.163);
    ball(dark, 0.508, 1.098, 0, 0.068, 0.066, 0.113);
    face(0.34, 1.165, 0.11);
    rod(fur, [-0.075, 0.48, 0], [-1.05, 0.053, 0], 0.246, 'spike');
    for (const s of [-1, 1]) {
      ball(fur, 0.19, 1.31, s * 0.088, 0.1, 0.292, 0.095, s * 0.34, 0, 0.34);
      ball(fur, -0.04, 0.407, s * 0.139, 0.371, 0.5, 0.225, 0, 0, -0.27);
      rod(fur, [0.027, 0.32, s * 0.14], [-0.19, 0.081, s * 0.14], 0.1);
      ball(fur, -0.013, 0.063, s * 0.14, 0.447, 0.094, 0.12);
      rod(fur, [0.19, 0.862, s * 0.159], [0.385, 0.615, s * 0.145], 0.073);
    }
  } else {
    const giraffe = kind === 'Giraffe',
      elephant = kind === 'Elephant',
      bison = kind === 'Bison',
      camel = kind === 'Camel',
      antler = kind === 'Stag' || kind === 'Caribou';
    const fur = giraffe ? 0xe7ad52 : elephant ? 0x85858a : bison ? 0x5d3d2a : camel ? 0xcb9758 : 0x9e623c;
    const h = giraffe ? 1.08 : bison ? 0.61 : elephant ? 0.749 : 0.752;
    const head = giraffe ? 2.12 : bison ? 0.69 : elephant ? 0.911 : camel ? 1.55 : 1.306;
    const thick = elephant ? 0.81 : bison ? 0.686 : 0.48;
    ball(fur, 0, h, 0, 1.12, thick, thick * 0.81);
    if (bison || camel) ball(fur, camel ? -0.12 : 0.23, h + 0.225, 0, 0.65, 0.567, 0.51);
    rod(fur, [0.327, h + 0.014, 0], [0.65, head, 0], elephant ? 0.44 : bison ? 0.45 : 0.181);
    ball(
      bison ? 0x3c2920 : fur,
      0.669,
      head,
      0,
      elephant ? 0.59 : bison ? 0.54 : 0.342,
      elephant ? 0.57 : bison ? 0.632 : 0.282,
      elephant ? 0.535 : bison ? 0.486 : 0.243,
    );
    if (!elephant) ball(bison ? 0x241915 : 0xc19267, 0.816, head - 0.075, 0, 0.277, 0.175, 0.199);
    face(
      elephant ? 0.846 : 0.749,
      head + 0.01,
      elephant ? 0.187 : bison ? 0.216 : 0.106,
      elephant ? 0.047 : 0.037,
    );
    for (const s of [-1, 1]) {
      const hip = elephant ? 0.23 : 0.154;
      for (const j of [-1, 1]) {
        const limb = limbs[Number(j * s > 0)],
          x = j * 0.33;
        limb.rod(fur, [x, h, s * hip], [x, 0.061, s * hip], elephant ? 0.214 : bison ? 0.141 : 0.077);
        limb.add('ball', dark, x + 0.014, 0.052, s * hip, 0.137, 0.112, 0.102);
      }
      if (giraffe) {
        for (let k = 0; k < 7; k++)
          ball(0x85421a, (k - 3) * 0.114, h + 0.061 * (k % 2 ? 1 : -1), s * 0.18, 0.105, 0.125, 0.04);
        for (let k = 0; k < 6; k++)
          ball(0x85421a, 0.398 + 0.044 * k, h + 0.171 + k * 0.142, s * 0.086, 0.09, 0.083, 0.042);
        rod(0x784524, [0.599, head + 0.12, s * 0.063], [0.58, head + 0.25, s * 0.069], 0.044);
      }
      if (antler) {
        rod(0xd9bf96, [0.616, head + 0.1, s * 0.065], [0.43, head + 0.52, s * 0.34], 0.042);
        for (let j = 0; j < 3; j++)
          rod(
            0xd9bf96,
            [0.59 - 0.057 * j, head + 0.16 + j * 0.105, s * (0.106 + j * 0.068)],
            [0.701 - 0.055 * j, head + 0.32 + j * 0.119, s * (0.139 + j * 0.074)],
            0.027,
          );
      }
      if (bison) rod(ivory, [0.62, 0.828, s * 0.194], [0.59, 1.04, s * 0.32], 0.108, 'spike');
      if (elephant) {
        ball(0x716e74, 0.538, 1.003, s * 0.271, 0.47, 0.623, 0.149, 0, s * 0.34, 0.19);
        rod(ivory, [0.82, 0.794, s * 0.134], [1.203, 0.57, s * 0.194], 0.084, 'spike');
      } else ball(fur, 0.579, head + 0.075, s * 0.137, 0.131, 0.078, 0.144);
    }
    if (elephant) {
      rod(fur, [0.833, 0.941, 0], [1.01, 0.298, 0], 0.153);
      rod(fur, [1, 0.341, 0], [1.161, 0.231, 0], 0.112);
    }
    rod(fur, [-0.469, h + 0.074, 0], [-0.681, h - 0.326, 0], 0.039);
    ball(dark, -0.67, h - 0.323, 0, 0.064, 0.149, 0.073);
  }
  body.build(root);
  const legs = limbs.map((l) => {
    const g = new T.Group();
    l.build(g);
    root.add(g);
    return g;
  });
  return { root, legs, bird, penguin, roo };
}
function meadow(r, cx, cz) {
  let best = -Infinity,
    spot;
  for (let i = -36; i <= 36; i += 3)
    for (let j = -36; j <= 36; j += 3) {
      const x = cx + i,
        z = cz + j,
        h = r.get(x, z);
      if (h < 0.16 || !clearGround(r, x, z)) continue;
      // Keep the approach and both foreground animals away from roads and bridges.
      if (
        !clearGround(r, x, z + 4.25) ||
        !clearGround(r, x, z + 2) ||
        !clearGround(r, x - 1, z) ||
        !clearGround(r, x + 1, z)
      )
        continue;
      let slope = 0;
      for (const [dx, dz] of [
        [0, 3],
        [0, -3],
        [3, 0],
        [-3, 0],
        [0, 6],
      ])
        slope = Math.max(slope, Math.abs(r.get(x + dx, z + dz) - h));
      const habitatScore = habitat(r, x, z);
      if (!habitatScore.residents.length) continue;
      const score = (habitatScore.joined ? 40 : 0) - 0.053 * Math.hypot(i, j) - slope * 2.3 - h * 0.27;
      if (score > best) {
        best = score;
        spot = { x, z, h, ...habitatScore };
      }
    }
  return spot;
}
export function wildlife(r, parent) {
  const groves = new Batch(),
    creatures = [];
  r.sanctuaries = [];
  const cx = r.x + 210,
    cz = r.z + 210;
  let orcas;
  if (r.get(cx, cz) < 0 && !r.geo.under(r.frame.point(cx, cz)).length) {
    // A newly formed shoal can occupy the previous route. Find the nearest
    // open channel in this patch before placing the pod.
    for (let radius = 0; radius <= 32 && !orcas; radius += 8) {
      for (let i = 0; i < (radius ? 8 : 1) && !orcas; i++)
        orcas = pod(r, parent, cx + radius * cos((i * PI) / 4), cz + radius * sin((i * PI) / 4));
    }
  }
  for (const i of [0, -1, 1])
    for (const j of [0, -1, 1]) {
      const spot = meadow(r, cx + i * 84, cz + j * 84);
      if (!spot) continue;
      r.sanctuaries.push(spot);
      const { x, z, residents } = spot;
      const rand = random(Math.floor(x * 782 + z * 351 + 12));
      const near = (spot.near = !orcas && !i && !j);
      const shadows = [];
      for (let k = 0; k < (near ? 350 : 90); k++) {
        const radius = 2.8 + rand() ** 1.6 * 26,
          a = rand() * 2 * PI;
        const px = x + radius * cos(a),
          pz = z + radius * sin(a);
        if (!clearGround(r, px, pz) || (pz > z - 1 && pz < z + 9 && Math.abs(px - x) < 3.7)) continue;
        const h = r.get(px, pz);
        if (h < 0.15 || Math.abs(r.get(px + 0.4, pz) - h) > 0.32 || h > spot.h + 2) continue;
        // When the land bridge opens, each grove spreads from its own bank.
        const origin = spot.joined ? Number(px - x + 6 * (rand() - 0.5) > 0) : 0;
        const kind = residents[origin][1];
        const size = 0.46 + rand() * 0.64;
        groves.at(px, h - 0.064, pz, rand() * 6.28, size);
        tree(groves, kind, rand);
        if (near && kind !== 'Ice' && radius < 12)
          shadows.push([px + 0.15, pz + 0.11, 0.88 * size, 0.7 * size]);
      }
      if (!near) continue;
      for (let k = 0; k < 6; k++) {
        const name = residents[k % residents.length][0];
        const obj = animal(name);
        const scale = (k < 2 ? 1 : 0.66 + rand() * 0.28) * (name === 'Giraffe' ? 0.65 : 0.89);
        obj.root.scale.setScalar(scale);
        parent.add(obj.root);
        const a = k < 2 ? (k ? 1 : -1) * (residents.length === 2 ? 1.04 : 0.84) : (k - 3.5) * 1.5;
        const px = x + a,
          pz = z - (k < 2 ? 0.1 : k * 0.609);
        if (r.get(px, pz) < 0.08 || !clearGround(r, px, pz)) {
          if (k > 1) {
            disposeAnimal(obj);
            continue;
          }
        }
        if (!obj.bird) shadows.push([px, pz, (obj.penguin ? 0.57 : 0.96) * scale, 0.51 * scale]);
        creatures.push({ ...obj, x: px, z: pz, phase: k * 1.46, scale });
      }
      understory(r, parent, spot, shadows, rand);
    }
  groves.build(parent);
  return (time, p) => {
    orcas?.(time);
    for (const o of creatures) {
      const { root, phase, legs } = o;
      root.visible = Math.hypot(o.x - p.x, o.z - p.z) < 65;
      if (!root.visible) continue;
      const f = time * 0.43 + phase;
      if (o.bird) {
        const a = f * 0.83;
        const x = o.x + 2.05 * sin(a),
          z = o.z + 1.37 * cos(a);
        root.position.set(x, Math.max(r.get(x, z), r.get(o.x, o.z)) + 1.74 + 0.31 * sin(f * 2), z);
        root.rotation.set(0.18, a, 0.09 * cos(a));
        legs[0].rotation.x = 0.68 * sin(11 * time + phase);
        legs[1].rotation.x = -legs[0].rotation.x;
      } else {
        const x = o.x + 0.14 * sin(f),
          z = o.z + 0.056 * cos(f);
        const y = r.get(x, z);
        const stride = Math.sin(time * 3.4 + phase);
        root.position.set(x, y + 0.013 + (o.roo ? 0.18 * Math.max(0, stride) : 0.013 * Math.abs(stride)), z);
        root.rotation.y = (phase % 2 > 1 ? PI : 0) - 0.33 + 0.26 * sin(f);
        root.rotation.z = o.penguin ? 0.085 * stride : 0.019 * stride;
        legs[0].rotation.z = 0.092 * stride;
        legs[1].rotation.z = -legs[0].rotation.z;
      }
    }
  };
}
function disposeAnimal(obj) {
  obj.root.removeFromParent();
  obj.root.traverse((m) => {
    if (m.isMesh) {
      m.geometry.dispose();
      m.material.dispose();
      m.dispose();
    }
  });
}

// Shadows are draped over the exact terrain triangles beneath each tree or herd.
function understory(r, parent, spot, shadows, rand) {
  const { x, z, residents } = spot;
  const polar = residents[0][1] === 'Ice';
  const dry = ['Acacia', 'Date palm', 'Eucalyptus'].includes(residents[0][1]);
  const positions = [],
    colors = [];
  if (!polar)
    for (let j = 0; j < 3400; j++) {
      const a = rand() * 6.28,
        radius = rand() ** 0.73 * 8;
      const px = x + radius * Math.cos(a),
        pz = z + radius * Math.sin(a);
      if (!clearGround(r, px, pz) || r.get(px, pz) < 0.12) continue;
      const size = 0.036 + rand() * 0.093;
      const col = new T.Color((spot.joined ? px < x : dry) ? 0xc9a14e : 0x8ba841).multiplyScalar(
        0.46 + 0.75 * rand(),
      );
      for (let i = 0; i < 6; i++) {
        const angle = rand() * 6.28;
        const u = px + 0.062 * cos(angle),
          v = pz + 0.062 * sin(angle);
        const h = r.get(u, v) - 0.013;
        const tilt = 0.075 * rand();
        positions.push(
          u - 0.016,
          h,
          v - 0.014,
          u + 0.014,
          h,
          v + 0.014,
          u + tilt * cos(angle),
          h + size * (0.55 + rand()),
          v + tilt * sin(angle),
        );
        colors.push(
          ...col.clone().multiplyScalar(0.39).toArray(),
          ...col.clone().multiplyScalar(0.69).toArray(),
          ...col.toArray(),
        );
      }
    }
  if (positions.length) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    parent.add(new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true })));
  }
  const vertices = [],
    rgba = [];
  for (const [px, pz, w, d] of shadows) {
    const steps = 10;
    for (let i = 0; i < steps; i++)
      for (let j = 0; j < steps; j++) {
        for (const k of [0, 2, 1, 1, 2, 3]) {
          const a = (2 * (i + (k % 2))) / steps - 1,
            b = (2 * (j + (k >> 1))) / steps - 1;
          const u = px + w * a,
            v = pz + d * b;
          vertices.push(u, r.get(u, v) + 0.012, v);
          rgba.push(0.004, 0.009, 0.006, 0.62 * Math.max(0, 1 - a * a - b * b) ** 2);
        }
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(rgba, 4));
  parent.add(
    new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })),
  );
}

// A pod needs a stretch of open sea. Re-evaluate after each edit so whales
// leave newly closed channels instead of swimming through the raised land.
function pod(r, parent, x, z) {
  for (let u = -6; u <= 6; u++)
    for (let v = -5; v <= 5; v++) {
      if (r.get(x + u, z + v) > -1.2) return;
    }
  const marine = { x, z, h: 0, near: true, marine: true, residents: [['Orca', 'Sea']] };
  r.sanctuaries.unshift(marine);
  const animals = [];
  for (let i = 0; i < 4; i++) {
    const b = new Batch(),
      root = new T.Group(),
      tail = new T.Group();
    const top = 0x19212c,
      white = 0xe8ece6;
    b.add('ball', top, 0.13, 0, 0, 1.63, 0.61, 0.62);
    b.add('ball', white, 0.27, -0.167, 0, 1.29, 0.31, 0.537);
    b.add('ball', top, -0.56, 0.004, 0, 1.06, 0.37, 0.369);
    b.add('ball', top, -0.196, 0.388, 0, 0.21, 0.761, 0.06, 0, 0, 0.28);
    for (const edge of [-1, 1]) {
      b.add('ball', white, 0.512, 0.045, 0.257 * edge, 0.26, 0.083, 0.045, 0, 0.23 * edge, 0.19);
      b.add('ball', top, 0.184, -0.179, 0.389 * edge, 0.21, 0.106, 0.592, 0, -edge * 0.53, 0.1);
    }
    b.build(root);
    const flukes = new Batch();
    for (const edge of [-1, 1])
      flukes.add('ball', top, -0.207, 0.02, edge * 0.23, 0.21, 0.057, 0.568, 0, -edge * 0.47);
    flukes.build(tail);
    tail.position.x = -0.9;
    root.add(tail);
    root.scale.setScalar(i === 1 ? 0.66 : 1);
    const ripple = new T.Mesh(
      new T.RingGeometry(0.971, 1, 56),
      new T.MeshBasicMaterial({
        color: 0xd1e8f1,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
        side: T.DoubleSide,
      }),
    );
    ripple.rotation.x = -PI / 2;
    parent.add(root, ripple);
    animals.push({ root, tail, ripple });
  }
  return (time) => {
    animals.forEach(({ root, tail, ripple }, i) => {
      const a = time * 0.268 + i * 1.55,
        f = time * 1.38 + i * 2;
      const px = x + 2.77 * sin(a),
        pz = z + 2.01 * cos(a);
      const breach = 0.18 + 0.53 * Math.max(0, sin(f * 0.333)) ** 7;
      root.position.set(px, -0.17 + breach * sin(f), pz);
      root.rotation.set(0, Math.atan2(2.01 * sin(a), 2.77 * cos(a)), breach * 0.91 * cos(f), 'YXZ');
      tail.rotation.z = 0.44 * sin(f * 2);
      ripple.scale.set(1.09 + 0.11 * cos(f), 0.395 + 0.1 * sin(f), 1);
      ripple.rotation.order = 'YXZ';
      ripple.rotation.y = root.rotation.y;
      ripple.position.set(px, 0.014, pz);
      ripple.material.opacity = 0.34 + 0.15 * sin(f);
    });
  };
}
