import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flowPoint, closing } from './bay-map.js';
import { offset, distance } from './roam.js';

// Each vehicle type shares one mesh for the bodywork and one for its trim.
// Geometry stays local so the entire fleet takes a fixed number of draws.
function model(count, van) {
  const base = [],
    details = [];
  function piece(g, c, x, y, z) {
    const arr = c === null ? base : details;
    g = g.index ? g.toNonIndexed() : g;
    if (c !== null) {
      const tint = new T.Color(c),
        colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
      g.setAttribute('color', new T.BufferAttribute(colors, 3));
    }
    arr.push(g.translate(x, y, z));
  }
  function box(c, x, y, z, w, h, d, r = 0) {
    piece(new T.BoxGeometry(w, h, d).rotateX(r), c, x, y, z);
  }
  const black = 0x151625,
    glass = 0x263043,
    silver = 0xb8b1ab;
  box(null, 0, 0.641, 0, 1.84, 0.668, 4.34);
  box(black, 0, 0.259, 0, 1.81, 0.156, 4.1);
  box(null, 0, van ? 1.57 : 1.395, 0.18, 1.64, 0.16, van ? 3.34 : 1.94);
  box(glass, 0, van ? 1.29 : 1.126, 0.18, 1.62, van ? 0.553 : 0.475, van ? 3.29 : 2);
  box(glass, 0, 1.151, van ? -1.571 : -1.093, 1.618, 0.858, 0.057, van ? -0.24 : -0.867);
  if (!van) box(glass, 0, 1.168, 1.406, 1.617, 0.654, 0.065, 0.828);
  else box(null, 0, 1.297, 0.813, 1.694, 0.572, 2.12);
  for (const s of [-1, 1]) {
    box(null, s * 0.816, 1.193, 0.185, 0.075, 0.57, 0.13);
    box(null, s * 0.97, 1.067, -0.95, 0.229, 0.127, 0.175);
    box(0xff391c, s * 0.639, 0.754, 2.179, 0.481, 0.151, 0.057);
    box(0xfff9c9, s * 0.628, 0.74, -2.172, 0.48, 0.154, 0.057);
    box(silver, s * 0.928, 0.782, 0.619, 0.027, 0.054, 0.188);
    for (const z of [-1.365, 1.365]) {
      piece(new T.CylinderGeometry(0.354, 0.354, 0.218, 14).rotateZ(Math.PI / 2), black, s * 0.852, 0.36, z);
      piece(new T.CylinderGeometry(0.22, 0.22, 0.026, 12).rotateZ(Math.PI / 2), silver, s * 0.965, 0.36, z);
    }
  }
  box(black, 0, 0.56, -2.175, 0.85, 0.348, 0.06);
  box(silver, 0, 0.651, 2.182, 0.476, 0.15, 0.029);
  const group = new T.Group(),
    body = new T.InstancedMesh(
      mergeGeometries(base),
      new T.MeshPhongMaterial({ shininess: 65, specular: 0x807271 }),
      count,
    );
  const trim = new T.InstancedMesh(
    mergeGeometries(details),
    new T.MeshLambertMaterial({ vertexColors: true }),
    count,
  );
  const shadow = new T.InstancedMesh(
    new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2).scale(1.42, 1, 2.72),
    new T.MeshBasicMaterial({ color: 0x120f20, transparent: true, opacity: 0.61, depthWrite: false }),
    count,
  );
  group.add(body, trim, shadow);
  for (const m of group.children) m.frustumCulled = false;
  return { group, body };
}
export function traffic(parent, low) {
  const paints = [0xe15c35, 0xffcf5e, 0xd0e4fa, 0x20436c, 0x742045, 0xe3eccd, 0x242335, 0x568079];
  const units = [],
    obj = new T.Object3D();
  for (let type = 0; type < 2; type++) {
    const n = type ? (low ? 4 : 10) : low ? 14 : 32;
    const { group, body } = model(n, !!type);
    parent.add(group);
    for (let i = 0; i < n; i++) {
      const route = {
        x: (i % 4) * 100,
        z: 300 - (i % 3) * 100,
        w: 100 + (i % 2) * 100,
        h: 500 - (i % 3) * 100,
        reverse: !!((i + type) % 3),
      };
      const u = { group, i, route, s: route.z + 25 + i * 123.1 + type * 42, speed: 6 + (i % 6) };
      if (!type && i === 0) {
        route.reverse = true;
        u.s = route.z + 51;
      }
      body.setColorAt(i, new T.Color(paints[(i * 5 + type) % 8]));
      units.push(u);
    }
  }
  let previous;
  function update(w, time) {
    const dt = Math.min(0.23, Math.max(0, time - (previous ?? time)));
    previous = time;
    for (const u of units) {
      const { route, i, group } = u;
      const progress = u.s + (route.reverse ? -1 : 1) * dt * u.speed;
      const next = offset(flowPoint(route, progress), 0, 1.86);
      const player = w.mode === 'car' || w.mode === 'walk' ? w.car : w.parked;
      const obstacle =
        (w.mode === 'walk' && distance(player, next) < 3) ||
        closing(u.pos, player, next.x, next.z, 1.15) ||
        (w.mode !== 'car' && closing(u.pos, w.parked, next.x, next.z, 0.9));
      const waiting = units.some(
        (other) => other !== u && other.pos && closing(u.pos, other.pos, next.x, next.z, 0.95),
      );
      if (!obstacle && !waiting) {
        u.s = progress;
        u.pos = next;
      }
      if (!u.pos) u.pos = next;
      const p = u.pos;
      obj.position.set(p.x, 0.019, p.z);
      obj.rotation.y = -p.yaw;
      obj.updateMatrix();
      for (const m of group.children) {
        m.setMatrixAt(i, obj.matrix);
        m.instanceMatrix.needsUpdate = true;
      }
    }
  }
  const blocked = (car, x, z) => units.some((u) => u.pos && closing(car, u.pos, x, z));
  return { update, units, blocked };
}

// A stream of approaching vehicles in the other lane of Highway 7.
// Work in route coordinates so traffic follows every sampled bend. Keep
// only vehicles around the camera in the instance buffers.
export function highwayTraffic(parent, w) {
  const { group, body } = model(6, false);
  parent.add(group);
  const paints = [0xe7ce89, 0x536887, 0xeeeeec, 0x88382e, 0x3f4553, 0x508882];
  const sign = w.start === 'north' ? -1 : 1;
  const obj = new T.Object3D();
  const units = Array.from({ length: 24 }, (_, i) => ({
    z: -4320 + i * 360 + sign * 52,
    paint: new T.Color(paints[i % 6]),
  }));
  let previous = 0;
  function update() {
    const time = w.uniforms.elapsed.value;
    const dt = Math.min(0.18, time - previous);
    previous = time;
    let count = 0;
    for (const u of units) {
      const z = u.z + sign * dt * 22;
      if (Math.abs(z) > 4320) {
        u.z = -4320 * sign;
        u.pos = null;
        continue;
      }
      if (Math.abs(z - w.car.z) > 540) {
        u.z = z;
        u.pos = null;
        continue;
      }
      const r = w.routeAt(z);
      const s = (z - r.a.z) / r.dz;
      const dir = sign * Math.sign(r.dz);
      const next = offset({ x: r.a.x + r.dx * s, z, yaw: Math.atan2(dir * r.dx, -dir * r.dz) }, 0, 2.55);
      const player = w.mode === 'car' ? w.car : w.parked;
      const stop =
        closing(u.pos, player, next.x, next.z, 1.5) ||
        (w.mode === 'walk' && distance(next, w.car) < 4) ||
        units.some((v) => u !== v && v.pos && distance(next, v.pos) < 7);
      if (!stop || !u.pos) {
        u.pos = next;
        u.z = z;
      }
      if (count >= 6) continue;
      obj.position.set(u.pos.x, 0.017, u.pos.z);
      obj.rotation.y = -u.pos.yaw;
      obj.updateMatrix();
      body.setColorAt(count, u.paint);
      for (const m of group.children) m.setMatrixAt(count, obj.matrix);
      count++;
    }
    for (const m of group.children) {
      m.count = count;
      m.instanceMatrix.needsUpdate = true;
    }
    if (body.instanceColor) body.instanceColor.needsUpdate = true;
  }
  return { update, blocked: (car, x, z) => units.some((u) => u.pos && closing(car, u.pos, x, z)) };
}
