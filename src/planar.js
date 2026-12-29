import * as T from 'three';

// The surface shader reprojects world positions into the latest reflection.
// This lets slower GPUs reuse a capture across several animation frames.
export function planar(world, height = 0) {
  const uniforms = {
    mirror: { value: null },
    projection: { value: new T.Matrix4() },
    mirrored: { value: 0 },
  };
  const copy = new T.PerspectiveCamera();
  let target,
    last = -1,
    pressure = 0,
    lastLight;
  function render(renderer, cam, dt, surface, visible = true) {
    const time = world.uniforms.elapsed.value,
      dusk = world.uniforms.dusk.value;
    if (!visible || world.low || cam.position.y > 42) {
      uniforms.mirrored.value = 0;
      return;
    }
    pressure = T.MathUtils.clamp(pressure + (dt > 0.037 ? 1 : -0.45), 0, 11);
    if (time - last < (pressure > 5 ? 0.15 : 0.05) && lastLight === dusk && uniforms.mirrored.value) return;
    last = time;
    lastLight = dusk;
    target ??= new T.WebGLRenderTarget(world.high ? 640 : 384, world.high ? 360 : 216);
    copy.copy(cam);
    copy.position.y = 2 * height - cam.position.y;
    copy.rotation.x *= -1;
    copy.rotation.z *= -1;
    copy.updateMatrixWorld();
    uniforms.projection.value.multiplyMatrices(copy.projectionMatrix, copy.matrixWorldInverse);
    const old = renderer.getRenderTarget();
    surface.visible = false;
    try {
      renderer.setRenderTarget(target);
      renderer.render(world.scene, copy);
    } finally {
      renderer.setRenderTarget(old);
      surface.visible = true;
    }
    uniforms.mirror.value = target.texture;
    uniforms.mirrored.value = 1;
  }
  return {
    uniforms,
    render,
    dispose() {
      target?.dispose();
    },
  };
}
