import * as T from 'three';
import { data } from './imagery.js';

// One mesh for all footprints. Dimensions in metres are retained for the
// facade shader, independent of the map camera scale and origin.
export async function cityModel(f, uniforms) {
  const buf = await data('city');
  const input = new DataView(buf);
  let read = 0;
  function uint() {
    const n = input.getUint16(read, true);
    read += 2;
    return n;
  }
  function signed() {
    const n = input.getInt16(read, true);
    read += 2;
    return n * 0.1;
  }
  const ox = (-73.983 - f.lon) * 84.33,
    oz = (f.lat - 40.752) * 111.319;
  const pos = [],
    facade = [],
    indices = [];
  function vertex(x, y, z, u, h, seed, style) {
    pos.push(ox + x * 0.001, y * 0.001, oz + z * 0.001);
    facade.push(u, h, seed, style);
  }
  function building(ring, base, roof, seed, style) {
    const first = pos.length / 3;
    for (const pt of ring) vertex(pt.x, roof, pt.y, 0, roof, seed, style);
    for (const tri of T.ShapeUtils.triangulateShape(ring, []))
      indices.push(first + tri[0], first + tri[2], first + tri[1]);
    for (let j = 0; j < ring.length; j++) {
      const a = ring[j],
        b = ring[(j + 1) % ring.length],
        l = a.distanceTo(b);
      if (l < 0.01) continue;
      const k = pos.length / 3;
      vertex(a.x, base, a.y, 0, roof, seed, style);
      vertex(b.x, base, b.y, l, roof, seed, style);
      vertex(b.x, roof, b.y, l, roof, seed, style);
      vertex(a.x, roof, a.y, 0, roof, seed, style);
      indices.push(k, k + 2, k + 1, k, k + 3, k + 2);
    }
  }
  function block(x, z, w, d, base, roof, seed, style) {
    const angle = 0.504,
      c = Math.cos(angle),
      s = Math.sin(angle);
    const ring = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, j]) => new T.Vector2(x + (w * i * c - d * j * s) * 0.5, z + (d * j * c + w * i * s) * 0.5));
    building(ring, base, roof, seed, style);
  }
  while (read < buf.byteLength) {
    const n = uint(),
      h = uint() * 0.1,
      year = uint();
    const ring = [];
    for (let i = 0; i < n; i++) ring.push(new T.Vector2(signed(), signed()));
    const center = ring.reduce((sum, p) => sum.add(p), new T.Vector2()).divideScalar(n);
    const { x, y: z } = center;
    const seed = Math.abs(Math.sin(x * 7.13 - z * 5.4) * 921.36) % 1;
    const style = year > 1965 && h > 37 ? 1 : year < 1950 && h < 52 ? 2 : 0;
    // Source polygons are ground footprints. Use terraced crowns on the
    // largest towers so a single wall does not continue to the spire.
    const empire = Math.abs(h - 377.6) < 0.15;
    const chrysler = Math.abs(h - 288.6) < 0.15;
    const setback = empire || chrysler;
    const top = setback ? h * 0.229 : h;
    building(ring, -2, top, seed, style);
    if (setback) {
      const widths = empire ? [88, 73, 60, 45, 31, 17, 7, 2] : [54, 46, 39, 33, 25, 16, 9, 2];
      const heights = empire
        ? [108, 137, 297, 320, 340, 370, 383, 443]
        : [162, 212, 238, 252, 268, 284, 298, 319];
      let bottom = top;
      widths.forEach((width, i) => {
        block(x, z, width, width * (empire ? 0.64 : 0.94), bottom, heights[i], seed, i >= 5 ? 1 : 0);
        bottom = heights[i];
      });
    } else if (h > 29 && Math.abs(T.ShapeUtils.area(ring)) > 340) {
      const w = Math.min(17, Math.sqrt(Math.abs(T.ShapeUtils.area(ring))) * 0.29);
      block(x, z, w, w * 0.73, top, top + 2 + seed * 3, seed, 3);
      if (h > 200 && seed > 0.5) block(x, z, 1, 1, top + 2, top + 21, seed, 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('facade', new T.Float32BufferAttribute(facade, 4));
  g.setIndex(indices);
  g.computeVertexNormals();
  return new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      vertexShader: `
      attribute vec4 facade;
      varying vec4 details;
      varying vec3 p,n;
      void main(){
        p=position;n=normal;details=facade;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
      fragmentShader:
        shade +
        `
      varying vec3 p,n;
      varying vec4 details;
      uniform sampler2D fine;
      uniform vec3 fineRect;
      float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){
        vec3 N=normalize(n);
        float seed=details.z;
        float kind=details.w;
        float h=p.y*1000.;
        vec3 V=normalize(cameraPosition-p);
        float facing=abs(dot(N,V));
        float illumination=max(0.,dot(N,normalize(vec3(-.72,1.,.41))));
        float sun=lighting(p);
        vec3 stone=mix(vec3(.42,.414,.39),vec3(.92,.89,.83),seed);
        if(abs(kind-2.)<.1)stone=mix(vec3(.28,.196,.16),vec3(.72,.47,.31),seed);
        vec3 color;
        if(abs(N.y)>.9){
          vec2 uv=(p.xz-fineRect.xy)/fineRect.z;
          vec4 roof=texture2D(fine,uv);
          float grit=hash(floor(p.xz*400.));
          color=stone*.84+grit*.05;
          if(all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.))))
            color=mix(color,roof.rgb,.29*roof.a);
          color*=.61+.55*sun;
        }else{
          float glass=1.-step(.1,abs(kind-1.));
          float level=mix(3.24,3.97,glass);
          vec2 cell=vec2(details.x/(1.55+seed*.88),h/level);
          vec2 w=fract(cell);
          float id=hash(floor(cell)+seed*23.);
          float blur=clamp(fwidth(cell.x)*.48,.012,.5);
          vec2 mask=abs(w-.5)-mix(vec2(.27,.297),vec2(.464,.434),glass);
          float pane=1.-smoothstep(-blur,blur,max(mask.x,mask.y));
          pane*=step(1.8,details.y-h)*step(2.,h);
          vec3 R=reflect(-V,N);
          float block=hash(floor(cell*vec2(.13,.09))+seed*107.);
          float horizon=smoothstep(-.18,.21,R.y+.13*(block-.5));
          float tint=fract(seed*17.15);
          vec3 skyline=mix(vec3(.06,.087,.109),vec3(.235,.278,.31),block);
          vec3 sky=mix(vec3(.46,.57,.68),vec3(.75,.79,.81),tint);
          vec3 window=mix(skyline,sky,horizon*.8+pow(1.-facing,3.)*.2);
          window=mix(window,window*vec3(.48,.69,.8),glass*step(.47,tint));
          window*=.61+.45*id+.17*glass;
          window+=step(.94,id)*vec3(.29,.217,.12);
          float mullion=smoothstep(.34,.49,abs(w.x-.5));
          vec3 metal=mix(vec3(.105,.121,.13),vec3(.63,.66,.65),tint);
          vec3 wall=mix(stone,metal,glass);
          wall*=1.-.22*mullion*step(.4,seed);
          wall*=.78+.22*sun;
          if(abs(kind-3.)<.1)pane=0.;
          color=wall*(.57+.56*sun*illumination+.068*abs(N.z));
          color=mix(color,window,pane);
          color*=.88+.12*smoothstep(0.,.1,w.y);
          color*=.6+.4*smoothstep(0.,65.,h);
          color+=vec3(1.,.92,.68)*pow(max(0.,dot(reflect(-V,N),normalize(vec3(-.72,1.,.41)))),72.)*pane*sun*.54;
        }
        gl_FragColor=vec4(air(color,p),1.);
      }`,
    }),
  );
}

export const shade = `
  uniform sampler2D sunDepth;
  uniform mat4 sunTransform;
  uniform float urban;
  float lighting(vec3 p){
    if(urban<.5)return 1.;
    vec3 coord=(sunTransform*vec4(p,1.)).xyz*.5+.5;
    if(any(lessThan(coord.xy,vec2(0.)))||any(greaterThan(coord.xy,vec2(1.))))return 1.;
    float lit=0.;
    for(int i=0;i<4;i++){
      vec2 offset=vec2(float(i/2)-.5,mod(float(i),2.)-.5)*.00043;
      lit+=step(coord.z-.00027,texture2D(sunDepth,coord.xy+offset).r);
    }
    return .25*lit;
  }
  vec3 air(vec3 c,vec3 p){
    float d=length(p-cameraPosition);
    float density=mix(.017,.081,urban);
    vec3 mist=mix(vec3(.58,.697,.794),vec3(.82,.879,.93),smoothstep(6.,39.,d));
    return mix(c,mist,1.-exp(-d*density));
  }
`;
