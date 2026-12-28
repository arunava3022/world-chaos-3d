import { atmosphere } from './atmosphere.js';
import * as T from 'three';
import { grade, position, project } from './route.js';

const step=.008;
export const stretch=4;
const roadVertex=`
  attribute vec4 road;
  varying vec4 uvRoad;
  varying vec3 world;
  void main(){
    world=position;
    uvRoad=road;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }`;
const roadFragment=atmosphere+`
  varying vec4 uvRoad;
  varying vec3 world;
  uniform sampler2D detail,asphalt,reliefShadow;
  uniform vec3 shadeRect;
  uniform float winter,rainfall,time;
  float stripe(float d,float w){
    float aa=max(.002,fwidth(d)*.57);
    return (1.-smoothstep(w-aa,w+aa,abs(d)))*min(1.,w*1.4/aa);
  }
  float repeatMark(float s,float period,float radius){
    float a=abs(mod(s+period*.5,period)-period*.5);
    float aa=clamp(fwidth(s)*.55,.003,period*.5);
    return mix(1.-smoothstep(radius-aa,radius+aa,a),2.*radius/period,smoothstep(period*.21,period*.85,aa));
  }
  void main(){
    float x=uvRoad.x;
    float s=uvRoad.y;
    float kind=uvRoad.z;
    float d=length(world-cameraPosition);
    vec3 V=normalize(cameraPosition-world);
    vec3 L=sunlight();
    vec2 uv=vec2(x,s);
    vec2 suv=(world.xz-shadeRect.xy)/shadeRect.z;
    float lee=texture2D(reliefShadow,suv).r*(1.-smoothstep(.4,.5,max(abs(suv.x-.5),abs(suv.y-.5))));
    float grit=texture2D(detail,uv*.068).g-.5;
    float patches=texture2D(detail,uv*.011).g-.5;
    vec3 col;
    float glow=0.;
    if(kind<.5){
      float track=abs(abs(abs(x)-1.96)-.86)*2.5;
      float rubber=exp(-track*track);
      vec2 a=uv*.147+vec2(.073,0.);
      a.x+=.17*sin(.083*s)+patches*.12;
      vec3 gravel=texture2D(asphalt,a).rgb;
      float fine=texture2D(asphalt,uv*.52).g-.34;
      col=gravel*vec3(.777,.828,.89)+.16*fine+grit*.152+patches*.118-rubber*.04;
      float shoulder=smoothstep(4.18,4.24,abs(x));
      col=mix(col,vec3(.42,.42,.41)+grit*.32+fine*.4,shoulder);
      float dash=repeatMark(s-2.,12.,1.95);
      float paint=clamp(1.12+1.25*fine+grit*.25,0.,1.);
      float center=stripe(x,.08)*dash;
      float edge=stripe(abs(x)-4.,.082);
      col=mix(col,vec3(.99,.753,.256),center*paint);
      col=mix(col,vec3(.92,.934,.912),edge*paint);
      float joint=repeatMark(s-20.,48.,.042);
      col*=1.-.46*joint;
      // Raised lane studs and incised shoulder rumble strips.
      float studs=repeatMark(s-6.,12.,.066)*stripe(x,.065);
      float grooves=repeatMark(s,.37,.067)*stripe(abs(x)-4.31,.105);
      col*=1.-.39*grooves;
      col+=vec3(.94,.75,.35)*studs;
      float wet=rainfall*clamp(.7+patches*1.8+grit*.42-.35*rubber,.18,1.);
      if(wet>.01){
        vec3 N=normalize(vec3(grit*.105+fine*.18,1.,patches*.052+fine*.12));
        vec3 R=reflect(-V,N);
        float sheen=.09+.71*pow(1.-clamp(dot(N,V),0.,1.),4.);
        vec3 refl=photoSky(R,time)*.75;
        refl+=pow(max(0.,dot(R,L)),100.)*.5;
        col=mix(col*.61,refl,sheen*wet);
      }
      float snow=clamp(.51+smoothstep(3.51,4.47,abs(x))*.6+patches*.85+fine*.57-.66*rubber,0.,1.);
      col=mix(col,vec3(.86,.89,.93)+grit*.18+fine*.18,winter*snow);
      // Project the posts and corrugated beam in road coordinates.
      vec2 dx=dFdx(uv),dy=dFdy(uv);
      vec2 sun=(dx*dot(dFdx(world).xz,L.xz)+dy*dot(dFdy(world).xz,L.xz));
      vec2 ax=dFdx(world).xz,ay=dFdy(world).xz;
      float det=ax.x*ay.y-ax.y*ay.x;
      if(abs(det)>1.e-18)sun=.001*(dx*(L.x*ay.y-L.z*ay.x)+dy*(ax.x*L.z-ax.y*L.x))/(det*L.y);
      float wall=4.83-sign(sun.x)*x;
      float ht=wall/max(.001,abs(sun.x));
      float beam=smoothstep(.53,.61,ht)*(1.-smoothstep(.93,1.02,ht));
      float post=repeatMark(s+ht*sun.y,8.,.098)*(1.-smoothstep(.9,1.05,ht));
      float shadow=max(beam,post)*(1.-smoothstep(.055,.21,d))*(1.-cloudBank)*(1.-lee);
      col*=1.-.41*shadow;
      col*=1.-.24*smoothstep(4.25,4.82,abs(x));
      glow=(.25+edge+center+studs)*night;
    }else if(kind<1.5){
      float grain=texture2D(asphalt,vec2(s,uvRoad.w)*.28).r;
      col=vec3(.425,.433,.437)*(.78+grain*.54+.07*sign(x));
      col*=.72+.27*smoothstep(.0,.25,uvRoad.w);
      col*=1.-.38*repeatMark(s,4.,.019);
    }else if(kind<2.5){
      float wave=sin(38.1*uvRoad.w)*(1.-smoothstep(.055,.18,d));
      col=mix(vec3(.275,.313,.35),vec3(.666,.707,.74),.5+.46*wave);
      col+=grit*.092+texture2D(detail,vec2(s,uvRoad.w)*.6).g*.057;
      float seam=repeatMark(s,4.,.013);
      col*=1.-.34*seam;
      float bolt=length(vec2(mod(s+.5,1.)-.5,uvRoad.w-.754));
      col=mix(col,vec3(.17,.185,.20),stripe(bolt,.016)*(1.-smoothstep(.011,.040,d)));
      float reflector=repeatMark(s-4.,16.,.144);
      col=mix(col,x<0.?vec3(1.,.54,.043):vec3(.99,.96,.84),reflector);
      glow=reflector*night;
    }else if(kind<3.5)col=vec3(.25,.275,.293)+grit*.1;
    else col=mix(vec3(.64,.69,.73),vec3(.92,.95,.982),winter);
    col*=mix(vec3(1.),vec3(.59,.69,.81),lee*(1.-cloudBank*.75));
    col=atmosphereLight(col,d,1.-lee);
    col+=glow*(1.-smoothstep(.026,.127,d))*vec3(.85,.81,.69);
    gl_FragColor=vec4(col,1.);
  }`;
// Construct a local length of the same continuous causeway. The approach
// extends beyond the handover to the next terrain patch in both directions.
export function viaduct(scene,km){
  const f=scene.f;
  const start=km-2.4;
  const count=1501;
  const rows=Array.from({length:count},(_,i)=>{
    const d=start+i*step;
    const [x,z]=project(f,position(d));
    const ground=scene.height(x,z);
    const high=Math.max(ground,scene.height(x+.006,z+.006),scene.height(x-.006,z-.006),
      scene.height(x-.006,z+.006),scene.height(x+.006,z-.006));
    return {x,z,d,ground,high};
  });
  const heights=grade(rows.map(p=>p.high),step);
  const vertices=[],attr=[],indices=[];
  function corner(p,x,h,kind){
    vertices.push(p.x-p.dz*x*.001,p.y+h*.001,p.z+p.dx*x*.001);
    attr.push(x,((start%12)+step*p.index)*1000,kind,h);
  }
  function strip(a,b,x1,h1,x2,h2,kind){
    const n=vertices.length/3;
    corner(a,x1,h1,kind);corner(a,x2,h2,kind);
    corner(b,x1,h1,kind);corner(b,x2,h2,kind);
    indices.push(n,n+1,n+2,n+2,n+1,n+3);
  }
  function pier(p,width,depth,low,high,center,kind){
    const q=vertices.length/3;
    for(const up of [low,high])for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      corner({...p,x:p.x+j*depth*p.dx*.0005,z:p.z+j*depth*p.dz*.0005},center+i*width*.5,up,kind);
    }
    for(let n=0;n<4;n++){
      const a=q+n,b=q+(n+1)%4;
      indices.push(a,b,a+4,a+4,b,b+4);
    }
    indices.push(q+4,q+5,q+6,q+4,q+6,q+7);
  }
  rows.forEach((p,i)=>{
    const a=rows[Math.max(0,i-1)],b=rows[Math.min(count-1,i+1)];
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)||1;
    Object.assign(p,{dx:dx/n,dz:dz/n,y:heights[i],index:i});
    if(!i)return;
    strip(a,p,-5,0,5,0,0);
    strip(a,p,-5,-1.35,5,-1.35,3);
    for(const side of [-1,1]){
      strip(a,p,side*5,-1.35,side*5,.32,1);
      strip(a,p,side*4.83,.59,side*4.83,.92,2);
      strip(a,p,side*4.83,.59,side*5,.59,3);
      strip(a,p,side*5,.59,side*5,.92,2);
      strip(a,p,side*4.83,.92,side*5,.92,4);
      strip(a,p,side*4.76,0,side*4.76,.28,1);
      strip(a,p,side*4.76,.28,side*5,.32,4);
      pier(p,.16,.15,0,.95,side*4.92,3);
      if(i%5===0){
        pier(p,.133,.16,.87,1.38,side*4.92,4);
        pier(p,.14,.165,1.12,1.32,side*4.92,3);
      }
    }
    if(i%6===0){
      pier(p,3.2,3.6,(p.ground-p.y)*1000-12,-2.4,0,1);
      pier(p,9.7,4.2,-3,-1.22,0,3);
    }
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(vertices),3));
  g.setAttribute('road',new T.BufferAttribute(new Float32Array(attr),4));
  g.setIndex(indices);
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:scene.u,vertexShader:roadVertex,fragmentShader:roadFragment
  }));
  scene.group.add(mesh);
  return {
    sample(distance,side=0){
      const t=Math.max(0,Math.min(count-1.001,(distance-start)/step));
      const i=Math.floor(t),a=rows[i],b=rows[i+1];
      const mix=k=>a[k]+(b[k]-a[k])*(t-i);
      return new T.Vector3(mix('x')-mix('dz')*side*.001,mix('y'),mix('z')+mix('dx')*side*.001);
    },
    dispose(){
      mesh.removeFromParent();g.dispose();mesh.material.dispose();
    }
  };
}
