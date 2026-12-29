// Fictional local metre grid. The road index, minimap, walkers, boat and
// collision checks all use these same footprints.
export const BAY = -1;
export const avenues = [
  'Ocean Drive',
  'Coral Avenue',
  'Garden Street',
  'Sunset Way',
  'Pacific Road',
  'Lagoon Drive',
];
export const cross = [
  'North Jetty',
  'Sunrise Street',
  'Cypress Row',
  'Pier Street',
  'Halcyon Lane',
  'Market Street',
  'Bay View',
  'Lido Road',
  'South Jetty',
];
export const rectangle = (x, z, w, d) =>
  [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
    [1, 1],
  ].map(([a, b]) => ({ x: x + (a * w) / 2, z: z + (b * d) / 2 }));
export function bayBlock() {
  const roads = [],
    buildings = [];
  const road = (name, x, z, ex, ez, width) => {
    const len = Math.hypot(ex - x, ez - z);
    roads.push({
      name,
      a: { x, z },
      b: { x: ex, z: ez },
      width,
      len,
      dx: (ex - x) / len,
      dz: (ez - z) / len,
      kind: 'primary',
    });
  };
  // The concession pier is raised above the water.
  const land = [{ type: 'water', rings: [rectangle(-1024, 0, 1960, 4096), rectangle(-88, -100, 88, 14)] }];
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 9; j++) {
      const x = i * 100,
        z = (j - 4) * 100;
      if (j) road(avenues[i], x, z, x, z - 100, 14);
      if (i < 5) road(cross[j], x, z, x + 100, z, 14);
      if (i === 5 || j === 8) continue;
      if (i === 1 && (j === 3 || j === 6)) {
        land.push({ type: 'park', rings: [rectangle(x + 50, z + 50, 78, 78)] });
        continue;
      }
      for (let u = 0; u < 2; u++)
        for (let v = 0; v < 3; v++) {
          const id = i * 48 + j * 6 + u * 3 + v;
          const bx = x + 32 + u * 36,
            bz = z + 24 + 26 * v;
          const floors =
            i === 0 && !u
              ? 3 + ((id * 7) % 4)
              : 4 + Math.floor(Math.abs(Math.sin(id * 45.7)) ** 4 * (i === 0 ? 9 : 25));
          buildings.push({
            x: bx,
            z: bz,
            ring: rectangle(bx, bz, 32, 24),
            height: floors * 3.5,
            area: 768,
            id,
            front: i === 0 && !u,
          });
        }
    }
  const rnd = (i) => {
    const n = Math.sin(i * 447.321 + 71.23) * 5000;
    return n - Math.floor(n);
  };
  // A distant headland bounds the beach and gives the flight view depth.
  for (let i = 0; i < 72; i++) {
    const x = i % 2 ? rnd(i) * 674 + 19 : 540 + rnd(i) * 134,
      z = i % 2 ? (i % 4 === 1 ? -1 : 1) * (468 + rnd(i + 37) * 142) : rnd(i + 2) * 950 - 475;
    const width = 22 + rnd(i + 27) * 28,
      height = 18 + Math.pow(rnd(i + 5), 2) * 145;
    buildings.push({
      x,
      z,
      width,
      height,
      ring: rectangle(x, z, width, 26),
      area: width * 26,
      id: i,
      distant: true,
    });
  }
  return { roads, land, buildings, ox: -900, oz: -900, scale: 1800 };
}

// Each route follows a pair of real junctions at both ends. Distance is
// measured along its perimeter so changing frame rate cannot skip a turn.
export function routeAt(route, metres) {
  const { x, z, w, h } = route;
  const len = 2 * (w + h),
    d = ((metres % len) + len) % len;
  if (d < h) return { x, z: z - d, yaw: 0 };
  if (d < h + w) return { x: x + d - h, z: z - h, yaw: Math.PI / 2 };
  if (d < 2 * h + w) return { x: x + w, z: z + d - 2 * h - w, yaw: Math.PI };
  return { x: x + len - d, z, yaw: -Math.PI / 2 };
}
export function flowPoint(route, d) {
  const p = routeAt(route, d),
    a = routeAt(route, d - 6),
    b = routeAt(route, d + 6);
  p.x = (2 * p.x + a.x + b.x) * 0.25;
  p.z = (2 * p.z + a.z + b.z) * 0.25;
  p.yaw = Math.atan2(b.x - a.x, a.z - b.z);
  if (route.reverse) p.yaw += Math.PI;
  return p;
}

// Local hosts stay at their meeting points when the player leaves the block.
export const hosts = [
  ['Jo', 8.45, -29],
  ['Max', -9, -37],
  ['Isla', -8.4, -57],
  ['Ravi', 10.6, -73],
  ['Kai', -12, -87],
  ['Zoe', 10.6, -46],
].map(([name, x, z]) => ({ name, x, z, yaw: 0 }));
const point = (x, z, yaw = 0, y = 0) => ({ x, z, yaw, y });
export const errands = {
  pier: {
    npc: 'Isla',
    textOnly: true,
    name: 'Pier lights',
    mode: 'walk',
    unit: 'Stamp',
    paint: 0xff4078,
    finish: 'Hibiscus',
    description:
      'My sister collects travel stamps. Follow the beach path to the pier and find all three by the big wheel.',
    points: [point(-15, -66), point(-21, -100), point(-56, -100, -Math.PI / 2)],
  },
  express: {
    npc: 'Ravi',
    name: 'The last matinee',
    mode: 'car',
    unit: 'Stop',
    paint: 0xff811b,
    finish: 'Tangerine',
    description:
      'I’ve got film reels for the outdoor cinema. Take a right onto Pier Street, then a left up Coral Avenue.',
    points: [point(1.8, -84), point(71, -98, Math.PI / 2), point(102, -175)],
  },
  coast: {
    npc: 'Kai',
    name: 'Beyond the break',
    mode: 'boat',
    unit: 'Buoy',
    paint: 0x25dbac,
    finish: 'Sea glass',
    description:
      'Meet me out past the pier. Stay on the ocean side of the wheel, and steer around the three buoys.',
    points: [point(-110, -50), point(-175, -102), point(-131, -197)],
  },
  skyline: {
    npc: 'Zoe',
    name: 'Skyline survey',
    mode: 'plane',
    unit: 'Ring',
    paint: 0x995aff,
    finish: 'Ultraviolet',
    description:
      'I need aerial shots of the shoreline. Fly north along Ocean Drive, climb over the pier and level off for the last ring.',
    points: [point(0, -141, 0, 116), point(-21, -268, 0, 136), point(0, -390, 0, 136)],
  },
};

// Only block a step that moves closer, so a driver can always back away.
// Project the separation on both vehicle axes to allow oncoming traffic
// to pass in the opposite lane, even at low frame rates.
export function closing(a, b, x, z, space = 0) {
  const dx = x - b.x,
    dz = z - b.z;
  if (Math.abs(dx) > 6 + space || Math.abs(dz) > 6 + space) return false;
  if (a && dx * dx + dz * dz >= (a.x - b.x) ** 2 + (a.z - b.z) ** 2) return false;
  const yaw = a?.yaw ?? b.yaw;
  const c = Math.abs(Math.cos(yaw - b.yaw)),
    s = Math.abs(Math.sin(yaw - b.yaw));
  for (const angle of [yaw, b.yaw]) {
    const u = Math.sin(angle),
      v = Math.cos(angle);
    if (
      Math.abs(dx * u - dz * v) > 2.2 * (1 + c) + s + space ||
      Math.abs(dx * v + dz * u) > 1 + c + 2.2 * s + 0.07
    )
      return false;
  }
  return true;
}
