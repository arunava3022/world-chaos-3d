import * as T from 'three';
import { atmosphere } from './atmosphere.js';

// Deterministic foliage atlas. The two silhouettes have different branch
// distributions. Shading, snow and illumination are applied in the shader.
function generator(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}
let sheets;
export function foliage(){
  if(sheets)return sheets;
  const canvas=document.createElement('canvas');
  canvas.width=1536;canvas.height=512;
  const c=canvas.getContext('2d'),random=generator(348);
  for(let tree=0;tree<4;tree++){
    const pine=tree<2;
    c.save();c.translate(192+384*tree,0);
    c.fillStyle='#4c3926';c.beginPath();c.moveTo(-6,512);c.lineTo(0,34);c.lineTo(6,512);c.fill();
    const branch=(x,y,u,v,width)=>{
      c.lineWidth=width;c.strokeStyle='#483e31';
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
    };
    function leaves(x,y,r,light){
      c.fillStyle='hsl('+(pine?135:91)+', '+(pine?24:36)+'%,'+light+'%)';
      c.beginPath();
      for(let i=0;i<26;i++){
        const a=i*2*Math.PI/26,rad=r*(.46+.79*random());
        c.lineTo(x+Math.sin(a)*rad,y+Math.cos(a)*rad*(pine?.83:1));
      }
      c.closePath();c.fill();
    }
    if(pine){
      for(let j=0;j<192;j++){
        const y=420-j*2.12;
        const side=(j%2?-1:1),x=side*(.72+random()*.53)*(.25*y+4);
        const drop=Math.abs(x)*(.17+.3*random());
        branch(0,y,x,y+drop,2);
        const tint=10+random()*14;
        for(let k=0;k<23;k++){
          const t=random(),r=5+(1-t)*12+random()*5;
          leaves(x*t,y+t*drop+(random()-.42)*r,r,tint+t*8);
        }
      }
    }else{
      for(let i=0;i<96;i++){
        const a=random()*6.28,r=Math.sqrt(random());
        const x=Math.cos(a)*r*143,y=200+Math.sin(a)*r*157;
        branch(0,405,x*.64,y*.69+100,3);branch(x*.64,y*.69+100,x,y,2);
        const tint=17+random()*12;
        for(let j=0;j<38;j++){
          const dx=random()-.5,dy=random()-.5;
          leaves(x+dx*55,y+dy*55,7+random()*11,tint+dx*7-dy*16);
        }
      }
    }
    c.restore();
  }
  sheets=new T.CanvasTexture(canvas);
  return sheets;
}

// Sample the actual mesh triangles so tree roots meet the rendered ground,
// including on sloping terrain where the DEM and the mesh differ.
export function meshHeight(geometry){
  const pos=geometry.attributes.position,n=Math.round(Math.sqrt(pos.count));
  const coord=i=>pos.getX(i);
  function cell(x){
    let a=0,b=n-1;
    while(b>a+1){const m=(a+b)>>1;if(coord(m)>x)b=m;else a=m;}
    return a+(x-coord(a))/(coord(b)-coord(a));
  }
  return (x,z)=>{
    let u=cell(x),v=cell(z);
    const i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i>=n-1||j>=n-1)return -1;
    u-=i;v-=j;
    const k=i+n*j,b=pos.getY(k+1),c=pos.getY(k+n);
    return u+v<1?pos.getY(k)*(1-u-v)+b*u+c*v:
      pos.getY(k+n+1)*(u+v-1)+b*(1-v)+c*(1-u);
  };
}
export function woodland(scene,cover,water,bounds){
  const size=cover.width,px=cover.getContext('2d').getImageData(0,0,size,size).data;
  const wet=water.getContext('2d').getImageData(0,0,water.width,water.height).data;
  const random=generator(7821),height=meshHeight(scene.surface.geometry);
  const pine=Math.abs(scene.f.lat)>51,limit=scene.quality==='high'?38500:16000;
  const positions=[],traits=[];
  let total=limit;
  const step=scene.quality==='high'?.015:.024;
  const extent=Math.min(bounds.z*.46,5.5);
  for(let x=-extent;x<extent;x+=step)for(let z=-extent;z<extent;z+=step){
    const a=x+random()*step,b=z+random()*step;
    const u=(a-bounds.x)/bounds.z,v=(b-bounds.y)/bounds.z;
    if(u<=0||v<=0||u>=1||v>=1)continue;
    const mask=px[4*(Math.floor(v*size)*size+Math.floor(u*size))+3];
    if(mask<160||wet[4*(Math.floor(v*water.height)*water.width+Math.floor(u*water.width))+3]>32)continue;
    const h=height(a,b);
    if(h<.0001)continue;
    const conifer=pine||h>1.07;
    const length=(conifer?22:18)*(.62+random()*.62)*.001;
    // Reservoir sampling keeps dense forests distributed across the window.
    const count=positions.length/3;
    const i=count<limit?count:Math.floor(random()*(++total));
    if(i>=limit)continue;
    positions[3*i]=a;positions[3*i+1]=h-.0007;positions[3*i+2]=b;
    traits[3*i]=length;traits[3*i+1]=(conifer?0:2)+Math.floor(random()*2);
    traits[3*i+2]=random();
  }
  if(!positions.length)return;
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,-.5,1,0,.5,1,0],3));
  g.setIndex([0,1,2,2,1,3]);
  g.setAttribute('base',new T.InstancedBufferAttribute(new Float32Array(positions),3));
  g.setAttribute('data',new T.InstancedBufferAttribute(new Float32Array(traits),3));
  g.instanceCount=positions.length/3;
  const mat=new T.ShaderMaterial({
    uniforms:{...scene.u,leaves:{value:foliage()}},side:T.DoubleSide,
    vertexShader:`
      attribute vec3 base,data;
      varying vec2 coord;
      varying float distanceToEye,tint;
      uniform float time;
      uniform vec2 wind;
      void main(){
        coord=vec2((data.y+.5+position.x)*.25,position.y);
        vec3 p=base;
        p.xz+=position.x*data.x*.75*vec2(viewMatrix[0].x,viewMatrix[2].x);
        p.y+=position.y*data.x;
        p.xz+=wind*sin(time*1.7+data.z*42.)*.000065*position.y*position.y;
        tint=.66+.46*data.z;
        distanceToEye=length(cameraPosition-p);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:atmosphere+`
      varying vec2 coord;
      varying float distanceToEye,tint;
      uniform sampler2D leaves;
      uniform float winter;
      void main(){
        vec4 c=texture2D(leaves,coord);
        if(c.a<.36)discard;
        vec3 color=c.rgb*tint*mix(.4,1.,smoothstep(.0,.86,coord.y));
        color=mix(color,vec3(.74,.82,.89),winter*smoothstep(.22,.48,c.g)*coord.y);
        gl_FragColor=vec4(atmosphereLight(color,distanceToEye,.7),1.);
      }`
  });
  const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;
  scene.group.add(mesh);return mesh;
}
