import * as T from 'three';

// Shared by the aerial camera and both rolling drive windows. Photo textures
// are display-referred, like the orthophotos in the terrain fragment shader.
const images=new Map();
export function materialMaps(highway){
  const result={};
  for(const [uniform,file] of Object.entries({
    daySky:'sky.webp',lateSky:'sunset.webp',greySky:'overcast.webp',
    asphalt:'road.webp',rockMap:'rock.webp',
  })){
    if(uniform==='asphalt'&&!highway)continue;
    if(!images.has(file)){
      const tex=new T.TextureLoader().load(window.localAssets?.[file]||'assets/'+file);
      tex.wrapS=T.RepeatWrapping;
      if(!uniform.endsWith('Sky'))tex.wrapT=T.RepeatWrapping;
      tex.anisotropy=uniform.endsWith('Sky')?1:file==='road.webp'?8:4;
      images.set(file,tex);
    }
    result[uniform]={value:images.get(file)};
  }
  for(const name of ['evening','cloudBank','rainfall','storm','night'])result[name]={value:0};
  return result;
}

// Frame the solar disc in the same azimuth as the terrain's baked shadows.
// Use explicit gradients across the panorama seam.
export const atmosphere=`
  uniform sampler2D daySky,lateSky,greySky;
  uniform float cloudBank,evening,storm,night;
  vec3 sunlight(){
    return normalize(mix(vec3(-.72,1.,.41),vec3(-.72,.155,.41),evening));
  }
  vec3 horizonColor(){
    vec3 base=mix(vec3(.72,.82,.92),vec3(.996,.751,.52),evening);
    return mix(mix(base,vec3(.65,.715,.785),cloudBank),vec3(.059,.103,.185),night);
  }
  vec3 photoSky(vec3 d,float t){
    float h=clamp(d.y,.01,.99999);
    vec2 uv=vec2(atan(d.z,d.x)*.15915494+.175, .503+asin(h)*.31831);
    uv.x+=.0024*sin(t*.015);
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    dx.x-=round(dx.x);dy.x-=round(dy.x);
    vec3 sky=textureGrad(daySky,uv,dx,dy).rgb;
    if(evening>.001)sky=mix(sky,textureGrad(lateSky,uv+vec2(.01,0.),dx,dy).rgb,evening);
    if(cloudBank>.001)sky=mix(sky,textureGrad(greySky,uv+vec2(t*.00038,0.),dx,dy).rgb*vec3(.80,.85,.91),cloudBank);
    sky=mix(sky,sky*vec3(.063,.109,.22),night);
    return mix(horizonColor(),sky,smoothstep(.0,.053,d.y));
  }
  vec3 atmosphereLight(vec3 c,float dist,float lit){
    vec3 golden=mix(vec3(.48,.53,.705),vec3(1.22,.89,.59),lit);
    c*=mix(vec3(1.),golden,evening);
    c=mix(c,c*vec3(.73,.8,.89)+.014,cloudBank);
    c*=mix(vec3(1.),vec3(.10,.167,.284),night);
    float density=.0065+storm*.28+.013*cloudBank;
    return mix(c,horizonColor(),1.-exp(-density*dist));
  }
`;

// A camera-relative volume. Wind is world-space and flakes cross the viewing
// frustum as the car advances. No full-screen whitening or stationary overlay.
export function precipitation(scene){
  const count=6000;
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
  geometry.setIndex([0,1,2,2,1,3]);
  const seeds=new Float32Array(count*3);
  for(let i=0;i<seeds.length;i++)seeds[i]=Math.random();
  geometry.setAttribute('seed',new T.InstancedBufferAttribute(seeds,3));
  geometry.instanceCount=count;
  const material=new T.ShaderMaterial({
    uniforms:scene.u,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      attribute vec3 seed;
      uniform float time,rainfall;
      uniform vec2 wind;
      varying vec2 suv;
      varying float opacity;
      void main(){
        float rain=step(.001,rainfall);
        vec3 velocity=vec3(wind.x,-mix(1.45,11.,rain)*(.85+.34*seed.z),wind.y);
        vec3 local=seed*24.+time*velocity;
        local.xz+=.43*sin(seed.xy*102.+time*1.6)*(1.-rain);
        vec3 offset=mod(local-cameraPosition*1000.+12.,24.)-12.;
        vec3 eye=mat3(viewMatrix)*offset;
        float d=length(eye);
        opacity=smoothstep(.33,1.8,d)*(1.-smoothstep(7.,12.,d))*(.32+seed.x*.6);
        float r=mix(.005+.009*seed.y,.003,rain)+.00051*d;
        vec2 stretch=(mat3(viewMatrix)*velocity).xy*.0075*rain;
        eye.xy+=position.xy*r+stretch*position.y;
        suv=position.xy;
        gl_Position=projectionMatrix*vec4(eye*.001,1.);
      }`,
    fragmentShader:`
      varying vec2 suv;
      varying float opacity;
      uniform float night,rainfall;
      void main(){
        float a=(1.-smoothstep(.16,1.,dot(suv,suv)))*opacity;
        gl_FragColor=vec4(vec3(.88,.944,1.)*(1.-.49*night),a*(1.-.38*rainfall));
      }`
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=10;
  scene.group.add(mesh);
  return mesh;
}
