import * as T from 'three';

// An open arcade under the flats. Counter, shelves and walls contribute
// their footprints to the same collision index as other buildings.
export function shopFront(v, { place, trim, lights, towers, block, tree, group, maps, fruit, ctx }) {
  const { road, dir, z, color, index, id } = v;
  const wood = 0xad7043,
    steel = 0x253447,
    ivory = 0xffedc9;
  const x = (u) => road + dir * u;
  function box(c, u, h, t, w, b, d, solid = false, lit = false, angle = 0) {
    place(lit ? lights : trim, x(u), h, z + t, w, b, d, 0, c, angle * dir);
    if (solid)
      block.buildings.push({
        height: h + b / 2,
        ring: [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([a, k]) => ({ x: x(u) + (a * w) / 2, z: z + t + (k * d) / 2 })),
      });
  }
  function ball(c, u, h, t, r) {
    place(fruit, x(u), h, z + t, r, r, r, 0, c);
  }
  function panel(u, h, t, w, b, blade = false) {
    const can = Object.assign(document.createElement('canvas'), { width: 1024, height: 256 });
    const c = can.getContext('2d');
    c.fillStyle = color;
    c.fillRect(0, 0, 1024, 256);
    c.strokeStyle = '#ffefc2';
    c.lineWidth = 5;
    c.strokeRect(12, 12, 1000, 232);
    c.fillStyle = '#fffbec';
    c.textAlign = 'center';
    c.font = '900 116px sans-serif';
    c.fillText(v.name, 512, 142, 915);
    c.font = 'bold 47px sans-serif';
    c.fillStyle = '#ffdf99';
    c.fillText(v.type.toUpperCase(), 512, 211);
    const map = new T.CanvasTexture(can);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    maps.push(map);
    const mat = new T.MeshBasicMaterial({ map });
    for (const s of blade ? [1, -1] : [1]) {
      const m = new T.Mesh(new T.PlaneGeometry(w, b), mat);
      m.position.set(x(u), h, z + t + s * 0.106 * (blade ? 1 : 0));
      m.rotation.y = blade ? (s > 0 ? 0 : Math.PI) : (-dir * Math.PI) / 2;
      group.add(m);
    }
  }
  const garden = id === 'park',
    market = id === 'bazaar';
  const top = id === 'mall' ? 51 : market || garden ? 0 : 9 + (index % 4) * 4;
  if (top) {
    place(towers, x(31), 5 + top / 2, z, 36, top, 34, 0, index % 2 ? 0xb6a996 : 0x889fb1);
    box(steel, 31, top + 5, 0, 36.45, 0.46, 34.45);
    box(0xddd2bd, 30, 4.89, 0, 38, 0.35, 34);
    box(0x374050, 48, 2.4, 0, 0.6, 4.8, 34, true);
    for (const s of [-1, 1]) {
      box(0x52606a, 30, 2.44, s * 16.7, 36, 4.86, 0.6, true);
      for (let j = 0; j < 4; j++) {
        box(wood, 28, 0.55 + j * 0.61, s * 15.75, 26, 0.09, 1.35, j === 0);
        for (let i = 0; i < 18; i++)
          box(
            [color, ivory, 0x669591, 0xd89951][(i + j) % 4],
            16 + i * 1.4,
            0.81 + j * 0.61,
            s * 15.75,
            0.99,
            0.43,
            0.72,
          );
      }
    }
    for (let k = -15; k <= 15; k += 5) {
      box(steel, 12.6, 2.5, k, 0.22, 5, 0.22, true);
      box(0xffdf9b, 18, 4.62, k, 8, 0.09, 0.21, false, true);
      box(0xffdb88, 11, 3.22, k, 0.3, 0.22, 0.3, false, true);
    }
    ctx.fillStyle = '#121a3880';
    ctx.fillRect(x(30) - 17, z - 17, 36 + top * 0.45, 34);
  }
  if (garden) {
    box(0x559449, 31, 0.08, 0, 36, 0.07, 32);
    for (let i = 0; i < 12; i++)
      tree(x(23 + (i % 3) * 8), 0.06, z - 12 + Math.floor(i / 3) * 8, 9 + (i % 4), index * 12 + i);
    for (let i = 0; i < 42; i++)
      ball(i % 3 ? 0xfbd14a : 0xeb7654, 18 + (i % 4) * 0.51, 0.42, Math.sin(i * 17) * 12, 0.21);
  }
  // Street-facing fascia, striped awning and double-sided projecting sign.
  box(color, 12, 4.4, 0, 0.6, 1.85, market ? 29 : 32);
  panel(11.68, 4.4, 0, 9.7, 1.94);
  for (let j = -24; j <= 24; j++) {
    const tint = j % 2 ? color : ivory;
    box(tint, 11, 3.5, j * 0.58, 3.5, 0.13, 0.582, false, false, 0.16);
    box(tint, 9.29, 3.09, j * 0.58, 0.11, 0.28, 0.582);
  }
  box(steel, 9.9, 5.92, -10, 5, 0.19, 0.2);
  box(steel, 9.9, 5.14, -10, 4.98, 1.5, 0.2);
  panel(9.9, 5.14, -10, 4.9, 1.44, true);
  for (const s of [-1, 1]) {
    box(steel, 12, 2.05, s * 13.6, 0.18, 4.07, 0.18, true);
    box(wood, 11.7, 0.34, s * 15, 1.2, 0.63, 2.4, true);
    for (let a = 0; a < 4; a++) ball(a % 2 ? 0x5b9141 : 0x39814a, 11.7, 0.8, s * 15 + (a - 1.5) * 0.55, 0.48);
  }
  // Low counter and till, leaving pedestrian aisles on both sides.
  box(color, 12.7, 0.55, 0, 1.12, 1, 4.2, true);
  box(wood, 12.7, 1.08, 0, 1.3, 0.12, 4.36);
  box(steel, 12.54, 1.32, 1.35, 0.4, 0.45, 0.63);
  box(0x8eeee3, 12.33, 1.35, 1.35, 0.045, 0.23, 0.49, false, true);
  // Each ground floor has fittings suited to its activity.
  if (id === 'mall') {
    for (const t of [-8, 8]) {
      for (const u of [19, 30, 40]) {
        box(steel, u, 2.25, t, 0.08, 0.08, 7);
        for (const side of [-1, 1]) box(steel, u, 1.14, t + side * 3.5, 0.08, 2.25, 0.08, true);
        for (let j = -3; j <= 3; j++) {
          const c = [0xed714e, 0x1b6b8c, 0xf4c661, 0xf0dfce, 0x678685, 0x5e5159, 0x3e5599][j + 3];
          box(steel, u, 2.11, t + j, 0.04, 0.28, 0.04);
          box(c, u, 1.52, t + j, 0.3, 1.05, 0.66, true);
          box(c, u, 1.82, t + j, 0.32, 0.29, 0.96);
        }
      }
    }
  }
  if (id === 'gym') {
    for (const t of [-8, 8])
      for (let u = 19; u < 40; u += 4) {
        box(steel, u, 0.32, t, 1.63, 0.42, 3.7, true);
        box(0x627481, u, 0.55, t, 1.35, 0.08, 3.4);
        for (const a of [-1, 1]) box(steel, u + a * 0.72, 1.12, t + 1.55, 0.07, 1.62, 0.08);
        box(steel, u, 1.82, t + 1.55, 1.6, 0.56, 0.19);
        box(0x7ee1f3, u, 1.84, t + 1.44, 1.12, 0.36, 0.04, false, true);
      }
  }
  if (id === 'clinic') {
    box(0xffffff, 17.82, 3.14, 0, 0.12, 1.68, 0.57, false, true);
    box(0xffffff, 17.82, 3.14, 0, 0.12, 0.57, 1.68, false, true);
    box(color, 18, 3.1, 0, 0.2, 2.27, 2.25);
    box(steel, 18, 4.29, 0, 0.08, 1.15, 0.09);
    for (const t of [-9, 9])
      for (let u = 20; u < 37; u += 3) {
        box(color, u, 0.51, t, 1.6, 0.26, 1.25, true);
        box(steel, u, 0.24, t, 1.36, 0.47, 1);
        box(color, u, 1, t + 0.5, 1.6, 0.97, 0.24);
      }
  }
  if (id === 'garage') {
    for (const t of [-9, 9]) {
      for (const a of [-1, 1]) {
        box(0x2868be, 22, 2.03, t + a * 2.4, 1, 4, 0.57, true);
        box(0xffbd36, 22, 0.4, t + a * 1.4, 5.5, 0.37, 0.6, true);
      }
      for (let i = 0; i < 4; i++) box(steel, 31, 0.3 + i * 0.5, t, 1.79, 0.46, 1.8, true);
    }
  }
  if (id === 'cinema') {
    box(steel, 41, 2.3, 0, 0.2, 4.53, 10);
    box(0xa3cdde, 40.86, 2.36, 0, 0.09, 3.99, 9.5, false, true);
    for (let i = 0; i < 30; i++)
      box(0x385570, 40.77, 1.06, Math.sin(i) * 4.47, 0.06, 1.35 + Math.cos(i * 1.4), 0.56);
    for (const a of [-1, 1])
      for (let i = 0; i < 8; i++)
        box(0x9e324e, 40, 2.29, a * (5.4 + i * 0.42), 0.63 + (i % 2) * 0.42, 4.61, 0.43);
  }
  if (market || id === 'grocer') {
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const t = s * (5.2 + i * 3);
        box(wood, 12.35, 0.55, t, 2.05, 1.02, 3.12, true);
        for (let a = 0; a < 4; a++)
          for (let k = 0; k < 7; k++)
            ball(
              [0xf8b527, 0xe84425, 0x96b939, 0xff862c, 0x843a65, 0xffde50][i + (s > 0 ? 3 : 0)],
              11.67 + a * 0.42,
              1.14 + Math.sin(k) * 0.035,
              t + (k - 3) * 0.41,
              0.22,
            );
      }
    if (market) {
      for (let i = 0; i < 3; i++) {
        const u = 20 + i * 9;
        box([0xe69923, 0x0c8472, 0xbf4125][i], u, 3.23, 0, 6, 0.26, 28);
        for (const t of [-12, -6, 6, 12]) {
          box(wood, u, 1.6, t, 0.15, 3.2, 0.15, true);
          box(wood, u, 0.54, t, 3, 1.03, 4.5, true);
          for (let a = 0; a < 10; a++)
            ball([0xf19021, 0xf6c442, 0x9b3939][i], u + (a % 2) * 0.7, 1.25, t + ((a % 5) - 2) * 0.75, 0.34);
        }
      }
    }
  } else if (['kitchen', 'coffee', 'bread', 'cinema', 'studio', 'park'].includes(id)) {
    for (const s of [-1, 1])
      for (const u of [12, 20, 27, 34])
        for (const t of [s * 5.1, s * 10.5]) {
          box(wood, u, 0.89, t, 1.77, 0.1, 1.48, true);
          if (id === 'bread') for (let j = 0; j < 3; j++) ball(0xb87435, u + 0.23 * j, 1.14, t, 0.21);
          if (id === 'studio') ball(0xd48858, u, 1.28, t, 0.36);
          box(steel, u, 0.45, t, 0.16, 0.89, 0.16);
          for (const a of [-1, 1]) {
            box(color, u, 0.54, t + 1.21 * a, 0.72, 0.17, 0.73, true);
            box(color, u, 0.78, t + 1.54 * a, 0.72, 1.08, 0.13);
            box(steel, u, 0.28, t + 1.21 * a, 0.16, 0.56, 0.16);
            box(ivory, u, 1.04, t + a * 0.42, 0.19, 0.22, 0.19);
          }
        }
  } else
    for (const t of [-9, -5, 5, 9]) {
      box(wood, 14, 0.43, t, 2.1, 0.85, 3.2, true);
      if (id === 'flowers') {
        for (let j = 0; j < 14; j++)
          ball(
            [0xffb7bb, 0xfadb3f, 0xe97f82, 0xdc3f62][j % 4],
            13.6 + (j % 3) * 0.45,
            1.36 + Math.sin(j) * 0.2,
            t + Math.cos(j * 9) * 1.06,
            0.39,
          );
      } else {
        for (let i = 0; i < 5; i++) {
          const c = [color, 0xeb9755, ivory, 0x5e815b, steel][i];
          box(c, 13.78, 1.44, t + (i - 2) * 0.56, 0.72, 1 + 0.2 * Math.cos(i), 0.43);
        }
      }
    }
}
