import * as T from 'three';
import { air } from './pass-shaders.js';
import { highwayX } from './highway-map.js';
import { line } from './pass-map.js';
import { benches, trailZ } from './woodland-map.js';

// A spatial grid makes the per-frame work depend on the visible grove, not the map.
export function woodland({ group, u, ground, tree, trees, spruce, hash, noise, low, place, instances }) {
  const timber = [],
    iron = [],
    grass = [],
    flowers = [],
    stones = [];
  for (const b of benches) {
    const { x, z, side } = b,
      y = ground.height(x, z);
    for (let j = -2; j <= 2; j++) {
      place(timber, x, y + 0.49, z + j * 0.105, 2, 0.061, 0.096, 0, 0xab6535);
      if (j >= 0) place(timber, x, y + 0.7 + j * 0.136, z + 0.245 * side, 2, 0.119, 0.068, 0, 0x9c572d);
    }
    for (const dx of [-0.74, 0.74]) {
      for (const dz of [-0.182, 0.206]) {
        const base = ground.height(x + dx, z + dz * side) - 0.085;
        const top = y + (dz > 0 ? 1 : 0.48);
        place(iron, x + dx, (top + base) * 0.5, z + dz * side, 0.073, top - base, 0.069, 0, 0x303538);
      }
      place(iron, x + dx, y + 0.41, z, 0.085, 0.08, 0.59, 0, 0x282a2a);
    }
  }
  instances([...timber, ...iron], new T.BoxGeometry(), new T.MeshLambertMaterial());
  function patch(x, z, id, trail) {
    if (trail) {
      if (Math.abs(x - highwayX(z)) < 12) return;
      if (Math.abs(z - trailZ(x)) < 3.8 || benches.some((b) => Math.hypot(x - b.x, z - b.z) < 3.2)) return;
    } else if (x < line(z) + 10 || x > 350 - 0.42 * line(z)) return;
    const close = trail && Math.abs(z - trailZ(x)) < 23;
    if (!close && noise(x * 0.022, z * 0.022) + 0.34 * hash(id, 64) < 0.57) return;
    tree(x, 0, z, 6 + 10 * hash(id, 82) + 3 * noise(x * 0.07, z * 0.07), id);
  }
  let id = 7000;
  for (let j = 1470; j < 3920; j += 7)
    for (let i = -490; i < 485; i += 7) {
      patch(i + hash(i, j) * 5, j + hash(j, i) * 5, id++, true);
    }
  for (let j = -921; j < 922; j += 8)
    for (let i = -82; i < 410; i += 8) {
      patch(i + hash(i, j) * 6, j + hash(j, i) * 6, id++, false);
    }
  for (let i = 0; i < 700; i++) {
    const x = hash(i, 86) * 330 - 88;
    patch(x, trailZ(x) + (i % 2 ? 1 : -1) * (4 + 24 * hash(i, 198)), id++, true);
  }
  // Meadow blades and small clusters of wildflowers along the trail.
  const tuft = new T.BufferGeometry(),
    verts = [];
  for (let k = 0; k < 10; k++) {
    const a = k * 2.4,
      dx = Math.cos(a) * 0.14,
      dz = Math.sin(a) * 0.14;
    verts.push(dx, -0.06, dz, dx + 0.033, -0.05, dz + 0.021, dx * 1.54, 0.16 + 0.25 * hash(k, 37), dz * 1.54);
  }
  tuft.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  for (let i = 0; i < 13500; i++) {
    const x = hash(i, 123) * 306 - 82,
      dist = 1.3 + Math.pow(hash(i, 128), 2) * 10;
    const z = trailZ(x) + (i % 2 ? dist : -dist);
    if (Math.abs(x - highwayX(z)) < 10) continue;
    const y = ground.height(x, z),
      s = 0.42 + hash(i, 42) * 0.85;
    place(grass, x, y, z, s, s, s, hash(i, 51) * 6, [0x6c8536, 0x829448, 0x465f27, 0x55712a][i % 4]);
    if (i % 9 === 1 && noise(x * 0.39, z * 0.39) > 0.49)
      place(
        flowers,
        x,
        y + 0.23 * s,
        z,
        0.044,
        0.04,
        0.044,
        x,
        [0xffc351, 0xfffcde, 0xbca1fb, 0xffae38][i % 4],
      );
  }
  for (let i = 0; i < 950; i++) {
    const x = hash(i, 37) * 309 - 78,
      z = trailZ(x) + (i % 2 ? 1 : -1) * (1.48 + hash(i, 21) ** 2 * 31);
    if (benches.some((b) => Math.hypot(x - b.x, z - b.z) < 1.8) || Math.abs(highwayX(z) - x) < 12) continue;
    const r = 0.035 + hash(i, 18) ** 3 * Math.min(0.62, 0.053 * Math.abs(z - trailZ(x)));
    place(
      stones,
      x,
      ground.height(x, z) - 0.045 * r,
      z,
      r * 1.18,
      r * 0.78,
      r,
      x,
      [0x66634e, 0x464838, 0x786e5c][i % 3],
      0.23,
    );
  }
  instances(stones, new T.IcosahedronGeometry(1, 0), new T.MeshLambertMaterial({ flatShading: true }));
  instances(grass, tuft, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  instances(flowers, new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial());
  const cells = new Map();
  for (const t of trees) {
    const k = Math.floor(t.x / 80) + Math.floor(t.z / 80) * 64;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(t);
  }
  // Split the lower trunk from the transparent crowns, so the view under
  // the needles stays open and the nearest trees have real bark geometry.
  const foliage = new T.ShaderMaterial({
    uniforms: { ...u, atlas: { value: spruce } },
    side: T.DoubleSide,
    vertexShader: `
   varying vec3 p,n;
   varying vec2 coord;
   void main(){
    vec3 a=instanceMatrix[3].xyz;
    float h=instanceMatrix[1].y;
    vec3 right=vec3(viewMatrix[0].x,0.,viewMatrix[2].x);
    right=length(right)>.01?normalize(right):vec3(1.,0.,0.);
    if(instanceMatrix[0].x<0.)right=vec3(-right.z,0.,right.x);
    float lift=min(2.35,h*.27);
    p=a+position.x*right*abs(instanceMatrix[0].x)+vec3(0.,lift+position.y*(h-lift),0.);
    coord=vec2((uv.x+instanceMatrix[2].z)*.25,uv.y);
    n=vec3(h);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
    fragmentShader:
      air +
      `
   uniform sampler2D atlas;
   void main(){
    vec4 v=texture2D(atlas,coord);
    if(v.a<.38)discard;
    vec3 c=v.rgb*(.81+coord.y*.59+.22*fract(n.x));
    c*=mix(vec3(1.),vec3(1.26,1.14,.71),smoothstep(1400.,2300.,p.z));
    gl_FragColor=vec4(fog(light(c)),1.);
   }`,
  });
  function batch(geo, mat, size) {
    const obj = new T.InstancedMesh(geo, mat, size);
    obj.instanceMatrix.setUsage(T.DynamicDrawUsage);
    obj.frustumCulled = false;
    group.add(obj);
    return obj;
  }
  const pine = batch(new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), foliage, trees.length * 2);
  const barkMat = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `
   varying vec2 coord;
   varying vec3 p,n;
   void main(){
     p=(instanceMatrix*vec4(position,1.)).xyz;
     n=normal;
     coord=uv;
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
    fragmentShader:
      air +
      `
   void main(){
     float streak=texture2D(rock,coord*vec2(1.7,.44)+floor(p.xz*.03)*.12).r;
     float grain=texture2D(stone,coord*vec2(3.,.4)).r;
     float level=.56+.58*max(0.,dot(normalize(n),normalize(vec3(-.82,.37,.34))));
     vec3 wood=mix(vec3(.128,.092,.065),vec3(.53,.397,.281),smoothstep(.22,.72,streak*.69+grain*.49));
     wood=mix(wood,vec3(.151,.189,.086),1.-smoothstep(.04,.21,coord.y+.14*(grain-.5)));
     gl_FragColor=vec4(fog(light(wood*level*(.6+.54*smoothstep(0.,.34,coord.y)))),1.);
   }`,
  });
  const bark = batch(new T.CylinderGeometry(0.47, 1, 1, 7).translate(0, 0.5, 0), barkMat, trees.length);
  const frustum = new T.Frustum(),
    vp = new T.Matrix4(),
    sphere = new T.Sphere(new T.Vector3(), 15),
    m = new T.Matrix4();
  function update(cam) {
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    pine.count = bark.count = 0;
    const radius = low ? 348 : 554;
    const eye = cam.position;
    for (let i = Math.floor((eye.x - radius) / 80); i <= Math.floor((eye.x + radius) / 80); i++)
      for (let j = Math.floor((eye.z - radius) / 80); j <= Math.floor((eye.z + radius) / 80); j++) {
        const cell = cells.get(i + 64 * j);
        if (!cell) continue;
        for (const { x, y, z, h, id } of cell) {
          const d = sphere.center.set(x, y + h * 0.5, z).distanceToSquared(eye);
          if (d > radius * radius || !frustum.intersectsSphere(sphere)) continue;
          if (d > 60000 && id % (low ? 4 : 2) !== 0) continue;
          if (d < 0.26) continue;
          const width = h * 0.77;
          pine.setMatrixAt(pine.count++, m.makeScale(width, h, id % 4).setPosition(x, y, z));
          if (d < 5700)
            pine.setMatrixAt(pine.count++, m.makeScale(-width, h, (id + 1) % 4).setPosition(x, y, z));
          const r = 0.058 + h * 0.011;
          bark.setMatrixAt(
            bark.count++,
            m.makeScale(r, Math.min(3.4, h * 0.45), r).setPosition(x, y - 0.21, z),
          );
        }
      }
    for (const o of [pine, bark]) {
      o.instanceMatrix.clearUpdateRanges();
      if (o.count) o.instanceMatrix.addUpdateRange(0, o.count * 16);
      o.instanceMatrix.needsUpdate = true;
    }
  }
  return {
    update,
    dispose() {
      cells.clear();
    },
  };
}
