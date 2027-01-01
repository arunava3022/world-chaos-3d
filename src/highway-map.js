// Route 7 follows Cascade Road between the two branches of the summit loop.
export const cityName = (side) => (side < 0 ? 'Northgate' : 'Sunvale');
export const cityEdge = 4000;
export const grid = 112;
export function highwayX(z) {
  const d = Math.min(1, Math.max(0, (Math.abs(z) - 1080) / (cityEdge - 1080)));
  return -46 * (1 - Math.cos(d * Math.PI * 6)) - 65 * (1 - Math.cos(d * Math.PI * 2));
}

function segment(a, b, name, kind, along) {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  return { a, b, name, kind, along, len, width: 11, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len };
}
export function extendPass(block) {
  block.loop = block.roads.slice();
  block.routes = [];
  for (const side of [-1, 1]) {
    const highway = [],
      streets = [],
      express = [];
    let along = 0;
    for (let d = 1000; d < cityEdge; d += 5) {
      const a = { x: highwayX(d), z: side * d },
        b = { x: highwayX(d + 5), z: side * (d + 5) };
      const road = segment(a, b, 'Highway 7', 'trunk', along);
      highway.push(road);
      along += road.len;
    }
    const point = (i, j) => ({ x: i * grid, z: side * (cityEdge + j * grid) });
    const cross = [
      'Gateway Road',
      'Park Street',
      'Market Street',
      'Central Square',
      'Garden Street',
      'Depot Road',
    ];
    for (let j = 0; j <= 5; j++)
      for (let i = -3; i <= 3; i++) {
        if (i < 3) streets.push(segment(point(i, j), point(i + 1, j), cross[j], 'residential', 0));
        if (j < 5) {
          const road = segment(
            point(i, j),
            point(i, j + 1),
            i === 0
              ? cityName(side) + ' Avenue'
              : ['West End', 'Juniper Lane', 'Hill Road', '', 'Elm Road', 'Spring Lane', 'East End'][i + 3],
            'residential',
            0,
          );
          streets.push(road);
          if (!i) express.push(road);
        }
      }
    block.routes.push({ side, highway, streets, express, length: along });
    block.roads.push(...highway, ...streets);
  }
  block.ox = block.oz = -5000;
  block.scale = 10000;
  block.through = [...block.loop.slice(0, 400), ...block.routes.flatMap((r) => [...r.highway, ...r.express])];
  const middleLength = block.loop[400].along;
  const approach = block.routes[0].length;
  block.travel = 2 * approach + middleLength;
  for (const r of block.loop.slice(0, 400)) r.toNorth = approach + middleLength - r.along;
  for (const { side, highway } of block.routes)
    for (const r of highway) r.toNorth = side < 0 ? approach - r.along : approach + middleLength + r.along;
  return block;
}

// Keep the through route stable at the two shallow Y junctions and at
// crossroads. Steering onto a branch still hands control to its own road.
export function guideNetwork(car, world) {
  const main = world.through.nearest(car.x, car.z);
  if (main && main.d < 4.7 && Math.abs(Math.cos(car.yaw) * main.r.dz - Math.sin(car.yaw) * main.r.dx) > 0.93)
    return world.through;
  return world.network;
}
export function routeInfo(car, world) {
  if (Math.abs(car.z) >= cityEdge) return cityName(car.z).toUpperCase() + '  /  CITY';
  const side = Math.cos(car.yaw) > 0 ? -1 : 1;
  const hit = world.through.nearest(car.x, car.z);
  if (!hit || hit.d > 7 || hit.r.toNorth === undefined) return 'SILVERPINE  /  LOOP';
  const north = hit.r.toNorth + Math.sign(hit.r.dz) * hit.s;
  const d = Math.max(0, side < 0 ? north : world.blocks.get('pass').travel - north);
  return (
    '7  ›  ' +
    cityName(side).toUpperCase() +
    '  ' +
    (d < 100 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km')
  );
}
export function startPoint(network, start) {
  if (start === 'north' || start === 'south') {
    const side = start === 'north' ? -1 : 1;
    return network.spawn(0, side * (cityEdge + (side < 0 ? 266 : grid * 2.55)), side < 0 ? Math.PI : 0);
  }
  if (start === 'fernwood') return network.spawn(highwayX(3050), 3050, 0);
  if (start === 'highway') return network.spawn(highwayX(1558), 1558, 0);
  return network.spawn(0, 0, 0);
}

export function routeSegment(block, z) {
  const d = Math.abs(z);
  if (d < 1000) return block.loop[Math.min(399, Math.floor((1000 - z) / 5))];
  const out = block.routes[z < 0 ? 0 : 1];
  if (d < cityEdge) return out.highway[Math.floor((d - 1000) / 5)];
  return out.express[Math.min(4, Math.floor((d - cityEdge) / grid))];
}
