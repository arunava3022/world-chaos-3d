import * as T from 'three';

// A fixed viewpoint. The same camera rays are used for touch, mouse and keys.
export class Panorama {
  constructor(name, onError) {
    this.yaw = name === 'street' ? 0.14 : 0;
    this.pitch = name === 'street' ? 0.395 : 0.165;
    this.camera = new T.PerspectiveCamera(78, 1, 0.01, 2);
    this.scene = new T.Scene();
    this.texture = new T.TextureLoader().load(
      window.localAssets?.[name + '.webp'] || 'assets/' + name + '.webp',
      undefined,
      undefined,
      onError,
    );
    this.texture.wrapS = T.RepeatWrapping;
    this.texture.minFilter = T.LinearFilter;
    this.texture.generateMipmaps = false;
    this.dome = new T.Mesh(
      new T.SphereGeometry(1, 64, 32),
      new T.ShaderMaterial({
        side: T.BackSide,
        uniforms: { photo: { value: this.texture } },
        vertexShader: `varying vec3 ray;
        void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 ray;
        uniform sampler2D photo;
        void main(){
          vec3 d=normalize(ray);
          vec2 uv=vec2(atan(d.x,-d.z)*.159154943,asin(clamp(d.y,-1.,1.))*.318309886)+.5;
          gl_FragColor=texture2D(photo,uv);
        }`,
      }),
    );
    this.scene.add(this.dome);
  }
  scale(factor) {
    this.camera.fov = T.MathUtils.clamp(this.camera.fov / factor, 26, 102);
  }
  rotate(dx, dy) {
    const rate = T.MathUtils.degToRad(this.camera.fov) / innerHeight;
    this.yaw -= dx * rate;
    this.pitch = T.MathUtils.clamp(this.pitch + dy * rate, -1.55, 1.55);
  }
  render(renderer) {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.rotation.set(this.pitch, -this.yaw, 0, 'YXZ');
    this.camera.updateProjectionMatrix();
    renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.texture.dispose();
    this.dome.geometry.dispose();
    this.dome.material.dispose();
  }
}
