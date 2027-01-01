import * as T from 'three';
import { person } from './locals.js';
import { venues, pedestrians, walk, inTown, shoppers, browse } from './city-life.js';
import { heading, distance } from './roam.js';

export function cityPeople(root) {
  const residents = pedestrians(),
    inside = shoppers();
  // Share geometry and animation transforms across the district.
  const rigs = Array.from({ length: 12 }, (_, i) => {
    const { body, limbs } = person(i, true, true);
    const parts = [body, ...body.children];
    const meshes = parts.map((part) => {
      const m = new T.InstancedMesh(part.geometry, part.material, 32);
      m.frustumCulled = false;
      root.add(m);
      return m;
    });
    return { body, limbs, parts, meshes };
  });
  return function update(w, s) {
    const p = w.car,
      t = w.uniforms.elapsed.value;
    root.visible = inTown(p);
    if (!root.visible) return;
    for (const rig of rigs) for (const mesh of rig.meshes) mesh.count = 0;
    let near = null;
    function add(actor, q, owner) {
      const r = distance(p, q);
      if (r > (w.low ? 66 : 123)) return;
      const m = s.friends[actor.id];
      const { body, limbs, parts, meshes } = rigs[actor.index % rigs.length];
      const i = meshes[0].count;
      if (i >= 32) return;
      const chat = w.chat === actor.id;
      const social = (r < 4.6 && (owner || q.stopped)) || chat;
      const moving = !owner && !q.stopped;
      const gait = t * 5.9 + actor.index;
      const stride = moving ? Math.sin(gait) * 0.44 : 0;
      const upset = m?.mood === 'Hurt';
      const wave =
        !upset &&
        (social ||
          (t - w.honk < 1.7 && r < 18) ||
          (owner && r < 12 && Math.sin(t * 1.4 + actor.index) > 0.62));
      const lean = upset ? -0.09 : wave ? 0.045 : 0;
      body.position.set(q.x, 0.055 + Math.abs(stride) * 0.067, q.z);
      body.rotation.set(
        lean,
        -(social ? heading(q, p) : q.yaw),
        0.012 * Math.sin(t * 2 + actor.index),
        'YXZ',
      );
      body.scale.set(1 + 0.07 * Math.cos(actor.index), 0.96 + 0.063 * Math.cos(actor.index * 3.7), 1);
      limbs[0].rotation.x = wave ? 2.13 + Math.sin(gait) * 0.23 : stride;
      limbs[0].rotation.z = wave ? -0.53 + 0.16 * Math.sin(gait) : -0.1;
      limbs[1].rotation.x = -stride;
      limbs[2].rotation.x = upset ? 0.86 : -stride;
      limbs[3].rotation.x = stride;
      body.updateMatrixWorld(true);
      for (let j = 0; j < parts.length; j++) {
        meshes[j].setMatrixAt(i, parts[j].matrixWorld);
        meshes[j].count++;
      }
      if (!['walk', 'car'].includes(w.mode) || Math.abs(p.speed) > 4) return;
      const limit = owner ? (w.mode === 'car' ? 19 : 7) : 3.6;
      const facing = Math.cos(heading(p, q) - p.yaw);
      const score = r + (1 - facing) * 2 - (owner && (actor === w.destination || r < 4.7) ? 10 : 0);
      if (r < limit && (!near || score < near.score))
        near = { person: actor, name: actor.owner || actor.name, point: q, range: r, score };
    }
    for (const v of venues) add(v, { x: v.x, z: v.z, yaw: (-v.dir * Math.PI) / 2 }, true);
    for (const guest of inside) add(guest, browse(guest, t), false);
    for (const resident of residents) {
      if (Math.abs(p.x - resident.lane) > 130 || Math.abs(p.z - resident.base) > 175) continue;
      const q = walk(resident, t);
      add(resident, q, false);
    }
    for (const rig of rigs) for (const mesh of rig.meshes) mesh.instanceMatrix.needsUpdate = true;
    if (near) w.contact = near;
  };
}
