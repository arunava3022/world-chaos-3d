import { channels } from './rivers.js';
import { clearGround, wildlife } from './ecology.js';
import { local, grade, habitat, passage } from './terrain-features.js';
import { dispose, roads, eruptions, drivePose } from './scenery.js';
import { monuments } from './monuments.js';
import * as T from 'three';
import { Region, noise } from './region.js';
import * as gl from './nature-shaders.js';
const { clamp, damp, lerp, smoothstep } = T.MathUtils;
const uniform = (value) => ({ value });

function conifer() {
  const geo = new T.BufferGeometry(),
    p = [],
    t = [];
  // Four staggered whorls, with alternating long and short boughs.
  for (let i = 0; i < 4; i++) {
    const bottom = i * 0.2 - 0.075,
      rad = 0.22 - i * 0.039;
    for (let j = 0; j < 8; j++) {
      const point = (k) => {
        const a = k * Math.PI * 0.25 + i * 0.62;
        return [Math.sin(a) * rad, bottom + (k % 2) * 0.048, Math.cos(a) * rad];
      };
      p.push(...point(j), ...point(j + 1), 0, bottom + 0.47 - i * 0.019, 0);
      for (const b of [0.65, 0.66, 1.23]) t.push(b, b, b);
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('tintValue', new T.Float32BufferAttribute(t, 3));
  geo.computeVertexNormals();
  return geo;
}

export class Wilderness {
  constructor(geo, renderer) {
    this.geo = geo;
    this.renderer = renderer;
    this.scene = new T.Scene();
    this.scene.fog = new T.FogExp2(0xc7d7e6, 0.012);
    const sun = new T.DirectionalLight(0xffebcc, 2);
    sun.position.set(-1, 0.49, -0.63);
    this.scene.add(sun, new T.HemisphereLight(0xeaf6ff, 0x968476, 1.6));
    this.cam = new T.PerspectiveCamera(64, 1, 0.038, 480);
    this.reflected = new T.PerspectiveCamera();
    this.rt = new T.WebGLRenderTarget(640, 384, { depthBuffer: true });
    const stone = new T.DataTexture(geo.alpine, 512, 512);
    stone.magFilter = T.LinearFilter;
    stone.minFilter = T.LinearMipmapLinearFilter;
    stone.wrapT = stone.wrapS = T.MirroredRepeatWrapping;
    stone.generateMipmaps = true;
    stone.needsUpdate = true;
    this.u = {
      riverMask: uniform(null),
      glade: uniform(new T.Vector4()),
      stoneMap: uniform(stone),
      sun: uniform(new T.Vector3(-1, 0.49, -0.63).normalize()),
      time: uniform(0),
      detail: uniform(geo.planet.detail),
      reflection: uniform(1),
      clouds: uniform(1),
      depths: uniform(null),
      mirror: uniform(this.rt.texture),
      span: uniform(420),
      origin: uniform(new T.Vector2()),
      resolution: uniform(new T.Vector2()),
    };
    const mat = (name, params = {}) =>
      new T.ShaderMaterial({
        uniforms: this.u,
        vertexShader: gl[name + 'VS'],
        fragmentShader: gl[name + 'FS'],
        ...params,
      });
    const sky = new T.Mesh(
      new T.SphereGeometry(1, 40, 20),
      mat('sky', { side: T.BackSide, depthWrite: false }),
    );
    sky.frustumCulled = false;
    sky.renderOrder = 3;
    this.land = new T.Mesh(new T.BufferGeometry(), mat('land'));
    this.water = new T.Mesh(new T.BufferGeometry(), mat('water'));
    this.water.renderOrder = 1;
    this.trees = new T.InstancedMesh(conifer(), mat('tree'), 12500);
    // Reserve the color attribute even when a cold or barren patch has no trees.
    this.trees.setColorAt(0, new T.Color(0xffffff));
    this.trees.frustumCulled = false;
    this.trees.renderOrder = 2;
    this.scene.add(this.land, this.water, this.trees, sky);
    this.timer = 0;
  }
  begin(site, quality) {
    this.ride = null;
    this.focus = null;
    this.site = site;
    this.quality = quality;
    this.setRegion(new Region(this.geo, site, quality));
    this.pose = this.region.approach();
    this.goal = this.pose.y;
    this.timer = 0;
    this.grow();
  }
  setRegion(r) {
    this.region = r;
    dispose(this.details);
    this.details = new T.Group();
    this.scene.add(this.details);
    roads(r, this.details);
    this.ash = eruptions(r, this.details);
    this.fauna = wildlife(r, this.details);
    this.route = r.roads[0];
    this.preserve = r.sanctuaries.find((a) => a.near);
    const grove = this.preserve;
    const name = grove?.residents[0][1];
    this.u.glade.value.set(
      grove?.x || 0,
      grove?.z || 0,
      !grove ? 0 : name === 'Ice' ? 3 : ['Acacia', 'Eucalyptus', 'Date palm'].includes(name) ? 2 : 1,
      grove?.joined ? 1 : 0,
    );
    this.vent = r.vents
      .slice()
      .sort(
        (a, b) => Math.hypot(a.x - r.x - 210, a.z - r.z - 210) - Math.hypot(b.x - r.x - 210, b.z - r.z - 210),
      )[0];
    this.ride = null;
    this.monuments = monuments(this.scene, r, this.monuments);
    this.u.origin.value.set(r.x, r.z);
    const { n, x, z, size, heights: h } = r;
    const geo = new T.PlaneGeometry(size, size, n - 1, n - 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(x + size / 2, 0, z + size / 2);
    const pos = geo.attributes.position,
      biome = new Float32Array(n * n * 4),
      depth = new Uint8Array(n * n);
    for (let k = 0; k < h.length; k++) {
      pos.setY(k, h[k]);
      biome[k * 4] = r.green[k];
      biome[k * 4 + 1] = r.ice[k];
      biome[k * 4 + 2] = r.shadow[k];
      biome[k * 4 + 3] = r.ao[k];
      depth[k] = clamp((-h[k] / 12) * 255, 0, 255);
    }
    geo.setAttribute('heat', new T.BufferAttribute(r.heat, 1));
    geo.setAttribute('bore', new T.BufferAttribute(r.bore, 3));
    this.u.riverMask.value?.dispose();
    const riverTexture = new T.CanvasTexture(channels(r));
    riverTexture.flipY = false;
    this.u.riverMask.value = riverTexture;
    geo.setAttribute('biome', new T.BufferAttribute(biome, 4));
    geo.computeVertexNormals();
    this.land.geometry.dispose();
    this.land.geometry = geo;
    this.water.geometry.dispose();
    this.water.geometry = new T.PlaneGeometry(size, size)
      .rotateX(-Math.PI / 2)
      .translate(x + size / 2, 0, z + size / 2);
    const dt = new T.DataTexture(depth, n, n, T.RedFormat);
    dt.magFilter = dt.minFilter = T.LinearFilter;
    dt.needsUpdate = true;
    this.u.depths.value?.dispose();
    this.u.depths.value = dt;
    this.lastPatch = null;
  }
  grow() {
    const { x, z } = this.pose,
      { n, green, step, ice, shadow } = this.region;
    const mat = new T.Matrix4(),
      c = new T.Color();
    const ox = Math.round(x / 8) * 8,
      oz = Math.round(z / 8) * 8;
    this.lastPatch = [ox, oz];
    const side = this.quality === 'high' ? 34 : this.quality === 'low' ? 19 : 25;
    const biome = habitat(this.region, ox, oz);
    const dry = biome.residents.some(([, tree]) =>
      ['Acacia', 'Eucalyptus', 'Ice', 'Date palm'].includes(tree),
    );
    let count = 0;
    forestLoop: for (let j = -side * 4; j < side * 4; j++)
      for (let i = -side * 4; i < side * 4; i++) {
        const a = ox + i * 0.25,
          b = oz + j * 0.25;
        const rand = noise(a * 4 + 79, b * 4 + 124),
          rand2 = noise(a * 4 + 27, b * 4 - 76);
        const falloff = smoothstep(Math.hypot(a - ox, b - oz) / side, 0.28, 1);
        if (rand2 < -0.04 + falloff * 1.05) continue;
        const px = a + rand * 0.12,
          pz = b + rand2 * 0.14;
        const h = this.region.get(px, pz);
        if (h < 0.31 || h > 5.4) continue;
        const k = Math.round((pz - this.region.z) / step) * n + Math.round((px - this.region.x) / step);
        if (!clearGround(this.region, px, pz) || (dry && rand2 < 0.83)) continue;
        if (this.preserve && Math.hypot(this.preserve.x - px, this.preserve.z - pz) < 9) continue;
        const forest =
          noise(px * 0.37, pz * 0.37) * 0.29 +
          noise(px * 0.137, pz * 0.137) * 0.24 +
          green[k] -
          0.45 * ice[k];
        if (forest < 0.72 || this.land.geometry.attributes.normal.getY(k) < 0.69) continue;
        const scale =
          (0.274 + rand * 0.105 + rand2 * 0.04) * clamp((6 - h) * 0.42, 0.5, 1) * (1 - 0.52 * falloff);
        mat.makeScale(scale, scale, scale).setPosition(px, h - 0.036, pz);
        this.trees.setMatrixAt(count, mat);
        c.setRGB(0.059 + rand * 0.022, 0.189 + rand * 0.038, 0.101 + rand2 * 0.014).multiplyScalar(
          (0.63 + 0.37 * shadow[k]) * (1 + rand2 * 0.17),
        );
        this.trees.setColorAt(count++, c);
        if (count === this.trees.instanceMatrix.count) break forestLoop;
      }
    this.trees.count = Math.min(count, this.trees.instanceMatrix.count);
    this.trees.instanceMatrix.needsUpdate = true;
    if (this.trees.instanceColor) this.trees.instanceColor.needsUpdate = true;
  }
  // Guided viewpoints use the same camera as free flight.
  visit(key) {
    this.focus = key;
    this.ride = null;
    this.timer = 2;
    this.lastPatch = null;
    const p = this.pose;
    if (key === 'road' && this.route) {
      const route = this.route;
      if (Math.abs(route.x - this.region.x - 210) > 40 || Math.abs(route.z - this.region.z - 210) > 40) {
        this.setRegion(new Region(this.geo, this.site, this.quality, route.x, route.z));
      }
      this.ride = { road: route, s: route.tunnel ? -14 : -27, paused: false, yaw: 0, pitch: 0 };
      Object.assign(p, drivePose(route, this.ride.s));
    } else if (key === 'wild' && this.preserve) {
      const { x, z, h } = this.preserve;
      const distance = this.preserve.marine ? 6.7 : 4.25;
      let y = this.preserve.marine ? 2.15 : h + 1.17;
      for (let i = 0; i <= distance; i += 0.25) y = Math.max(y, this.region.get(x, z + i) + 0.48);
      Object.assign(p, { x, y, z: z + distance, yaw: 0, pitch: Math.atan2(h + 0.75 - y, distance) });
    } else if (key === 'lava' && this.vent) {
      const { x, z, rim } = this.vent;
      Object.assign(p, { x: x + 8, y: rim + 9, z: z + 18, yaw: -Math.atan2(8, 18), pitch: -0.43 });
    } else {
      this.focus = null;
      Object.assign(p, this.region.approach());
    }
    this.goal = p.y;
  }
  free() {
    if (this.ride) {
      // Exit above the terrain, never inside the mountain.
      const p = this.pose;
      this.goal = p.y = Math.max(p.y, this.region.get(p.x, p.z) + 1.8);
    }
    this.ride = null;
    this.focus = null;
  }
  look(dx, dy) {
    if (this.ride) {
      this.ride.yaw = clamp(this.ride.yaw + dx * 0.0039, -2.7, 2.7);
      this.ride.pitch = clamp(this.ride.pitch - dy * 0.0036, -1.2, 1.2);
      return;
    }
    this.pose.yaw += dx * 0.0039;
    this.pose.pitch = clamp(this.pose.pitch - dy * 0.0036, -1.552, 1.19);
  }
  scale(factor) {
    this.free();
    const bore = passage(this.region.roads, this.pose, this.pose);
    const floor = bore?.floor ?? Math.max(0, this.region.get(this.pose.x, this.pose.z));
    this.goal = clamp(floor + (this.goal - floor) / factor, 0.09, 85);
  }
  teleport(x, z) {
    this.free();
    Object.assign(this.pose, { x, z });
    this.goal = this.pose.y = Math.max(4, Math.max(0, this.region.get(x, z)) + 6);
    this.lastPatch = null;
  }
  fly(dt, view, settings) {
    const { pose: p, cam } = this;
    this.timer += dt;
    const down = (k) => Number(view.keys.has(k));
    const dx = down('KeyD') - down('KeyA') + view.stick.x,
      dz = down('KeyW') - down('KeyS') - view.stick.y;
    const up = down('Space') - Math.max(down('ShiftLeft'), down('ShiftRight'));
    if (this.ride && (up || Math.abs(dx) > 0.3)) this.free();
    if (this.ride) {
      const trip = this.ride;
      trip.s = clamp(trip.s + dt * (dz ? dz * 4 : trip.paused ? 0 : 2.12), -31, 30);
      if (trip.s >= 30) trip.paused = true;
      Object.assign(p, drivePose(trip.road, trip.s));
      p.pitch += trip.pitch;
      p.yaw += trip.yaw;
      this.goal = p.y;
    } else {
      if (up || dx || dz) this.focus = null;
      const old = { x: p.x, y: p.y, z: p.z };
      const altitude = Math.max(0.25, p.y - Math.max(0, this.region.get(p.x, p.z)));
      const speed =
        (dt * clamp(1.2 + altitude * 0.86, 1.8, 43) * (down('KeyF') ? 3 : 1)) /
        Math.max(1, Math.hypot(dx, dz));
      const ca = Math.cos(p.yaw),
        sa = Math.sin(p.yaw);
      p.x += (dx * ca + dz * sa) * speed;
      p.z += (dx * sa - dz * ca) * speed;
      if (
        Math.abs(p.x - this.region.x - 210) > 49 ||
        Math.abs(p.z - this.region.z - 210) > 49 ||
        this.quality !== settings.quality
      ) {
        this.quality = settings.quality;
        this.setRegion(new Region(this.geo, this.site, this.quality, p.x, p.z));
      }

      this.goal = clamp(this.goal + up * dt * (1.3 + altitude * 0.99), 0.09, 85);
      const tunnel = passage(this.region.roads, old, p);
      if (tunnel) {
        p.x = tunnel.x;
        p.z = tunnel.z;
        this.goal = clamp(this.goal, tunnel.floor, tunnel.cap);
        p.y = clamp(damp(p.y, this.goal, 7, dt), tunnel.floor, tunnel.cap);
      } else {
        const floor = Math.max(
          0,
          this.region.get(p.x, p.z),
          this.region.get(p.x + 0.28 * sa, p.z - 0.28 * ca),
        );
        p.y = Math.max(floor + 0.14, damp(p.y, this.goal, 7, dt));
        for (const road of this.region.roads) {
          const { s, b } = local(road, p.x, p.z);
          if (Math.abs(s) < 32 && Math.abs(b) < 0.43) p.y = Math.max(p.y, grade(road, s) + 0.135);
        }
      }
    }
    if (!this.lastPatch || Math.abs(this.lastPatch[0] - p.x) > 6 || Math.abs(this.lastPatch[1] - p.z) > 6)
      this.grow();
    this.ash(this.u.time.value, p);
    this.fauna(this.u.time.value, p);
    const ease = 1 - smoothstep(this.timer, 0, 1.55);
    cam.position.set(p.x, p.y + ease * 50, p.z);
    cam.rotation.set(lerp(p.pitch, -1.04, ease), -p.yaw, 0, 'YXZ');
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.u.time.value += dt;
    this.u.clouds.value = Number(settings.clouds);
  }
  render() {
    const { renderer, cam, u } = this;
    renderer.getDrawingBufferSize(u.resolution.value);
    u.reflection.value = Number(this.quality !== 'low' && !this.ride);
    if (u.reflection.value) {
      this.rt.setSize(
        this.quality === 'high' ? 640 : 384,
        Math.round((this.quality === 'high' ? 640 : 384) / clamp(cam.aspect, 0.72, 3)),
      );
      this.reflected.copy(cam);
      this.reflected.position.y = -cam.position.y;
      this.reflected.rotation.set(-cam.rotation.x, cam.rotation.y, 0, 'YXZ');
      this.water.visible = false;
      this.trees.visible = false;
      this.details.visible = false;
      renderer.setRenderTarget(this.rt);
      renderer.render(this.scene, this.reflected);
      renderer.setRenderTarget(null);
      this.water.visible = true;
      this.trees.visible = true;
      this.details.visible = true;
    }
    renderer.render(this.scene, cam);
  }
}
