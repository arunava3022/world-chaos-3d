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
    const sun = new T.DirectionalLight(0xffebcc,2);
    sun.position.set(-1,.49,-.63);
    this.scene.add(sun,new T.HemisphereLight(0xeaf6ff,0x968476,1.6));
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
    this.trees.frustumCulled = false;
    this.trees.renderOrder = 2;
    this.scene.add(this.land, this.water, this.trees, sky);
    this.timer = 0;
  }
  begin(site, quality) {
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
    this.monuments = monuments(this.scene,r,this.monuments);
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
    geo.setAttribute('discharge', new T.BufferAttribute(r.river,1));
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
        if(this.region.river[k]>.12) continue;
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
  look(dx, dy) {
    this.pose.yaw += dx * 0.0039;
    this.pose.pitch = clamp(this.pose.pitch - dy * 0.0036, -1.552, 1.19);
  }
  scale(factor) {
    const floor = Math.max(0, this.region.get(this.pose.x, this.pose.z));
    this.goal = clamp(floor + (this.goal - floor) / factor, 0.09, 85);
  }
  teleport(x, z) {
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
    const altitude = Math.max(0.25, p.y - Math.max(0, this.region.get(p.x, p.z)));
    const speed =
      (dt * clamp(1.2 + altitude * 0.86, 1.8, 43) * (down('KeyF') ? 3 : 1)) / Math.max(1, Math.hypot(dx, dz));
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
    if (!this.lastPatch || Math.abs(this.lastPatch[0] - p.x) > 6 || Math.abs(this.lastPatch[1] - p.z) > 6)
      this.grow();
    this.goal = clamp(this.goal + up * dt * (1.3 + altitude * 0.99), 0.09, 85);
    const floor = Math.max(0, this.region.get(p.x, p.z), this.region.get(p.x + 0.28 * sa, p.z - 0.28 * ca));
    p.y = Math.max(floor + 0.14, damp(p.y, this.goal, 7, dt));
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
    u.reflection.value = Number(this.quality !== 'low');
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
      renderer.setRenderTarget(this.rt);
      renderer.render(this.scene, this.reflected);
      renderer.setRenderTarget(null);
      this.water.visible = true;
      this.trees.visible = true;
    }
    renderer.render(this.scene, cam);
  }
}
