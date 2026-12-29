import {planar} from './planar.js';
import * as T from 'three';
import {foliage} from './forest.js';
import {mosaic,regionalPack} from './imagery.js';

const clamp=T.MathUtils.clamp;
const weathered=`
  varying vec3 p;
  uniform float dusk;
  vec3 finishColor(vec3 color){
    float d=distance(cameraPosition,p);
    vec3 mist=mix(vec3(.74,.83,.90),vec3(.98,.66,.45),dusk);
    return mix(color*mix(vec3(1.),vec3(1.,.77,.61),dusk),mist,smoothstep(60.,540.,d)*.88);
  }
`;
const vert=`
  varying vec3 p;
  varying vec2 tex;
  void main(){
    tex=uv;
    p=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`;
const asphalt=weathered+`
  varying vec2 tex;
  uniform sampler2D streets,stone,aerial,mirror;
  uniform mat4 projection;
  uniform float mirrored;
  uniform vec3 bounds;
  uniform float elapsed;
  void main(){
    vec3 m=texture2D(streets,tex).rgb;
    vec2 st=p.xz/6.;
    vec3 sampleA=texture2D(stone,st).rgb;
    float noise=texture2D(stone,st*3.37).g-.34;
    float grit=fract(sin(dot(floor(p.xz*80.),vec2(18.4,33.2)))*21372.)-.5;
    float close=1.-smoothstep(3.,24.,distance(cameraPosition,p));
    float paved=step(m.r,.45)*step(abs(m.b-m.r),.12);
    vec3 c=m*(.69+.9*sampleA.g+noise*.55)+paved*close*(grit*.062+noise*.13);
    if(m.r>.58 && m.r<.79 && abs(m.b-m.r)<.13){
      vec2 joint=abs(fract(p.xz*.56)-.5);
      c*=1.-.15*step(.485,max(joint.x,joint.y))*close;
    }
    if(m.b>m.r*1.7&&m.g>m.r*1.5){
      float ripple=texture2D(stone,st*.36+vec2(.04,.01)*elapsed).g;
      float shine=pow(1.-abs(normalize(cameraPosition-p).y),4.);
      vec4 clip=projection*vec4(p,1.);
      vec2 uv=clip.xy/max(.01,clip.w)*.5+.5;
      float wave=texture2D(stone,p.xz*vec2(.19,.47)+vec2(.14,-.31)*elapsed).r-.41;
      vec2 shift=vec2(.021*wave,.074*wave+.021*(ripple-.44));
      vec3 reflection=mix(vec3(.65,.8,.88),texture2D(mirror,clamp(uv+shift,.002,.998)).rgb,mirrored);
      c=mix(m*vec3(.46,1.11,.94),reflection,.14+shine*.61)+.21*(ripple-.45)+wave*.09;
    }
    vec3 outputColor=finishColor(c);
    if(cameraPosition.y>30.&&bounds.z>.1){
      vec2 uv=(p.xz*.001-bounds.xy)/bounds.z;
      vec4 photo=texture2D(aerial,uv);
      float mask=step(0.,min(uv.x,uv.y))*step(max(uv.x,uv.y),1.);
      float blend=smoothstep(.22,.49,max(abs(tex.x-.5),abs(tex.y-.5)));
      outputColor=mix(mix(c,outputColor,.39),photo.rgb*mix(vec3(1.),vec3(1.,.77,.61),dusk),blend*mask*photo.a);
    }
    gl_FragColor=vec4(outputColor,1.);
  }
`;
const facade=weathered+`
  varying vec2 tex;
  varying vec3 tint;
  varying float hash;
  void main(){
    vec2 v=vec2(tex.x/3.15,tex.y/3.48);
    vec2 q=fract(v);
    vec3 c=tint;
    if(tex.y>=0.){
      float seed=fract(sin(dot(floor(v),vec2(43.22,12.47))+hash)*4321.61);
      float course=step(.946,fract(tex.y*6.1))*.055+step(.954,fract(tex.x*2.9+floor(tex.y*6.1)*.5))*.042;
      c*=1.-course;
      float cornice=step(.92,q.y);
      c*=1.-.24*cornice+.14*step(.975,q.y);
      float border=tex.y<3.45?.055:.198;
      if(q.x>border&&q.x<1.-border&&q.y>.18&&q.y<.85){
        vec3 pane=mix(vec3(.075,.116,.157),vec3(.40,.545,.62),seed*.37+q.y*.39);
        pane=mix(pane,vec3(.96,.74,.39),dusk*step(.69,seed));
        if(abs(q.x-.5)<.016||abs(q.y-.67)<.018)pane*=.33;
        if(q.y>.795||q.x<border+.028)pane*=.42;
        c=pane;
      }else if(q.y>.134&&q.y<.18&&abs(q.x-.5)<.36)c*=1.34;
      if(tex.y<.4)c*=.49;
      if(tex.y>2.75&&tex.y<3.24)c*=.55;
      c*=.7+.3*smoothstep(0.,8.,tex.y);
    }
    c=mix(c,tint,smoothstep(160.,430.,distance(cameraPosition,p)));
    gl_FragColor=vec4(finishColor(c),1.);
  }
`;
// Batch mapped footprints into one draw call. Heights and facade details
// are estimates when a tile doesn't supply them.
function architecture(blocks,cx,cz,scene,uniforms,region,ctx,f){
  const pos=[],uv=[],colors=[],seeds=[],indices=[];
  const warm=[4,8,9,10,12,26,28,30,31,37].includes(region);
  const tall=[9,14,19,26,32,33,23].includes(region);
  function add(point,y,u,v,t,seed){
    pos.push(point.x,y,point.z);uv.push(u,v);colors.push(...t);seeds.push(seed);
  }
  const shadows=new Path2D();
  const visible=[];
  const towerX=(-.12463-f.lon)*f.span*1000/360,towerZ=(f.lat-51.50073)*111319.49;
  for(const block of blocks)for(const b of block.buildings){
    // The dedicated clock model replaces the generic tower extrusion.
    if(Math.hypot(b.x-towerX,b.z-towerZ)<15)continue;
    b.range=(b.x-cx)**2+(b.z-cz)**2;
    if(b.range<475*475)visible.push(b);
  }
  visible.sort((a,b)=>a.range-b.range);
  for(const b of visible){
    const d=Math.sqrt(b.range);
    if(d>475||d>210&&b.area<75)continue;
    const seed=Math.abs(Math.sin(b.x*14.2+b.z*13.9)*734.58)%1;
    const h=clamp(b.height||3.48*Math.round((tall?3:2)+seed*(tall?9:3)+Math.min(8,b.area/480)),3,165);
    const base=warm?[.83,.716,.57]:region===36&&seed<.58?[.69,.43,.32]:[.725,.705,.67];
    const ring=b.ring;
    const tone=(k)=>base.map(a=>a*k*(.79+.28*seed));
    let u=0;
    const roof=[];
    for(let i=1;i<ring.length;i++){
      const a=ring[i-1],b=ring[i],x=b.x-a.x,z=b.z-a.z,len=Math.hypot(x,z);
      if(len<.01)continue;
      const t=tone(clamp(.83+.35*(.54*x+.84*z)/len,.54,1.15));
      const offset=pos.length/3;
      add(a,0,u,0,t,seed);add(b,0,u+len,0,t,seed);
      add(a,h,u,h,t,seed);add(b,h,u+len,h,t,seed);
      indices.push(offset,offset+1,offset+2,offset+2,offset+1,offset+3);
      roof.push(new T.Vector2(a.x,a.z));u+=len;
      if(d<320){
        shadows.moveTo(a.x,a.z);shadows.lineTo(b.x,b.z);
        shadows.lineTo(b.x+h*.54,b.z-h*.32);shadows.lineTo(a.x+h*.54,a.z-h*.32);shadows.closePath();
      }
    }
    if(roof.length>2){
      const baseIdx=pos.length/3;
      for(const v of roof)add({x:v.x,z:v.y},h,0,-1,tone(.66),seed);
      for(const tri of T.ShapeUtils.triangulateShape(roof,[]))for(const j of tri)indices.push(baseIdx+j);
    }
  }
  ctx.fillStyle='#0b1e3855';ctx.fill(shadows);
  const g=new T.BufferGeometry();
  for(const [key,data,n] of [['position',pos,3],['uv',uv,2],['wall',colors,3],['seed',seeds,1]])g.setAttribute(key,new T.Float32BufferAttribute(data,n));
  g.setIndex(indices);
  const mat=new T.ShaderMaterial({uniforms,side:T.BackSide,fragmentShader:facade,
    vertexShader:'attribute vec3 wall; attribute float seed; varying vec3 tint; varying float hash;'+vert.replace('tex=uv;','tex=uv; tint=wall; hash=seed;')});
  scene.add(new T.Mesh(g,mat));
}
// Street shaders store display RGB. Match this encoding for Three's basic
// materials when the motion pass routes the scene through a linear target.
function streetFinish(options){
  const mat=new T.MeshBasicMaterial(options);
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',
      'gl_FragColor = sRGBTransferOETF( gl_FragColor );');
  };
  return mat;
}
function fixtures(group,lamps,rails,trees){
  const box=new T.BoxGeometry(),o=new T.Object3D();
  function batch(items,color){
    if(!items.length)return;
    const b=new T.InstancedMesh(box,streetFinish({color}),items.length);
    items.forEach(([x,y,z,w,h,d,yaw],i)=>{
      o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(0,yaw,0);o.updateMatrix();b.setMatrixAt(i,o.matrix);
    });
    group.add(b);
  }
  batch(lamps.map(([x,z])=>[x,3.35,z,.135,6.7,.135,0]),0x303b40);
  batch(lamps.map(([x,z,yaw])=>[x,6.72,z,.94,.24,.44,yaw]),0xb0b6b9);
  batch(rails,0x376058);
  if(!trees.length)return;
  const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1));
  g.instanceCount=trees.length;
  g.setAttribute('tree',new T.InstancedBufferAttribute(new Float32Array(trees.flat()),4));
  const mat=new T.ShaderMaterial({uniforms:{atlas:{value:foliage()}},side:T.DoubleSide,
    vertexShader:`attribute vec4 tree; varying vec2 st;varying vec3 at;
      void main(){
        st=vec2((tree.w+uv.x)*.25,uv.y);
        at=vec3(tree.x,uv.y*tree.z,tree.y)+vec3(viewMatrix[0][0],0.,viewMatrix[2][0])*position.x*tree.z*.74;
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`uniform sampler2D atlas;varying vec2 st; varying vec3 at;
      void main(){vec4 c=texture2D(atlas,st);if(c.a<.42)discard;
      gl_FragColor=vec4(mix(c.rgb*(.48+.68*st.y),vec3(.69,.8,.89),smoothstep(32.,430.,distance(at,cameraPosition))),1.);}`});
  const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;group.add(mesh);
}
function stroke(c,roads,width,color,filter){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();
  for(const r of roads)if(filter(r)){
    c.moveTo(r.a.x,r.a.z);c.lineTo(r.b.x,r.b.z);
  }
  c.stroke();
}
export function buildBlock(world,cx,cz){
  const {blocks,network,uniforms,region}=world,group=new T.Group();
  const span=760,canvas=document.createElement('canvas');
  canvas.width=canvas.height=world.low?1024:world.high?2560:1664;
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true}),scale=canvas.width/span;
  c.scale(scale,scale);c.translate(span/2-cx,span/2-cz);
  c.fillStyle=[4,15,25].includes(region)?'#baa57c':network.roads.length<1000?'#788950':'#8a9172';
  c.fillRect(cx-span/2,cz-span/2,span,span);
  const local=network.roads.filter(({a,b})=>Math.min(a.x,b.x)<cx+380&&Math.max(a.x,b.x)>cx-380&&Math.min(a.z,b.z)<cz+380&&Math.max(a.z,b.z)>cz-380);
  const trees=[],rails=[],lamps=[];
  const water=planar(world);let nearby=false;
  for(const block of blocks.values())for(const land of block.land){
    const water=land.type!=='park';
    if(water&&!nearby)nearby=land.rings.some(r=>r.some(p=>Math.abs(p.x-cx)<370&&Math.abs(p.z-cz)<370));
    c.fillStyle=water?'#286983':'#708551';
    c.beginPath();
    for(const ring of land.rings){
      ring.forEach((p,i)=>i?c.lineTo(p.x,p.z):c.moveTo(p.x,p.z));
      if(!water&&ring.length>6)for(let i=0;i<ring.length;i+=4){
        const {x,z}=ring[i];
        if(Math.hypot(x-cx,z-cz)<325&&!network.nearest(x,z))trees.push([x,z,13+Math.sin(x)*4,i%8?0:1]);
      }
    }
    if(land.type==='stream'){c.lineWidth=4;c.strokeStyle=c.fillStyle;c.stroke();}
    else c.fill('evenodd');
  }
  c.lineCap='round';c.lineJoin='round';
  for(const [add,color] of [[3.5,'#bdb9ae'],[.8,'#777975'],[.42,'#eee6d3'],[0,'#4f5357']]){
    for(const w of new Set(local.map(r=>r.width)))stroke(c,local,w+add,color,r=>r.width===w);
  }
  c.lineCap='butt';
  for(const r of local){
    if(r.width<7||r.len<14)continue;
    const inset=r.width/2-.4;
    c.save();c.translate(r.a.x,r.a.z);c.rotate(Math.atan2(r.dz,r.dx));
    c.fillStyle=region===36?'#e8bc64':'#dfdcd0';
    for(const sign of [-1,1])c.fillRect(3,sign*inset-.155,r.len-6,.31);
    if(!r.bridge&&r.len>40){
      const junction=network.nearest(r.a.x-r.dz*7,r.a.z+r.dx*7);
      if(junction&&junction.d<2.5){
        c.fillStyle='#e9e6da';
        for(let z=-inset+.35;z<inset-.35;z+=1)c.fillRect(6,z,3,.56);
      }
    }
    c.restore();
  }
  c.setLineDash([3,5]);
  stroke(c,local,.38,[22,23,24,25,32,33].includes(region)?'#faba41':'#efece1',r=>r.width>=7&&r.len>8);
  c.setLineDash([]);
  const occupied=new Set();
  for(const r of local){
    const {a,dx,dz,len,width}=r,yaw=-Math.atan2(dz,dx);
    if(r.bridge){
      for(const s of [-1,1]){
        const x=a.x+dx*len/2-s*dz*(width/2+.55),z=a.z+dz*len/2+s*dx*(width/2+.55);
        for(const y of [.38,.94])rails.push([x,y,z,len,.13,.16,yaw]);
        for(let j=0;j<len;j+=3)rails.push([x+dx*(j-len/2),.49,z+dz*(j-len/2),.12,1,.12,0]);
      }
    }
    if(r.tunnel){
      for(const s of [-1,1])rails.push([a.x+dx*len/2-s*dz*(width/2+.45),2.4,a.z+dz*len/2+s*dx*(width/2+.45),len,4.8,.35,yaw]);
      rails.push([a.x+dx*len/2,4.9,a.z+dz*len/2,len+.8,.3,width+1.5,yaw]);
    }
    if(width<6||r.tunnel)continue;
    for(const s of [-1,1])for(let d=6;d<len-4;d+=18){
      const x=a.x+dx*d-s*dz*(width/2+1.05),z=a.z+dz*d+s*dx*(width/2+1.05);
      const key=Math.floor(x/9)+'/'+Math.floor(z/9);
      if(occupied.has(key))continue;
      const other=network.nearest(x,z);
      if(other&&other.d<other.r.width/2+.6)continue;
      occupied.add(key);
      if(r.bridge||Math.sin(x*.5+z)<-.52){lamps.push([x,z,yaw]);continue;}
      const size=7+6*Math.abs(Math.sin(x));
      trees.push([x,z,size,Math.abs(world.f.lat)>53?1:2+(Math.sin(z)>0?1:0)]);
      c.fillStyle='#14212e49';c.beginPath();c.ellipse(x+3,z-1.8,4.8,2.3,-.55,0,Math.PI*2);c.fill();
    }
  }
  architecture(blocks.values(),cx,cz,group,uniforms,region,c,world.f);
  fixtures(group,lamps,rails,trees);
  clockTower(world,group,cx,cz);
  const tex=new T.CanvasTexture(canvas);tex.anisotropy=world.high?8:2;
  const ground=new T.Mesh(new T.PlaneGeometry(span,span).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:{...uniforms,...water.uniforms,streets:{value:tex}},vertexShader:vert,fragmentShader:asphalt}));
  ground.position.set(cx,0,cz);group.add(ground);
  world.scene.add(group);
  return {cx,cz,draw(renderer,cam,dt){water.render(renderer,cam,dt,ground,nearby);},dispose(){
    water.dispose();
    group.removeFromParent();tex.dispose();
    group.traverse(m=>{
      if(!m.isMesh)return;
      m.geometry.dispose();
      if(m.material.map?.userData.local)m.material.map.dispose();
      m.material.dispose();
      if(m.isInstancedMesh)m.dispose();
    });
  }};
}

// Distant topography follows the measured DEM around the drive window.
// Keep the detailed street surface locally level to avoid gaps at junctions.
export async function horizon(world){
  const {f,controller,scene}=world;
  const pack=await regionalPack(f);
  if(controller.signal.aborted||!pack.size)return;
  const [sample,ortho]=await Promise.all([
    mosaic(f,pack,'dem',12,4,controller.signal,true),
    mosaic(f,pack,'eo',13,4,controller.signal,true)
  ]);
  if(controller.signal.aborted||!sample){ortho?.texture.dispose();return;}
  world.ortho=ortho?.texture;
  if(ortho){
    world.uniforms.aerial.value=ortho.texture;
    world.uniforms.bounds.value.copy(ortho.bounds);
  }
  const center=sample(0,0),grid=new T.PlaneGeometry(26000,26000,144,144).rotateX(-Math.PI*.5);
  const pos=grid.attributes.position,colors=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),y=sample(x/1000,z/1000,center);
    const h=(y-center)*1000;
    pos.setY(i,h);
    const snow=y>Math.max(1.3,5.8-.065*Math.abs(f.lat));
    colors.push(...(snow?[.88,.92,.98]:y>1.7?[.39,.38,.35]:[.17,.28,.185]));
  }
  grid.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  grid.computeVertexNormals();
  const mesh=new T.Mesh(grid,new T.ShaderMaterial({vertexColors:true,
    uniforms:{...world.uniforms,eye:{value:new T.Vector2()}},
    vertexShader:`uniform vec2 eye;varying vec3 c;varying vec2 ground;void main(){
      ground=position.xz;
      vec3 p=position;
      float d=distance(p.xz,eye);
      p.y=mix(-.36,clamp(p.y,-d*.12,d*.64),smoothstep(410.,1450.,d));
      c=mix(color*(.58+.52*max(0.,dot(normal,normalize(vec3(-.7,1.,.4))))),vec3(.73,.82,.9),smoothstep(0.,13500.,d)*.82);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,fragmentShader:`
    varying vec3 c;
    varying vec2 ground;
    uniform sampler2D aerial;
    uniform vec3 bounds;
    uniform float dusk;
    void main(){
      vec2 uv=(ground*.001-bounds.xy)/bounds.z;
      vec4 satellite=texture2D(aerial,uv);
      float d=distance(cameraPosition.xz,ground);
      float mask=step(0.,min(uv.x,uv.y))*step(max(uv.x,uv.y),1.);
      vec3 land=mix(c,satellite.rgb,mask*satellite.a*step(.1,bounds.z));
      vec3 air=mix(vec3(.75,.84,.91),vec3(.99,.72,.51),dusk);
      gl_FragColor=vec4(mix(land*mix(vec3(1.),vec3(1.,.77,.61),dusk),air,smoothstep(300.,4200.,d)*.96),1.);
    }`,side:T.DoubleSide}));
  world.hills=mesh;scene.add(mesh);
}
export function streetSky(world){
  const sky=new T.Mesh(new T.SphereGeometry(1,36,18),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:world.uniforms,
    vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}',
    fragmentShader:`varying vec3 ray;uniform sampler2D sky;uniform float dusk;
    void main(){
      vec3 d=normalize(ray);
      vec2 uv=vec2(atan(d.z,d.x)*.159155+.175,.503+asin(max(d.y,.001))*.31831);
      vec3 color=texture2D(sky,uv).rgb;
      vec3 haze=mix(vec3(.76,.84,.91),vec3(1.,.76,.55),dusk);
      gl_FragColor=vec4(mix(haze,color,smoothstep(-.015,.068,d.y)),1.);
    }`
  }));
  sky.frustumCulled=false;sky.renderOrder=9;world.scene.add(sky);
}

// Approximate Elizabeth Tower at its geographic position by Westminster Bridge.
function clockTower(world,group,cx,cz){
  const f=world.f;
  const x=(-.12463-f.lon)*f.span*1000/360,z=(f.lat-51.50073)*111319.49;
  if(Math.hypot(cx-x,cz-z)>630)return;
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=1024;
  const c=canvas.getContext('2d');
  c.fillStyle='#b28b58';c.fillRect(0,0,512,1024);
  for(let i=0;i<512;i+=32){
    c.fillStyle='#eccd90';c.fillRect(i,0,6,1024);
    c.fillStyle='#815833';c.fillRect(i+8,0,3,1024);
    if(i%64===0){c.fillStyle='#413e3b';c.fillRect(i+13,239,23,739);}
  }
  for(const y of [7,49,224,260,355,466,520,610,720,840,958]){
    c.fillStyle='#513921';c.fillRect(0,y,512,14);
    c.fillStyle='#edc573';c.fillRect(0,y,512,6);
  }
  // A 512 x 1024 texture covers a 12 x 69 metre wall. Correct its
  // non-square texels so the clock reads as a circle on each side.
  c.save();c.translate(256,142);c.scale(.84,.84*1024*12/(512*69));
  for(const [r,color] of [[210,'#523c25'],[201,'#ffce62'],[186,'#ecebd8']]){
    c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();
  }
  c.fillStyle='#17212c';
  for(let i=0;i<60;i++){c.fillRect(-4,-181,8,i%5?12:36);c.rotate(Math.PI/30);}
  c.rotate(.9);c.fillRect(-7,-138,14,152);c.rotate(-1.95);c.fillRect(-8,-112,16,130);c.restore();
  const face=new T.CanvasTexture(canvas);face.anisotropy=4;
  const stone=streetFinish({map:face});
  const roof=streetFinish({color:0x343b3d}),gold=streetFinish({color:0xe9bc68});
  const tower=new T.Group();tower.position.set(x,0,z);tower.rotation.y=-.12;group.add(tower);
  function part(width,height,y,mat,top=width){
    const g=new T.CylinderGeometry(top/Math.SQRT2,width/Math.SQRT2,height,4,1,true,Math.PI/4);
    const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*4);
    const o=new T.Mesh(g,mat);o.position.y=y;tower.add(o);
  }
  face.wrapS=T.RepeatWrapping;
  part(12,69,34.5,stone);part(13.6,1.4,69,gold);part(13.3,9,74,roof,6);
  part(6,4,80,roof);part(7,1,82,gold);part(7,12,88,roof,.4);part(.5,3,95,gold);
  face.userData.local=true;
}
