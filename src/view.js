import { renderScale, FrameBudget } from './resolution.js';
import * as T from 'three';
import { axis, DEG, X, Y, Z } from './planet.js';

const { clamp, lerp, damp, smoothstep } = T.MathUtils;
export const narrow = () => innerWidth / innerHeight < 0.99;
export const compact = () => narrow() || innerWidth < 760 || innerHeight < 530;
export class View {
  constructor(planet, renderer) {
    this.planet = planet;
    this.renderer = renderer;
    this.performance = new FrameBudget();
    this.camera = new T.PerspectiveCamera(32, 1, 0.002, 60);
    this.ray = new T.Raycaster();
    this.ball = new T.Sphere(new T.Vector3(), 1);
    this.keys = new Set();
    this.stick = new T.Vector2();
    this.zoom = this.targetZoom = 1;
    this.mode = 'menu';
    this.edit = 0;
    this.flight = 0;
    this.travel = new T.Quaternion();
    this.height = this.targetHeight = 0.185;
    this.tilt = 49 * DEG;
    this.pauseSpin = 0;
  }
  resize(settings) {
    const scale=renderScale(innerWidth,innerHeight,devicePixelRatio,settings.quality,settings.resolution,this.renderer.capabilities.maxTextureSize,this.performance.factor);
    this.renderer.setDrawingBufferSize(innerWidth,innerHeight,scale);
    const canvas=this.renderer.domElement;
    const picker=document.getElementById('pixels');
    picker.value=settings.resolution||'auto';
    for(const item of picker.options){
      const name={auto:'Auto',1080:'1080p',1440:'1440p',2160:'4K'}[item.value];
      item.textContent=item.selected?name+' · '+canvas.width+' × '+canvas.height:name;
    }
    this.camera.aspect = innerWidth / innerHeight;
  }
  setMode(mode) {
    this.mode = mode;
    this.targetZoom = 1;
    this.keys.clear();
    this.stick.set(0, 0);
    this.focusTarget = null;
    if (mode === 'explore') {
      this.travel.identity();
      this.targetHeight = this.height = 0.185;
      this.tilt = 49 * DEG;
    }
  }
  get flying() {
    return this.mode === 'explore';
  }
  scale(factor) {
    if (this.flying) {
      this.targetHeight = clamp(this.targetHeight / factor, 0.031, 0.64);
    } else {
      this.targetZoom = clamp(this.targetZoom * factor, 0.68, this.mode === 'menu' ? 1.19 : 3.6);
    }
  }
  look(dx, dy) {
    this.travel.multiply(axis(Z, -dx * 0.004));
    this.tilt = clamp(this.tilt - dy * 0.0036, -0.18, 1.62);
  }
  navigate(dt) {
    const has = (k) => Number(this.keys.has(k));
    const dx = has('KeyD') - has('KeyA') + this.stick.x,
      dy = has('KeyW') - has('KeyS') - this.stick.y;
    const speed = ((0.045 + this.height * 0.76) * dt) / Math.max(1, Math.hypot(dx, dy));
    if (dx || dy)
      this.travel
        .multiply(axis(Y, speed * dx))
        .multiply(axis(X, -speed * dy))
        .normalize();
    const up = has('Space') - Math.max(has('ShiftLeft'), has('ShiftRight'));
    if (up) this.scale(Math.exp(-dt * up * 1.2));
    this.height = damp(this.height, this.targetHeight, 8, dt);
  }
  focus(i) {
    const center = this.planet.getCenter(i).applyQuaternion(this.planet.root.quaternion);
    this.focusTarget = new T.Quaternion().setFromUnitVectors(center, Z).multiply(this.planet.root.quaternion);
    this.targetZoom = 1;
  }
  // Project the pointer onto the near hemisphere. Beyond the limb, use
  // the closest point on the silhouette so a drag can reach the edge.
  point(x, y, edge = false) {
    this.ray.setFromCamera({ x: (2 * x) / innerWidth - 1, y: 1 - (2 * y) / innerHeight }, this.camera);
    const ray = this.ray.ray,
      hit = ray.intersectSphere(this.ball, new T.Vector3());
    if (hit) return hit.normalize();
    return edge ? ray.closestPointToPoint(this.ball.center, new T.Vector3()).normalize() : null;
  }
  local(p) {
    return p?.clone().applyQuaternion(this.planet.root.quaternion.clone().invert());
  }
  update(dt, settings, held) {
    const { camera, planet } = this;
    const w = innerWidth,
      h = innerHeight,
      portrait = narrow();
    this.pauseSpin = Math.max(0, this.pauseSpin - dt);
    if (!held && this.mode === 'menu' && settings.spin && !this.pauseSpin) {
      planet.root.quaternion.multiply(axis(Y, -dt * 0.0075));
    }
    if (this.focusTarget) {
      planet.root.quaternion.slerp(this.focusTarget, 1 - Math.exp(-dt * 7));
      if (planet.root.quaternion.angleTo(this.focusTarget) < 0.001) this.focusTarget = null;
    }
    if (this.flying) this.navigate(dt);
    this.edit = damp(this.edit, this.mode === 'menu' ? 0 : 1, 5.4, dt);
    this.flight = clamp(this.flight + dt * (this.flying ? 0.5 : -0.83), 0, 1);
    this.zoom = damp(this.zoom, this.targetZoom, 10, dt);
    const p = smoothstep(this.flight, 0, 1),
      e = smoothstep(this.edit, 0, 1);
    const homeX = portrait ? 0.5 : 0.71 + Math.max(0, this.zoom - 1) * 0.18,
      homeY = portrait ? 0.279 : 0.5;
    const homeR = portrait ? Math.min(w * 0.44, h * 0.207) : Math.min(w * 0.244, h * 0.403);
    const bottomPanel = portrait || (compact() && h >= 530);
    const panelWidth = bottomPanel ? 0 : compact() ? 172 : clamp(w * 0.185, 224, 280);
    const editX = 0.5 + (panelWidth * 0.52) / w;
    const editY = bottomPanel ? Math.min(0.43, 0.5 - 56 / h) : compact() ? 0.45 : 0.516;
    const editR = bottomPanel
      ? Math.min(w * 0.472, Math.min(h * 0.3, Math.max(h * 0.166, (h - 309) * 0.48)))
      : Math.min((w - panelWidth) * 0.425, h * 0.376);
    const cx = lerp(lerp(homeX, editX, e), 0.5, p),
      cy = lerp(lerp(homeY, editY, e), 0.5, p);
    const r = lerp(homeR, editR, e) * this.zoom;
    const startHeight = Math.hypot((0.5 * h) / Math.tan(16 * DEG) / r, 1) - 1;
    const distance = 1 + Math.exp(lerp(Math.log(startHeight), Math.log(this.height), p));
    camera.fov = lerp(32, 64, p);
    camera.quaternion.identity().slerp(this.travel, p);
    camera.position.set(0, 0, distance).applyQuaternion(camera.quaternion);
    camera.quaternion.multiply(axis(X, this.tilt * smoothstep(p, 0.24, 1)));
    camera.near = (distance - 1) * 0.34;
    camera.far = distance + 2;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = 1 - 2 * cx;
    camera.projectionMatrix.elements[9] = 2 * cy - 1;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    this.frame = { x: cx * w, y: cy * h, r };
  }
}
