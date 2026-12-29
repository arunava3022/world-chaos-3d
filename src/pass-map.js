// Silverpine uses metres. The same sampled centreline drives the surface,
// barriers, minimap and optional steering aid.
export const PASS = -2;
const pi = Math.PI;
export function line(z) {
  return 17 * (1 - Math.cos((z * pi) / 250)) + 25 * (1 - Math.cos((z * pi) / 500));
}
export const bank = (z) => line(z) - 8.35 - 1.6 * (1 - Math.cos(z * 0.058));
export const farBank = (z) => line(z) - 62 - 6 * Math.sin(z * 0.034) - 3 * Math.cos(z * 0.057);
export const cascades = [-105, 505, -748];
export const wall = (z) => Math.max(...cascades.map((a) => Math.exp(-(((a - z) / 73) ** 2))));
export function circuit() {
  const points = [],
    roads = [],
    west = [],
    east = [];
  const add = (x, z) => points.push({ x, z });
  for (let z = 1000; z > -1000; z -= 5) add(line(z), z);
  for (let i = 0; i < 120; i++) {
    const a = (pi * i) / 120;
    add(180 - 180 * Math.cos(a), -1000 - 180 * Math.sin(a));
  }
  for (let z = -1000; z < 1000; z += 5) add(360 - 0.42 * line(z), z);
  for (let i = 0; i < 120; i++) {
    const a = (pi * i) / 120;
    add(180 + 180 * Math.cos(a), 1000 + 180 * Math.sin(a));
  }
  let along = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length],
      len = Math.hypot(b.x - a.x, b.z - a.z);
    roads.push({
      a,
      b,
      len,
      dx: (b.x - a.x) / len,
      dz: (b.z - a.z) / len,
      width: 11,
      kind: 'primary',
      along,
      name: i < 400 ? 'Cascade Road' : i < 520 ? 'Summit Bend' : i < 920 ? 'Pine Ridge' : 'South Overlook',
    });
    along += len;
  }
  for (let z = -1000; z <= 1000; z += 5) {
    west.push({ x: farBank(z), z });
    east.push({ x: bank(z), z });
  }
  return {
    roads,
    buildings: [],
    land: [{ type: 'water', rings: [[...east, ...west.reverse(), east[0]]] }],
    ox: -1600,
    oz: -1600,
    scale: 3200,
    length: along,
  };
}
export function guidedStep(car, network, dt) {
  const road = network.nearest(car.x, car.z);
  if (!road) return;
  const dir = Math.cos(car.yaw) * -road.r.dz + Math.sin(car.yaw) * road.r.dx > 0 ? 1 : -1;
  const bearing = Math.atan2(dir * road.r.dx, -dir * road.r.dz);
  const x = road.x - dir * road.r.dz * 1.75,
    z = road.z + dir * road.r.dx * 1.75;
  const mix = 1 - Math.exp(-dt * 4);
  car.x += (x - car.x) * mix;
  car.z += (z - car.z) * mix;
  car.yaw += Math.atan2(Math.sin(bearing - car.yaw), Math.cos(bearing - car.yaw)) * (1 - Math.exp(-dt * 12));
  car.steer *= Math.exp(-dt * 6);
}
