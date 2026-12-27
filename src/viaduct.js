import * as T from 'three';
import { grade, position, project } from './route.js';

const step=.008;
export const stretch=4;
const roadVertex=`
  attribute vec3 road;
  varying vec3 uvRoad;
  varying vec3 world;
  void main(){
    world=position;
    uvRoad=road;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }`;
const roadFragment=`
  varying vec3 uvRoad,world;
  uniform sampler2D detail;
  uniform float winter;
  float stripe(float d,float w){
    float aa=max(.01,fwidth(d)*.5);
    return 1.-smoothstep(w-aa,w+aa,abs(d));
  }
  void main(){
    float x=uvRoad.x;
    float s=uvRoad.y;
    float kind=uvRoad.z;
    float d=length(world-cameraPosition);
    float grit=texture2D(detail,vec2(x,s)*.068).g-.5;
    float patches=texture2D(detail,vec2(x,s)*.008).g-.5;
    vec3 col;
    if(kind<.5){
      float track=abs(abs(abs(x)-1.96)-.86)*2.4;
      float rubber=exp(-track*track);
      col=vec3(.218,.235,.25)+grit*.18+patches*.085-rubber*.045;
      float shoulder=smoothstep(4.18,4.24,abs(x));
      col=mix(col,vec3(.45,.45,.43)+grit*.25,shoulder);
      col=mix(col,vec3(.855,.894,.942),winter*smoothstep(3.96,4.77,abs(x)+patches*.85)*.9);
      float dash=1.-smoothstep(3.75,4.0,mod(s,12.));
      col=mix(col,vec3(.98,.79,.37),stripe(x,.085)*dash);
      col=mix(col,vec3(.945,.94,.89),stripe(abs(x)-4.,.092));
      float joint=stripe(mod(s,40.)-20.,.045);
      col*=1.-.42*joint;
      float shade=smoothstep(3.5,4.8,-x);
      col*=1.-.26*shade;
    }else if(kind<1.5){
      col=vec3(.48,.49,.49)*(.84+grit*.24+.09*sign(x));
    }else if(kind<2.5){
      col=mix(vec3(.25,.29,.32),vec3(.80,.84,.85),.5+.45*sin(world.y*40200.));
      col=mix(col,x<0.?vec3(1.,.67,.14):vec3(.99,.96,.84),stripe(mod(s,8.)-4.,.28));
    }else if(kind<3.5)col=vec3(.30,.32,.33)+grit*.04;
    else col=vec3(.68,.70,.70);
    float fog=1.-exp(-d*.32);
    gl_FragColor=vec4(mix(col,vec3(.64,.74,.83),fog),1.);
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
    attr.push(x,((start%12)+step*p.index)*1000,kind);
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
      strip(a,p,side*4.83,.92,side*5,.92,4);
      strip(a,p,side*4.76,.03,side*4.76,.28,1);
      pier(p,.16,.15,0,.95,side*4.92,3);
      if(i%5===0) pier(p,.18,.18,.87,1.4,side*4.92,4);
    }
    if(i%6===0){
      pier(p,3.2,3.6,(p.ground-p.y)*1000-12,-2.4,0,1);
      pier(p,9.7,4.2,-3,-1.22,0,3);
    }
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(vertices),3));
  g.setAttribute('road',new T.BufferAttribute(new Float32Array(attr),3));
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
