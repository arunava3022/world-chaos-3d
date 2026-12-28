import { networkFrame, network, drawNames } from './streets.js';
import { Panorama } from './panorama.js';
import * as T from 'three';
import { frame, regionalPack, mosaic, sheetFor, tours } from './imagery.js';
import { cityModel, shade } from './metropolis.js';
import { angles, ll, frameAt } from './geography.js';
import { noise } from './region.js';
import { atmosphere } from './atmosphere.js';
import { common } from './nature-shaders.js';
const { clamp, lerp, damp, smoothstep, degToRad } = T.MathUtils;
const u = (value) => ({ value });
const empty = new T.DataTexture(new Uint8Array(4), 1, 1);
empty.needsUpdate = true;
const layers = ['wide', 'middle', 'nearby', 'fine', 'across', 'routes'];
const groundFS =
  shade + atmosphere +
  `
  uniform sampler2D wide,middle,nearby,fine,across,detail;
  uniform vec3 wideRect,middleRect,nearbyRect,fineRect,acrossRect;
  uniform float time,haze,compression,winter,snowLine;
  uniform sampler2D waterways,earthMap,reliefShadow,rockMap;
  uniform float rainfall;
  uniform vec3 waterRect,originMap,shadeRect;
  uniform sampler2D routes;
  uniform vec3 routesRect;
  varying vec3 p,normalAt;
  varying vec3 contact;
  vec3 cover(vec3 prev, sampler2D layer,vec3 rect,vec2 xz){
    vec2 v=(xz-rect.xy)/rect.z;
    vec2 edge=min(v,1.-v);
    vec2 dx=dFdx(v),dy=dFdy(v);
    if(textureSize(layer,0).x<=1||min(edge.x,edge.y)<=0.)return prev;
    vec4 c=textureGrad(layer,v,dx,dy);
    return mix(prev,c.rgb,smoothstep(0.,.065,min(edge.x,edge.y))*c.a);
  }
  void main(){
    vec3 N=normalize(normalAt);
    vec3 V=normalize(cameraPosition-p);
    vec3 light=sunlight();
    vec2 earth=originMap.xy+p.xz/originMap.z;
    vec3 globalColor=texture2D(earthMap,vec2(fract(earth.x),.5+atan(sinh(3.14159265*(1.-2.*earth.y)))/3.14159265)).rgb;
    vec3 c=cover(globalColor,wide,wideRect,p.xz);
    c=cover(c,middle,middleRect,p.xz);
    c=cover(c,nearby,nearbyRect,p.xz);
    if(compression<.5)c=cover(c,across,acrossRect,p.xz);
    c=cover(c,fine,fineRect,p.xz);
    if(contact.z>.001)c=mix(c,cover(c,across,acrossRect,contact.xy),contact.z);

    float grain=texture2D(detail,p.xz*.963).g-.5;
    float crags=texture2D(detail,p.xz*.122).g-.5;
    float sun=mix(dot(N,light),.54,cloudBank*.67);
    float angle=clamp(1.-N.y,0.,1.);
    c=clamp((c-.41)*1.094+.412,0.,1.);
    c*=mix(vec3(.82,.88,.99),vec3(1.079,1.042,.988),clamp(sun+.145,0.,1.));
    c*=1.+(.105*grain+.19*crags)*angle;
    if(urban>.5)c*=mix(vec3(.46,.52,.61),vec3(1.),lighting(p));
    vec2 hu=(p.xz-waterRect.xy)/waterRect.z;
    vec4 hydro=texture2D(waterways,hu);
    // Sample coverage over two physical distances. The shallow margin hugs
    // the actual shoreline, including sand bars and islands.
    float footprint=max(1.,.042*float(textureSize(waterways,0).x)/waterRect.z);
    float around=textureLod(waterways,hu,log2(footprint)).a;
    float bank=hydro.a*(1.-smoothstep(.43,.50,max(abs(hu.x-.5),abs(hu.y-.5))));
    float ocean=(1.-smoothstep(.0001,.002,p.y))*step(c.r*1.08,c.b)*step(c.r,.31);
    float water=clamp(max(bank,ocean),0.,1.);
    vec2 su=(p.xz-shadeRect.xy)/shadeRect.z;
    float occlusion=texture2D(reliefShadow,su).r*(1.-smoothstep(.38,.5,max(abs(su.x-.5),abs(su.y-.5))));
    float shore=around*(1.-bank)*(1.-smoothstep(.43,.5,max(abs(hu.x-.5),abs(hu.y-.5))));
    float shallow=clamp((1.-around)*1.75,0.,1.);
    if(urban<.5||water>.01){
      float cliff=smoothstep(.04,.48,angle);
      vec2 rockUV=vec2(p.x*.75+p.z*.61,p.y*1.8+p.z*.19);
      float stone=texture2D(detail,rockUV*2.4).g-.5;
      // Separate projections avoid stretching the orthoimage down steep cliffs.
      vec3 blend=pow(abs(N),vec3(4.));
      blend/=max(dot(blend,vec3(1.)),.001);
      vec3 st=p*19.6;
      float mineral=dot(vec3(texture2D(rockMap,st.zy).g,
        texture2D(rockMap,st.xz).g,texture2D(rockMap,st.xy).g),blend)-.40;
      float ledge=texture2D(rockMap,rockUV*2.46).g-.40;
      float rockWeight=cliff*(1.-smoothstep(1.5,12.,length(cameraPosition-p)));
      c*=clamp(1.+rockWeight*(mineral*1.32+ledge*.79)+cliff*stone*.34,.48,1.48);
      c*=1.-rainfall*.12;
      c+=rockWeight*mineral*.11;
      float exposure=N.z*sign(originMap.y-.5);
      float line=snowLine-.26*exposure+.14*crags+.06*grain;
      float ice=smoothstep(line-.22,line+.18,p.y)*(1.-smoothstep(.19,.63,angle-.21*mineral-.15*ledge));
      float bright=smoothstep(.58,.93,min(c.b,min(c.g,c.r+.08)));
      float snow=max(ice*mix(.34,.96,winter),bright*smoothstep(.5,1.8,p.y));
      vec3 frost=mix(vec3(.43,.56,.72),vec3(1.,.99,.955),clamp(sun+.13,0.,1.));
      frost+=.069*grain+.039*stone+.058*mineral;
      c=mix(c,frost,snow*(1.-water)*mix(.52,.91,winter));
      c*=mix(vec3(1.),vec3(.53,.64,.79),occlusion*(1.-cloudBank*.74));
    }
    if(compression>.5){
      float strata=grain+.6*crags;
      float rock=smoothstep(.10,.55,angle+strata*.21+.08*p.y);
      c=mix(c,vec3(.38,.35,.32)*(.64+.46*sun+strata*.45),rock);
      float snow=smoothstep(2.3,3.12,p.y-angle*.95+strata*.42);
      c=mix(c,mix(vec3(.42,.55,.69),vec3(.97,.96,.93),max(0.,sun)),snow);
    }
    c=mix(c,c*vec3(.72,.79,.73)+vec3(.045,.072,.03),shore*.87);
      if(water>.01){
        vec2 direction=hydro.rg*2.-1.;
        float channel=hydro.b*smoothstep(.14,.64,length(direction));
        vec2 current=direction*channel*(1.-shallow*.7);
        float speed=mix(.92,1.62,smoothstep(.01,.26,angle));
        vec2 ripple=p.xz-current*time*.0014*speed;
        vec2 waveA=texture2D(detail,ripple*4.4+time*vec2(.0014,.0022)).gb-.5;
        vec2 waveB=texture2D(detail,ripple*.65-time*vec2(.0003,.00022)).gb-.5;
        vec3 W=normalize(vec3(waveA.x*.11+waveB.y*.07,1.,waveA.y*.11+waveB.x*.07));
        float fresnel=.06+.78*pow(1.-clamp(dot(V,W),0.,1.),4.);
        float spec=pow(max(dot(reflect(-V,W),light),0.),146.);
        vec3 bed=mix(vec3(.025,.14,.215),vec3(.062,.357,.349),clamp(.57*bank+.2*hydro.b+waveB.x*.35,0.,1.));
        // Preserve sediment colour on muddy lowland rivers.
        vec3 sediment=mix(vec3(.053,.242,.277),vec3(.19,.383,.34),channel);
        bed=mix(bed,mix(sediment,c*.71,.51),bank);
        bed=mix(bed,vec3(.24,.418,.374)+waveB.x*.1,shallow*bank*.8);
        if(compression>.5)bed=mix(vec3(.045,.27,.345),vec3(.21,.51,.535),shallow);
        vec3 reflection=photoSky(reflect(-V,W),time);
        vec3 surface=mix(mix(bed,c,.18),reflection,fresnel)+vec3(1.,.93,.78)*spec*.83*(1.-cloudBank);
        surface+=rainfall*.115*texture2D(detail,p.xz*12.+time*.047).r;
        float rapids=channel*smoothstep(.002,.095,angle);
        float foam=smoothstep(.11,.39,waveA.x+waveB.y*.48);
        surface+=.069*waveA.x+.043*waveB.y;
        surface=mix(surface,vec3(.83,.93,.935),foam*(rapids*.77+shallow*.18));
        c=mix(c,surface,water*(1.-.31*occlusion));
      }
    if(urban>.5)c=air(c,p);
    c=atmosphereLight(c,length(p-cameraPosition),clamp(.18+sun-occlusion,0.,1.));
    c=cover(c,routes,routesRect,p.xz);
    c=mix(c,horizonColor(),smoothstep(.65,1.,length(p.xz)/haze));
    gl_FragColor=vec4(c,1.);
  }`;

function scenery(uniforms) {
  const group = new T.Scene();
  const sky = new T.Mesh(
    new T.SphereGeometry(1, 40, 20),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
    void main(){ray=position;vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=q.xyww;}`,
      fragmentShader:
        common + atmosphere +
        `varying vec3 ray;
    void main(){
      vec3 dir=normalize(ray);
      vec3 color=photoSky(dir,time);
      if(clouds<.01&&cloudBank<.01&&evening<.01)color=sky(dir)*(1.-.8*night);
      gl_FragColor=vec4(color,1.);
    }`,
    }),
  );
  sky.renderOrder = 9;
  sky.frustumCulled = false;
  group.add(sky);
  const mat = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    fragmentShader: groundFS,
    vertexShader: `
      attribute vec3 seam;
      varying vec3 p,normalAt,contact;
      void main(){
        p=position;normalAt=normal;contact=seam;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
  });
  const surface = new T.Mesh(new T.BufferGeometry(), mat);
  group.add(surface);
  return { group, surface };
}

function mountains(f, quality) {
  const n=quality==='city'?32:quality==='low'?164:quality==='medium'?272:560;
  const g=new T.BufferGeometry();
  // Fill only the needed attributes. PlaneGeometry builds large transient
  // arrays for UVs, normals and indices, which can exhaust mobile memory.
  const count=(n+1)**2;
  const pos=new T.BufferAttribute(new Float32Array(count*3),3);
  const Index=count>65535?Uint32Array:Uint16Array;
  const indices=new Index(n*n*6);
  const coord=new Float32Array(n+1);
  for(let i=0;i<=n;i++){
    const v=2*i/n-1;
    coord[i]=v*(.052+.948*v**4)*f.span*1.98/1024;
  }
  let k=0;
  for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){
    const a=z*(n+1)+x,b=a+n+1;
    pos.setXYZ(a,coord[x],0,coord[z]);
    if(x===n||z===n)continue;
    indices[k++]=a;indices[k++]=b;indices[k++]=a+1;
    indices[k++]=b;indices[k++]=b+1;indices[k++]=a+1;
  }
  g.setIndex(new T.BufferAttribute(indices,1));
  g.setAttribute('position',pos);
  const seam=new T.BufferAttribute(new Float32Array(count*3),3);
  g.setAttribute('seam', seam);
  return g;
}

// Project the second source terrain into the first plate's tangent frame.
// Evaluate the overlap on a coarse grid; the two atlases blend only at contact.
function boundary(geo, site, f, plate) {
  if (site.ids.length < 2 || !geo.sample(site.point, {}).overlap) return null;
  const other = site.ids.find((i) => i !== plate);
  if (other == null) return null;
  const center = ll(f.lon, f.lat);
  const a = frameAt(center);
  const rotation = geo.planet.meshes[plate].quaternion;
  const b = frameAt(geo.source(site.point, other));
  const partner = frame(...angles(geo.source(site.point, other)));
  const dir = a.east.clone().applyQuaternion(rotation).applyQuaternion(geo.transformed[other]);
  const c = dir.dot(b.east),
    s = -dir.dot(b.north);
  const grid = 96,
    extent = f.span / 512,
    weights = new Float32Array((grid + 1) ** 2);
  const pressure = new Float32Array(weights.length);
  for (let j = 0; j <= grid; j++)
    for (let i = 0; i <= grid; i++) {
      const p = a
        .point(((2 * i) / grid - 1) * extent, ((2 * j) / grid - 1) * extent)
        .applyQuaternion(rotation);
      const d1 = geo.at(p, plate, true),
        d2 = geo.at(p, other, true);
      const k = j * (grid + 1) + i;
      weights[k] = smoothstep(d2 - d1, -3, 3);
      pressure[k] = Math.exp(-Math.abs(d2 - d1) / 5.2) * smoothstep(Math.min(d1, d2), 15, 100);
    }
  function value(array, x, z) {
    const u = clamp((x / extent + 1) * grid * 0.5, 0, grid - 0.0001),
      v = clamp((z / extent + 1) * grid * 0.5, 0, grid - 0.0001);
    const k = (v | 0) * (grid + 1) + (u | 0),
      t = u % 1;
    return lerp(lerp(array[k], array[k + 1], t), lerp(array[k + grid + 1], array[k + grid + 2], t), v % 1);
  }
  return {
    partner,
    c,
    s,
    weight: (x, z) => value(weights, x, z),
    lift(x, z) {
      return (
        value(pressure, x, z) *
        (2.87 +
          1.23 * noise(x * 0.34, z * 0.34) +
          0.51 * noise(x * 1.24, z * 1.24) +
          0.17 * noise(x * 4, z * 4))
      );
    },
  };
}

export class Survey {
  constructor(geo, renderer, status) {
    this.geo = geo;
    this.renderer = renderer;
    this.status = status;
    this.cam = new T.PerspectiveCamera(51, 1, 0.005, 380);
    this.u = {
      sunDepth: u(empty),
      sunTransform: u(new T.Matrix4()),
      urban: u(0),
      compression: u(0),
      sun: u(new T.Vector3(-0.72, 1, 0.41).normalize()),
      detail: u(geo.planet.detail),
      clouds: u(0.72),
      time: u(0),
      haze: u(50),
    };
    for (const key of layers) {
      this.u[key] = u(empty);
      this.u[key + 'Rect'] = u(new T.Vector3(0, 0, 1));
    }
    Object.assign(this, scenery(this.u));
    this.serial = 0;
    this.roadCanvas = document.getElementById('streetNames');
    this.streets = false;
  }
  close() {
    this.clearRoutes();
    this.panorama?.dispose();
    this.panorama = null;
    this.abort?.abort();
    this.serial++;
    this.active = false;
    this.terrain = {};
    this.layer = null;
    this.surface.geometry.dispose();
    this.shadow?.dispose();
    this.shadow = null;
    this.u.sunDepth.value = empty;
    if (this.city) {
      this.city.removeFromParent();
      this.city.geometry.dispose();
      this.city.material.dispose();
      this.city = null;
    }
    for (const key of layers) {
      if (this.u[key].value !== empty) this.u[key].value.dispose();
      this.u[key].value = empty;
    }
  }
  async begin(site, quality, custom = null) {
    this.close();
    const id = this.serial;
    this.site = site;
    this.quality = quality;
    this.active = true;
    this.ready = false;
    this.rebuild = false;
    this.abort = new AbortController();
    const signal = this.abort.signal;
    const plate = (this.plate = site.ids[0] ?? -1);
    const [lon, lat] = site.original || angles(this.geo.origin(site, plate));
    const metro = !this.highway && Math.abs(lon + 73.983) < 0.02 && Math.abs(lat - 40.752) < 0.017;
    const f = (this.f = metro ? frame(-73.983, 40.752) : frame(lon, lat));
    const border = (this.border = boundary(this.geo, site, f, plate));
    this.u.urban.value = Number(metro);
    this.u.compression.value = Number(!!border);
    this.u.haze.value = f.span / 560;
    this.terrain = {};
    this.surface.geometry = mountains(f, metro && !border ? 'city' : quality);
    const tour = site.tour;
    this.x = this.z = 0;
    if (metro) [this.x, this.z] = f.offset(frame(lon, lat).u, frame(lon, lat).v);
    this.range = this.target = custom?.range ?? tour?.[4] ?? (metro ? 1.25 : border ? 10 : 7.4);
    this.yaw = custom?.yaw ?? degToRad(tour?.[5] ?? 30);
    this.tilt = this.pitch = custom?.tilt ?? degToRad(tour?.[6] ?? (metro ? 61 : border ? 73 : 48));
    this.y = 0;
    this.rest = 0;
    this.zoomed = false;
    this.lastDetail = null;
    this.loaded = false;
    this.regionalPending = false;
    this.usesEO = false;
    this.status('Loading terrain', true);
    const provider = (this.provider = sheetFor(f));
    const pack = await regionalPack(f);
    if (id !== this.serial) return;
    this.pack=pack;
    this.regionalPending=!!pack.regional;
    const surface = async (key, zoom, n, src = f, kind = provider, bundledOnly=false) => {
      const shot = await mosaic(src, pack, kind, zoom, n, signal, bundledOnly);
      if (id !== this.serial || !shot) {
        shot?.texture.dispose();
        return;
      }
      const prev = this.u[key].value;
      this.u[key].value = shot.texture;
      if (prev !== empty) prev.dispose();
      if (src !== f && key !== 'across') {
        const [x, z] = f.offset(src.u, src.v);
        shot.bounds.multiplyScalar(f.span / src.span);
        shot.bounds.x += x;
        shot.bounds.y += z;
      }
      this.u[key + 'Rect'].value.copy(shot.bounds);
      if(!this.regionalPending)this.loaded=true;
      if(key==='wide'||key==='middle')this.coarse=false;
      this.usesEO ||= shot.usesEO;
    };
    this.layer = surface;
    const relief = async (key, zoom, src = f, n=4, bundledOnly=false) => {
      if (metro) return;
      const sampler = await mosaic(src, pack, 'dem', zoom, n, signal, bundledOnly);
      if (id === this.serial && sampler) {
        this.terrain[key] = sampler;
        if(!this.regionalPending)this.rebuild=true;
      }
    };
    const cached = pack.size > 0;
    const city = metro
      ? cityModel(f, this.u)
          .then((mesh) => {
            if (id !== this.serial) {
              mesh.geometry.dispose();
              mesh.material.dispose();
              return;
            }
            this.city = mesh;
            this.group.add(mesh);
            this.sunlight();
          })
          .catch(() => {})
      : null;
    if (pack.regional) {
      const has=prefix=>Array.from(pack.keys()).some(key=>key.startsWith(prefix+'-'));
      // Decode the complete stack before presenting the first regional frame.
      // Missing tiles at the edges of a pack must not stall the first frame.
      await Promise.all([
        surface('wide',10,4,f,provider,true),surface('middle',12,4,f,provider,true),
        relief('base',10,f,4,true),relief('local',12,f,4,true),city,
        has('dem-13') && relief('precise',13,f,4,true),
        has('dem-14') && relief('summit',14,f,6,true),
        has(provider+'-14') ? surface('nearby',14,6,f,provider,true) :
          has(provider+'-13') && surface('nearby',13,4,f,provider,true),
        has(provider+'-15') && surface('across',15,8,f,provider,true),
        has(provider+'-16') && surface('fine',16,metro?6:4,f,provider,true),
      ]);
      if(id!==this.serial)return;
      // Commit all local elevation levels together. A partial DEM otherwise
      // rebuilds the entire mountain mesh and drive route on every tile level.
      this.regionalPending=false;
      this.rebuild=true;
      this.loaded=this.u.middle.value!==empty || this.u.wide.value!==empty;
      if(this.u.middle.value===empty && navigator.onLine!==false)await Promise.all([surface('middle',12,4),relief('local',12)]);
    } else if (cached && pack.size < 68) {
      // Compact portable file. Render bundled tiles before requesting detail.
      await Promise.all([metro ? null : surface('wide',10,4), surface('middle',12,4),
        relief('local',12),surface('nearby',14,metro?2:4),city]);
      if (id===this.serial && navigator.onLine!==false) {
        if(metro) surface('wide',10,4);
        else relief('base',10);
        surface('fine',16,4);
      }
    } else if (cached) {
      await Promise.all([
        surface('wide', 10, 4),
        surface('middle', 12, 4),
        relief('base', 10),
        relief('local', 12),
        surface('nearby', 14, metro ? 4 : 6),
        surface('fine', 16, metro ? 6 : 4),
        city,
      ]);
    } else {
      // Limit simultaneous downloads and display the central tiles first.
      await Promise.all([surface('middle', 12, 4), relief('local', 12), city]);
    }
    if (id !== this.serial) return;
    if (this.loaded) this.status('Refining view', false);
    if (!cached) await Promise.all([surface('wide', 10, 4), relief('base', 10)]);
    if (id !== this.serial) return;
    if (border)
      await Promise.all([
        surface('across', 12, 4, border.partner, 'eo'),
        relief('partner', 12, border.partner),
      ]);
    if (id !== this.serial) return;
    if (!cached && provider !== 'eo') await surface('nearby', 14, 4);
    if (id !== this.serial) return;
    if(!cached && this.highway && navigator.onLine!==false)
      surface('fine',provider==='eo'?13:16,4);
    this.status(this.loaded ? '' : 'Imagery unavailable', false, !this.loaded);
    this.ready = true;
  }
  sunlight() {
    const map = (this.shadow = new T.WebGLRenderTarget(2048, 2048));
    map.depthTexture = new T.DepthTexture(2048, 2048, T.UnsignedIntType);
    const camera = new T.OrthographicCamera(-3.65, 3.65, 3.65, -3.65, 0.1, 20);
    camera.position.set(-7.2, 10, 4.1);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    this.u.sunTransform.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const old = this.city.material;
    const cast = new T.MeshDepthMaterial({ side: T.DoubleSide });
    const group = new T.Scene();
    group.add(this.city);
    this.city.material = cast;
    this.renderer.setRenderTarget(map);
    this.renderer.render(group, camera);
    this.renderer.setRenderTarget(null);
    this.group.add(this.city);
    this.city.material = old;
    cast.dispose();
    this.u.sunDepth.value = map.depthTexture;
  }
  height(x, z) {
    const { base, local, partner } = this.terrain;
    let h = base?.(x, z) ?? 0;
    if (local) h = local(x, z, h);
    const b = this.border;
    if (b) {
      if (partner) h = lerp(h, partner(b.c * x - b.s * z, b.s * x + b.c * z, h), b.weight(x, z));
      h += b.lift(x, z);
    }
    return h;
  }
  displace() {
    const g = this.surface.geometry;
    const { position: pos, seam } = g.attributes;
    const b = this.border;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i);
      pos.setY(i, this.height(x, z));
      if (b) seam.setXYZ(i, b.c * x - b.s * z, b.s * x + b.c * z, b.weight(x, z));
    }
    pos.needsUpdate = seam.needsUpdate = true;
    this.levelRivers?.();
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.rebuild = false;
  }
  clearRoutes() {
    this.routeRequest?.abort();
    this.roadCanvas.hidden = true;
    this.routeKey = null;
    this.names = null;
    this.labelPose = null;
    if (this.u.routes.value !== empty) this.u.routes.value.dispose();
    this.u.routes.value = empty;
    document.getElementById('routeStatus').textContent = '';
  }
  async requestRoutes() {
    const square = networkFrame(this.f, this.x, this.z, this.range);
    if (square.key === this.routeKey) return;
    this.routeKey = square.key;
    this.routeRequest?.abort();
    this.routeRequest = new AbortController();
    const signal = this.routeRequest.signal;
    const status = document.getElementById('routeStatus');
    status.textContent = 'Loading roads';
    const result = await network(square, signal);
    if (signal.aborted) return;
    status.textContent = result ? '' : 'Roads unavailable';
    if (!result) return;
    if (this.u.routes.value !== empty) this.u.routes.value.dispose();
    this.names = result.labels;
    this.labelPose = null;
    this.u.routes.value = result.texture;
    this.u.routesRect.value.copy(result.bounds);
  }
  get groundImage() {
    if (this.border) return null;
    const [lon, lat] = this.f.coords(this.x, this.z);
    if (Math.abs(lon + 73.983) < 0.02 && Math.abs(lat - 40.752) < 0.017) return 'street';
    if (Math.abs(lon - 7.6586) < 0.06 && Math.abs(lat - 45.9763) < 0.04) return 'lake';
    return null;
  }
  toggleGround() {
    if (this.panorama) {
      this.panorama.dispose();
      this.panorama = null;
    } else if (this.groundImage) {
      const photo = new Panorama(this.groundImage, () => {
        if (this.panorama === photo) {
          this.toggleGround();
          this.status('Panorama unavailable');
        }
      });
      this.panorama = photo;
    }
  }
  pan(dx, dz) {
    this.x += Math.cos(this.yaw) * dx - Math.sin(this.yaw) * dz;
    this.z += Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz;
    const bound = this.f.span / 3500;
    this.x = clamp(this.x, -bound, bound);
    this.z = clamp(this.z, -bound, bound);
    this.rest = 0;
  }
  rotate(x, y) {
    if (this.panorama) return this.panorama.rotate(x, y);
    this.yaw -= x * 0.0055;
    this.pitch = clamp(this.pitch + y * 0.0045, 0.001, 1.455);
  }
  scale(factor) {
    if (this.panorama) return this.panorama.scale(factor);
    this.target = clamp(this.target / factor, 0.045, Math.min(34, this.f.span / 1000));
    this.rest = 0;
  }
  location() {
    const original = this.f.coords(this.x, this.z);
    const point = ll(...original);
    if (this.plate >= 0) point.applyQuaternion(this.geo.planet.meshes[this.plate].quaternion);
    const ids = this.geo.under(point);
    if (ids.includes(this.plate)) ids.sort((a, b) => Number(b === this.plate) - Number(a === this.plate));
    return { point, original, ids, type: ids.length > 1 ? 'Collision' : 'Map coordinates' };
  }
  draw(dt, view, settings) {
    if (this.loaded && this.rebuild) this.displace();
    const key = (k) => Number(view.keys.has(k));
    if (key('Space')) this.scale(Math.exp(-dt));
    if (key('ShiftLeft') || key('ShiftRight')) this.scale(Math.exp(dt));
    const dx = key('KeyD') - key('KeyA') + view.stick.x,
      dz = key('KeyS') - key('KeyW') + view.stick.y;
    if (this.panorama) {
      this.roadCanvas.hidden = true;
      this.panorama.rotate(-dx * dt * innerHeight * 0.75, -dz * dt * innerHeight * 0.75);
      if (this.spin) this.panorama.yaw += dt * 0.085;
      this.panorama.render(this.renderer);
      return;
    }
    if (!this.loaded) return;
    if (dx || dz) {
      const step = dt * this.range * (key('KeyF') ? 1.14 : 0.34);
      this.pan(step * dx, step * dz);
    }
    this.rest += dt;

    this.u.time.value += dt;
    this.u.clouds.value = settings.clouds ? 0.7 : 0;
    if (this.spin) this.yaw += dt * 0.058;
    this.range = damp(this.range, this.target, 8, dt);
    this.tilt = damp(this.tilt, this.pitch, 12, dt);
    const h = this.height(this.x, this.z);
    this.y = damp(this.y, h, 12, dt);
    const peak =
      this.site.tour === tours[0] ? 0.1 * Math.min(5, this.range) * smoothstep(this.tilt, 0.55, 1.15) : 0;
    const focusY = Math.max(h, this.y) + (this.city ? Math.min(0.159, this.range * 0.15) : -peak);
    const len = Math.sin(this.tilt) * this.range;
    const x = this.x - len * Math.sin(this.yaw),
      z = this.z + len * Math.cos(this.yaw);
    const y = Math.max(focusY + Math.cos(this.tilt) * this.range, this.height(x, z) + 0.033);
    this.cam.position.set(x, y, z);
    this.cam.lookAt(this.x, focusY, this.z);
    this.cam.aspect = innerWidth / innerHeight;
    this.cam.near = clamp(this.range * 0.003, 0.001, 0.08);
    this.cam.updateProjectionMatrix();
    if (this.city) this.city.visible = this.tilt > 0.08;
    this.renderer.render(this.group, this.cam);
    if (this.streets && this.rest > 0.28) this.requestRoutes();
    this.roadCanvas.hidden = !this.names;
    if (this.names) {
      const pose = [this.x, this.z, this.range, this.tilt, this.yaw, this.y, innerWidth, innerHeight]
        .map((n) => n.toFixed(5))
        .join('/');
      if (this.labelPose !== pose) drawNames(this.roadCanvas, this);
      this.labelPose = pose;
    }
    const shift = Math.hypot(this.x, this.z);
    if (this.ready && this.rest > 0.4 && !this.border && shift > this.f.span / 4800) {
      const loc = this.location();
      if (Math.abs(loc.original[1]) < 85) {
        this.ready = false;
        if (this.plate >= 0 && !loc.ids.includes(this.plate)) loc.ids.unshift(this.plate);
        this.begin(loc, settings.quality, { range: this.range, yaw: this.yaw, tilt: this.tilt });
      }
    }
    if (this.ready && this.rest > 0.5 && this.range < (this.provider === 'eo' ? 8 : 3) && !this.zoomed) {
      const b = this.u.fineRect.value;
      const far = Math.max(Math.abs((this.x - b.x) / b.z - 0.5), Math.abs((this.z - b.y) / b.z - 0.5));
      if (
        (this.u.fine.value === empty || far > 0.36) &&
        (!this.lastDetail || Math.hypot(this.lastDetail.x - this.x, this.lastDetail.z - this.z) > 0.22)
      ) {
        this.lastDetail = { x: this.x, z: this.z };
        this.zoomed = true;
        const token = this.serial;
        this.layer('fine', this.provider === 'eo' ? 13 : 16, 4, frame(...this.f.coords(this.x, this.z))).then(
          () => {
            if (this.serial === token) this.zoomed = false;
          },
        );
      }
    }
  }
}
