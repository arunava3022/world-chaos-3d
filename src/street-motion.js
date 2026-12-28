import * as T from 'three';

// Reproject street depth into the preceding camera. The vehicle and all HUD
// elements are drawn after the shutter pass. No colour history or ghost trails.
export function streetMotion() {
  const previous = new T.Matrix4(),
    current = new T.Matrix4(),
    inverse = new T.Matrix4();
  let target,
    lastCamera,
    slow = 0,
    cooldown = 0;
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        street: { value: null },
        depth: { value: null },
        toLast: { value: new T.Matrix4() },
        shutter: { value: 0 },
      },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
      varying vec2 v;
      uniform sampler2D street,depth;
      uniform mat4 toLast;
      uniform float shutter;
      void main(){
        vec4 color=texture2D(street,v);
        float d=texture2D(depth,v).r;
        vec4 last=toLast*vec4(v*2.-1.,d*2.-1.,1.);
        vec2 delta=(last.xy/max(.01,last.w)*.5+.5-v)*shutter;
        float span=length(delta);
        if(d<.99999 && span>.0006){
          delta*=min(1.,.008/span);
          color=(color*2.+texture2D(street,v+delta*.25)+texture2D(street,v+delta*.50)
            +texture2D(street,v+delta*.75)+texture2D(street,v+delta))/6.;
        }
        gl_FragColor=color;
      }`,
    }),
  );
  quad.frustumCulled = false;
  const lens = new T.Camera();
  function draw(renderer, w, view, dt, enabled) {
    const { scene, cam, car } = w;
    cam.updateMatrixWorld();
    current.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const { width, height } = renderer.domElement;
    slow = dt > 0.031 ? slow + 1 : Math.max(0, slow - 1);
    if (slow >= 4) {
      cooldown = 5;
      slow = 0;
    }
    cooldown = Math.max(0, cooldown - dt);
    const moving =
      enabled &&
      !w.low &&
      view !== 2 &&
      Math.abs(car.speed) > 5 &&
      dt > 0 &&
      dt < 0.06 &&
      cooldown === 0 &&
      width * height <= 3000000 &&
      lastCamera === view;
    if (moving) {
      if (!target) {
        target = new T.WebGLRenderTarget(width, height, { depthTexture: new T.DepthTexture(width, height) });
        quad.material.uniforms.street.value = target.texture;
        quad.material.uniforms.depth.value = target.depthTexture;
      }
      target.setSize(width, height);
      const u = quad.material.uniforms;
      u.toLast.value.multiplyMatrices(previous, inverse.copy(current).invert());
      u.shutter.value = Math.min(1, 0.014 / dt) * T.MathUtils.smoothstep(Math.abs(car.speed), 5, 11);
      renderer.setRenderTarget(target);
      try {
        renderer.render(scene, cam);
      } finally {
        renderer.setRenderTarget(null);
      }
      renderer.render(quad, lens);
    } else if (view === 0 && cam.aspect < 2.5 && renderer.setScissorTest) {
      // Skip the most expensive near-road fragments hidden by the opaque dash.
      const y = Math.floor(innerHeight * 0.22);
      renderer.setScissor(0, y, innerWidth, innerHeight - y);
      renderer.setScissorTest(true);
      try {
        renderer.render(scene, cam);
      } finally {
        renderer.setScissorTest(false);
      }
    } else renderer.render(scene, cam);
    previous.copy(current);
    lastCamera = view;
  }
  function reset() {
    target?.dispose();
    target = null;
    lastCamera = null;
    slow = cooldown = 0;
    quad.material.uniforms.street.value = quad.material.uniforms.depth.value = null;
  }
  return { draw, reset };
}
