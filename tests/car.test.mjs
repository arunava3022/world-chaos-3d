import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { streetMotion } from '../src/street-motion.js';

test('Both cached CubeUV maps contain high dynamic range lighting', () => {
  for (const name of ['city', 'sunset']) {
    const buffer = gunzipSync(readFileSync(new URL('../assets/auto-' + name + '.dat', import.meta.url)));
    assert.equal(buffer.length, 384 * 512 * 8);
    const floats = new Uint16Array(buffer.buffer, buffer.byteOffset, buffer.length / 2);
    assert.ok(floats.some((x) => T.DataUtils.fromHalfFloat(x) > 1));
    assert.ok(floats.every((x) => Number.isFinite(T.DataUtils.fromHalfFloat(x))));
  }
});

test('The street shutter respects speed, camera changes, frame budget and reduced graphics', () => {
  const pass = streetMotion(),
    cam = new T.PerspectiveCamera(62, 1, 0.09, 2000);
  const w = { cam, scene: new T.Scene(), car: { speed: 0 } };
  const renderer = {
    domElement: { width: 800, height: 600 },
    setRenderTarget(t) {
      this.target = t;
    },
    render(scene) {
      if (scene === w.scene) return;
      assert.equal(this.target, null);
      this.delta = scene.material.uniforms.toLast.value.clone();
    },
  };
  function frame(blur, view = 0, dt = 0.016, enabled = true) {
    renderer.delta = null;
    cam.position.z -= w.car.speed * dt;
    pass.draw(renderer, w, view, dt, enabled);
    assert.equal(!!renderer.delta, blur);
    if (blur) assert.ok(!renderer.delta.equals(new T.Matrix4()));
  }
  frame(false);
  w.car.speed = 12;
  frame(true);
  frame(false, 1);
  frame(true, 1);
  frame(false, 2);
  frame(false, 2);
  frame(false, 0);
  frame(false, 0, 0.016, false);
  w.low = true;
  frame(false);
  w.low = false;
  renderer.domElement.width = 6000;
  frame(false);
  renderer.domElement.width = 800;
  for (let i = 0; i < 4; i++) frame(false, 0, 0.073);
  frame(false);
  pass.reset();
  frame(false);
  frame(true);
  pass.reset();
});
