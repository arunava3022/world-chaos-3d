import { cityPeople } from './city-people.js';
import { highwayScene } from './highway.js';
import { highwayTraffic } from './traffic.js';
import { highwayX, routeSegment } from './highway-map.js';
import { planar } from './planar.js';
import * as T from 'three';
import { line, bank, farBank, wall, cascades } from './pass-map.js';
import { vertex, air, terrainFrag, roadFrag, riverFrag, fallsFrag } from './pass-shaders.js';
import { streetSky } from './street-scene.js';

const clamp = T.MathUtils.clamp,
  mix = T.MathUtils.lerp;
const hash = (x, z) => {
  const f = Math.sin(x * 35.27 + z * 417.21) * 5874;
  return f - Math.floor(f);
};
function noise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z);
  let a = x - i,
    b = z - j;
  a *= a * (3 - 2 * a);
  b *= b * (3 - 2 * b);
  return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}
function ridges(x, z) {
  let h = 0;
  for (let k = 0; k < 6; k++) {
    h += (1 - Math.abs(noise(x, z) * 2 - 1)) / 2 ** k;
    [x, z] = [x * 1.7 + z * 1.2, z * 1.7 - x * 1.2];
  }
  return h;
}
// Individually taper each bough, interrupting the silhouette with gaps
// between tiers. Reuse the cutout texture when revisiting the pass.
let spruce;
function foliage() {
  if (spruce) return spruce;
  const can = Object.assign(document.createElement('canvas'), { width: 1536, height: 512 });
  const c = can.getContext('2d');
  let seed = 839;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 4; i++) {
    c.save();
    c.translate(192 + 384 * i, 0);
    c.fillStyle = '#4f4137';
    c.beginPath();
    c.moveTo(-5, 512);
    c.lineTo(0, 6);
    c.lineTo(6, 512);
    c.fill();
    const count = 105 + Math.floor(random() * 45);
    for (let j = 0; j < count; j++) {
      const h = (count - j) / count,
        s = Math.cos(2.39 * j),
        k = h * (410 + i * 14) + 5;
      const extent = (0.5 + random() * 0.55) * (0.84 + 0.22 * Math.sin(18 * h + i)) * Math.pow(h, 0.72) * 128;
      const x = s * extent,
        drop = extent * (0.2 + 0.29 * random());
      const tint = (0.46 + random() * 0.65) * (0.95 - 0.27 * h) * (1.1 - 0.39 * s);
      c.strokeStyle = '#292a22';
      c.lineWidth = 0.8 + h;
      c.beginPath();
      c.moveTo(0, k);
      c.lineTo(x, k + drop);
      c.stroke();
      for (let l = 0; l < 2; l++) {
        const lit = tint * (l ? 1.28 : 0.75);
        c.fillStyle = 'rgb(' + [52, 86 + 5 * i, 63 + i].map((a) => Math.floor(a * lit)).join(',') + ')';
        c.beginPath();
        for (let m = 0; m < 28; m++) {
          const t = random(),
            a = t * x + (random() - 0.5) * (0.17 * extent + 4),
            b = k + t * drop + random() * 8 - l * 6;
          const dx = (random() - 0.5) * 16 + x * 0.13,
            dy = (0.3 + random()) * (2 + extent * 0.13);
          c.moveTo(a, b - 1);
          c.lineTo(a + dx, b + dy);
          c.lineTo(a + 2 + 3 * h, b);
          c.lineTo(a + dx * 1.4, b + dy * 0.45);
          c.lineTo(a, b - 4);
        }
        c.fill();
      }
    }
    c.restore();
  }
  spruce = new T.CanvasTexture(can);
  return spruce;
}
const rim = (z) => 32 * wall(z) + 4 + noise(z / 25, 3) * 4;
const taper = (z) => 1 - T.MathUtils.smoothstep(Math.abs(z), 875, 1000);
function flank(q, z) {
  return taper(z) * shelf(q, z);
}
function shelf(q, z) {
  return (
    -0.36 +
    Math.min(1, q / 0.16) * rim(z) +
    Math.min(q, 1) * (0.9 + 7 * noise(z * 0.11, q * 0.132)) +
    q * (0.08 + 0.22 * noise(z * 0.008, q * 0.015)) +
    (ridges(z * 0.018, q * 0.029) - 1) * Math.min(16, q * 0.81)
  );
}
function meshGrid(nx, nz, at, material) {
  const xyz = [],
    uv = [],
    idx = [];
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const [x, y, z, s = i / nx, t = j / nz] = at(i / nx, j / nz, i, j);
      xyz.push(x, y, z);
      uv.push(s, t);
      if (i && j) {
        const a = j * (nx + 1) + i;
        idx.push(a - nx - 2, a - 1, a, a - nx - 2, a, a - nx - 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new T.Mesh(g, material);
}
function passEnvironment(group, u, world, block, ctx) {
  const low = world.low;
  function mat(fragmentShader, opts = {}) {
    return new T.ShaderMaterial({
      uniforms: u,
      vertexShader: vertex,
      fragmentShader,
      side: T.DoubleSide,
      ...opts,
    });
  }
  const stone = mat(terrainFrag);
  const add = (nx, nz, sample, material) => {
    // Segment long slopes so the camera can cull terrain behind the car.
    if (nx > 10 && nz >= 200) {
      for (let j = 0; j < nz; j += 70) {
        const rows = Math.min(nz - j, 70);
        group.add(meshGrid(nx, rows, (s, t, i, k) => sample(s, (k + j) / nz, i, k + j), material));
      }
      return;
    }
    const mesh = meshGrid(nx, nz, sample, material);
    group.add(mesh);
    return mesh;
  };
  // Layered relief, with tessellation concentrated near the banks.
  add(
    low ? 200 : 370,
    low ? 44 : 75,
    (s, t) => {
      const a = s * Math.PI * 2,
        bx = Math.sin(a),
        bz = Math.cos(a);
      const r = 1 / Math.max(Math.abs(bx) / 534, Math.abs(bz) / 1240) + t * 1470;
      const x = 182 + r * bx,
        z = r * bz;
      const h = ridges(x * 0.0028, z * 0.0028);
      return [
        x,
        -7 +
          (Math.abs(z) < 1110 ? 1 : T.MathUtils.smoothstep(Math.abs(x - highwayX(z)), 142, 415)) *
            Math.min(1, t * 3.65) *
            Math.max(0, 83 + (h - 0.59) * 342) *
            (0.65 + 0.47 * noise(x * 0.002, z * 0.002)),
        z,
      ];
    },
    stone,
  );
  add(
    38,
    low ? 300 : 600,
    (s, t) => {
      const z = t * 2000 - 1000,
        q = s * s * 297;
      const x =
        farBank(z) -
        q +
        Math.min(q * 1.5, 1) * (0.76 * Math.sin(s * 81 + z * 0.94) + 0.43 * Math.cos(51 * s + z * 0.41));
      return [x, flank(q, z), z];
    },
    stone,
  );
  add(
    30,
    low ? 200 : 310,
    (s, t) => {
      const z = t * 2000 - 1000,
        x = mix(line(z) + 6.35, 353.65 - 0.42 * line(z), s);
      return [x, taper(z) * Math.sin(Math.PI * s) ** 1.16 * (23 + 38 * ridges(x * 0.012, z * 0.009)), z];
    },
    stone,
  );
  // Mountain floor, distant banks and turnarounds. Keep the driveable
  // surface level so tyres and on-foot characters both meet the ground.
  add(
    1,
    400,
    (s, t) => {
      const z = t * 2000 - 1000;
      return [mix(line(z) + 5, 1700, s), -0.12, z];
    },
    stone,
  );
  add(
    2,
    400,
    (s, t) => {
      const z = t * 2000 - 1000;
      return [mix(bank(z), line(z) + 6.5, s), -0.065, z];
    },
    stone,
  );
  add(
    2,
    400,
    (s, t) => {
      const z = t * 2000 - 1000;
      return [mix(353 - 0.42 * line(z), 480, s), -0.07, z];
    },
    stone,
  );
  add(
    1,
    400,
    (s, t) => {
      const z = t * 2000 - 1000;
      return [mix(-1700, farBank(z), s), -0.135, z];
    },
    stone,
  );
  const road = block.loop;
  add(
    1,
    road.length,
    (s, t, i, j) => {
      const r = road[j % road.length],
        before = road[(j + road.length - 1) % road.length],
        side = (s - 0.5) * 12.65;
      return [
        r.a.x - (r.dz + before.dz) * side * 0.5,
        0,
        r.a.z + (r.dx + before.dx) * side * 0.5,
        side,
        j === road.length ? block.length : r.along,
      ];
    },
    mat(roadFrag, { defines: { SUMMIT_LOOP: 1 } }),
  );
  const river = add(
    2,
    400,
    (s, t) => {
      const z = t * 2000 - 1000;
      return [mix(farBank(z) - 0.4, bank(z) + 0.26, s), -0.105, z];
    },
    mat(riverFrag),
  );
  for (const center of cascades) {
    add(
      28,
      24,
      (s, t) => {
        const z = center + (s - 0.5) * (12 + 5 * (1 - t)),
          x = farBank(z) + 0.51 + 4.25 * Math.sqrt(1 - t) + 0.27 * Math.sin(s * 59 + t * 3);
        return [x, (rim(z) + 0.65) * t - 0.1, z];
      },
      mat(fallsFrag, { transparent: true, depthWrite: false }),
    );
  }
  // Alpha cutouts face the camera, with terrain shadows baked once into
  // a local mask at startup instead of re-rendering a shadow map each frame.
  const trees = [],
    rockPile = [],
    rails = [],
    posts = [],
    markers = [];
  const object = new T.Object3D();
  function place(list, x, y, z, sx, sy, sz, yaw = 0, tint = 0xffffff, rz = 0) {
    object.position.set(x, y, z);
    object.scale.set(sx, sy, sz);
    object.rotation.set(0, yaw, rz, 'YXZ');
    object.updateMatrix();
    list.push([object.matrix.clone(), tint]);
  }
  function instances(items, geometry, material) {
    const mesh = new T.InstancedMesh(geometry, material, items.length);
    for (const [i, [matrix, tint]] of items.entries()) {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new T.Color(tint));
    }
    group.add(mesh);
    return mesh;
  }
  function tree(x, y, z, h, id) {
    if (!low || id % 2 === 0) trees.push({ x, y, z, h, id });
    if (y > 3 || Math.abs(z) > 4850) return;
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(0.93);
    ctx.fillStyle = '#161722bf';
    ctx.beginPath();
    ctx.moveTo(-h * 0.14, 0);
    ctx.lineTo(0, h * 1.22);
    ctx.lineTo(h * 0.14, 0);
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 2100; i++) {
    const z = 1980 * hash(6, i) - 990,
      span = hash(i, 34),
      h = 5 + hash(i, 231) * 13;
    if (i % 3 === 0) {
      const q = 1 + 113 * span ** 2;
      tree(farBank(z) - q, flank(q, z) - 1, z, h, i);
    } else if (i % 3 === 1) {
      const s = 0.007 + span ** 3 * 0.31;
      const x = mix(line(z) + 6.35, 353.65 - 0.42 * line(z), s);
      const y = taper(z) * Math.sin(Math.PI * s) ** 1.16 * (23 + 38 * ridges(x * 0.012, z * 0.009));
      tree(x, y - 0.65, z, h, i);
    } else {
      tree(368 - line(z) * 0.42 + 86 * span ** 2, -0.24, z, h, i);
    }
    if (i % 4 === 0) {
      const near = i % 8 === 0,
        size = 0.25 + hash(i, 761) * (near ? 0.97 : 3.45);
      const x = near ? bank(z) + 0.04 : farBank(z) + 1 + hash(i, 1) * 4.4;
      place(rockPile, x, -0.23, z, size * 1.37, size * 0.85, size, span * 6, 0x999b92, span);
    }
  }
  for (const [i, r] of road.entries()) {
    const { x, z } = r.a,
      yaw = Math.atan2(r.dx, -r.dz);
    if (i < 400) {
      if (i % 4 === 0 || i % 4 === 1) {
        place(posts, x + 5.92, 0.368, z, 0.15, 0.82, 0.17, yaw, 0xd2d6d9);
        place(markers, x + 5.92, 0.68, z, 0.172, 0.122, 0.191, yaw, 0xff842c);
      }
      if (i % 14 < 10 || Math.abs(z + 105) < 30) {
        const px = x + r.dz * 5.94,
          pz = z - r.dx * 5.94;
        place(
          rails,
          px + r.dx * r.len * 0.5,
          0.546,
          pz + r.dz * r.len * 0.5,
          0.112,
          0.185,
          r.len + 0.14,
          -yaw,
          0xb7bac0,
        );
        place(posts, px, 0.31, pz, 0.162, 0.644, 0.141, -yaw, 0x60636b);
        place(markers, px, 0.561, pz, 0.15, 0.12, 0.098, -yaw, 0xffb441);
      }
    } else if (i % 3 === 0 && (x > 16 || Math.abs(z) > 1070)) {
      for (const side of [-6, 6]) {
        place(posts, x + r.dz * side, 0.4, z - r.dx * side, 0.16, 0.81, 0.16, -yaw, 0xd2d4d9);
        place(markers, x + r.dz * side, 0.67, z - r.dx * side, 0.19, 0.134, 0.172, -yaw, 0xff7c24);
      }
    }
  }
  for (let i = 0; i < 470; i++) {
    const z = hash(71, i) * 2000 - 1000,
      s = 0.23 + hash(69, i) * 1.42;
    place(rockPile, line(z) + 7.08 + s, 0.06, z, 1.36 * s, 1.19 * s, 2 * s, z, 0x838584, s * 0.39);
  }
  instances(
    rockPile,
    new T.DodecahedronGeometry(1, 0),
    new T.MeshLambertMaterial({ flatShading: true, map: u.rock.value, color: 0xdadae2 }),
  );
  instances([...rails, ...posts], new T.BoxGeometry(), new T.MeshLambertMaterial());
  instances(markers, new T.BoxGeometry(), new T.MeshBasicMaterial());
  const extension = highwayScene({
    group,
    u,
    block,
    ctx,
    meshGrid,
    stone,
    mat,
    place,
    instances,
    tree,
    hash,
    noise,
    ridges,
    low,
  });
  const treeMat = new T.ShaderMaterial({
    uniforms: { ...u, atlas: { value: foliage() } },
    side: T.DoubleSide,
    vertexShader: `
 varying vec3 p,n;
 varying vec2 coord;
 void main(){
   vec3 a=instanceMatrix[3].xyz;
   vec3 right=vec3(viewMatrix[0].x,0.,viewMatrix[2].x);
   p=a+position.x*right*instanceMatrix[0].x+vec3(0.,position.y*instanceMatrix[1].y,0.);
   coord=vec2((uv.x+instanceMatrix[2].z)*.25,uv.y);
   n=vec3(instanceMatrix[0].x);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
    fragmentShader:
      air +
      `
 uniform sampler2D atlas;
 void main(){
  vec4 v=texture2D(atlas,coord);
  if(v.a<.45)discard;
  vec3 c=v.rgb*(.84+coord.y*.52+.19*fract(n.x));
  gl_FragColor=vec4(fog(light(c)),1.);
 }`,
  });
  const pine = new T.InstancedMesh(new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), treeMat, trees.length);
  pine.frustumCulled = false;
  group.add(pine);
  const frustum = new T.Frustum(),
    vp = new T.Matrix4(),
    sphere = new T.Sphere(new T.Vector3(), 19);
  function cull(cam) {
    extension.cull(cam);
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    pine.count = 0;
    for (const { x, y, z, h, id } of trees) {
      sphere.center.set(x, y + 6, z);
      if (
        sphere.center.distanceToSquared(cam.position) > (low ? 85000 : 310000) ||
        !frustum.intersectsSphere(sphere)
      )
        continue;
      object.position.set(x, y, z);
      object.scale.set(h * 0.83, h, id % 4);
      object.rotation.set(0, 0, 0);
      object.updateMatrix();
      pine.setMatrixAt(pine.count++, object.matrix);
    }
    pine.instanceMatrix.needsUpdate = true;
  }
  return { river, cull, extension };
}

// Integrate a moving, bounded mist volume where each waterfall breaks.
// Render only its bounding sphere and stop sampling after the exit point.
function waterfallSpray(group, u, low) {
  const shape = new T.SphereGeometry(1, 18, 12);
  for (const z of cascades) {
    const center = new T.Vector3(farBank(z) + 6, 1, z);
    const mist = new T.Mesh(
      shape,
      new T.ShaderMaterial({
        side: T.FrontSide,
        transparent: true,
        depthWrite: false,
        uniforms: { ...u, center: { value: center } },
        vertexShader: `varying vec3 pos;void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
        fragmentShader: `
     uniform sampler2D stone;
     uniform vec3 center;
     uniform float elapsed,dusk;
     varying vec3 pos;
     void main(){
       vec3 ray=normalize(pos-cameraPosition);
       float span=max(0.,2.*dot(center-pos,ray));
       float density=0.;
       const int count=${low ? 4 : 9};
       for(int i=0;i<count;i++){
         vec3 q=(pos-center+span*(float(i)+.5)/float(count)*ray)*vec3(.075,.145,.07);
         float noise=texture2D(stone,vec2(q.x+q.z*.79,q.y)-vec2(.12,.27)*elapsed).r;
         density+=max(0.,1.-length(q)+noise*.51)*noise;
       }
       gl_FragColor=vec4(mix(vec3(.87,.974,1.),vec3(1.,.74,.67),dusk),1.-exp(-density*span*.23/float(count)));
     }`,
      }),
    );
    mist.scale.setScalar(17);
    mist.position.copy(center);
    group.add(mist);
  }
}
export function passScene(w, photo) {
  streetSky(w);
  const group = new T.Group(),
    block = w.blocks.get('pass');
  const can = Object.assign(document.createElement('canvas'), { width: 1024, height: 4000 }),
    ctx = can.getContext('2d');
  ctx.scale(1, 0.4);
  ctx.translate(432, 5000);
  const shadows = new T.CanvasTexture(can);
  shadows.flipY = false;
  const water = planar(w, -0.105);
  const u = {
    ...w.uniforms,
    rock: { value: photo('rock.webp') },
    shadows: { value: shadows },
    ...water.uniforms,
  };
  const { river, cull, extension } = passEnvironment(group, u, w, block, ctx);
  ctx.resetTransform();
  const blur = Object.assign(document.createElement('canvas'), { width: 1024, height: 4000 });
  const brush = blur.getContext('2d');
  brush.filter = 'blur(1.3px)';
  brush.drawImage(can, 0, 0);
  shadows.image = blur;
  shadows.needsUpdate = true;
  waterfallSpray(group, u, w.low);
  w.scene.add(group);
  const population = new T.Group();
  group.add(population);
  const people = cityPeople(population);
  w.routeAt = (z) => routeSegment(block, z);
  const flow = highwayTraffic(group, w);
  function draw(renderer, cam, dt) {
    flow.update();
    cull(cam);
    water.render(renderer, cam, dt, river, cam.position.x < 160 && Math.abs(cam.position.z) < 1100);
  }
  function dispose() {
    extension.dispose();
    water.dispose();
    shadows.dispose();
    group.removeFromParent();
    group.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
  }
  function ceiling({ x, z }) {
    if (Math.abs(z) > 1000) return 0;
    const q = farBank(z) - x;
    if (q > 0) return Math.max(0, flank(q, z));
    const s = clamp((x - line(z) - 6.35) / (347.3 - 1.42 * line(z)), 0, 1);
    return taper(z) * Math.sin(Math.PI * s) ** 1.16 * (23 + 38 * ridges(x * 0.012, z * 0.009));
  }
  return { draw, dispose, ceiling, people, blocked: flow.blocked };
}
