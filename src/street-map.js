// Project the original Shortbread line work to a local frame in metres.
// x is east, z is south. Tile-local buffers overlap at the seams.
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';

const widths={motorway:12,trunk:11,primary:10,secondary:9,tertiary:8,residential:6.5,unclassified:6.5,living_street:5.5,service:4.6};
export const tileAt=(f,x,z)=>[(f.u+x/(f.span*1000))*16384,(f.v+z/(f.span*1000))*16384];
export const keyAt=(x,y)=>'14/'+((x+16384)%16384)+'/'+y;
export function decodeBlock(f,tx,ty,bytes){
  const {layers}=new VectorTile(new PbfReader(bytes));
  const scale=f.span*1000/16384,ox=(tx-f.u*16384)*scale,oz=(ty-f.v*16384)*scale;
  const roads=[],buildings=[],land=[],names=new Map();
  const tag=(x,z)=>Math.round(x*2)+'/'+Math.round(z*2);
  function each(name,visit){
    const layer=layers[name];
    if(!layer)return;
    for(let i=0;i<layer.length;i++){
      const feature=layer.feature(i),p=feature.properties;
      if((name==='streets'||name==='street_labels')&&(!Object.hasOwn(widths,p.kind)||p.rail||p.access==='private'||p.access==='no'))continue;
      const lines=feature.loadGeometry().map(path=>path.map(q=>({x:ox+q.x*scale/layer.extent,z:oz+q.y*scale/layer.extent})));
      visit(p,lines);
    }
  }
  each('street_labels',(p,lines)=>{
    const name=p.name_en||p.name||p.ref;
    if(name)for(const path of lines)for(const a of path)names.set(tag(a.x,a.z),name);
  });
  each('streets',(p,lines)=>{
    for(const path of lines){
      let along=0;
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
        if(len<.1)continue;
        const width=p.link?5.5:widths[p.kind];
        roads.push({a,b,dx:dx/len,dz:dz/len,len,along,width,kind:p.kind,bridge:!!p.bridge,tunnel:!!p.tunnel,
          name:names.get(tag(a.x,a.z))||names.get(tag(b.x,b.z))||''});
        along+=len;
      }
    }
  });
  each('buildings',(p,rings)=>{
    for(const ring of rings){
      let area=0,sx=0,sz=0;
      for(let i=1;i<ring.length;i++){
        const a=ring[i-1],b=ring[i];
        area+=a.x*b.z-a.z*b.x;sx+=a.x;sz+=a.z;
      }
      if(area<14)continue; // MVT exterior rings are clockwise in screen space.
      const x=sx/(ring.length-1),z=sz/(ring.length-1);
      if(x<ox||x>=ox+scale||z<oz||z>=oz+scale)continue;
      buildings.push({ring,x,z,area:area/2,height:+p.height||0});
    }
  });
  for(const name of ['land','ocean','water_polygons','water_lines']){
    each(name,(p,rings)=>{
      if(p.tunnel||p.kind==='glacier')return;
      if(name==='land'&&!/^(forest|wood|park|grass|meadow|recreation_ground|farmland|garden|scrub)$/.test(p.kind))return;
      land.push({rings,type:name==='land'?'park':name==='water_lines'?'stream':'water'});
    });
  }
  return {roads,buildings,land,ox,oz,scale};
}
const cell=40;
export function streetIndex(blocks){
  const grid=new Map(),roads=[];
  for(const block of blocks)for(const road of block.roads){
    roads.push(road);
    const {a,b}=road;
    for(let j=Math.floor((Math.min(a.z,b.z)-10)/cell);j<=Math.floor((Math.max(a.z,b.z)+10)/cell);j++)
      for(let i=Math.floor((Math.min(a.x,b.x)-10)/cell);i<=Math.floor((Math.max(a.x,b.x)+10)/cell);i++){
        const k=i+65536*j;
        if(!grid.has(k))grid.set(k,[]);
        grid.get(k).push(road);
      }
  }
  function nearest(x,z,all=false){
    let result=null,dist=Infinity;
    const candidates=all?roads:grid.get(Math.floor(x/cell)+65536*Math.floor(z/cell))||[];
    for(const r of candidates){
      const s=Math.max(0,Math.min(r.len,(x-r.a.x)*r.dx+(z-r.a.z)*r.dz));
      const px=r.a.x+s*r.dx,pz=r.a.z+s*r.dz,d=(x-px)**2+(z-pz)**2;
      if(d<dist){dist=d;result={r,x:px,z:pz,s,d:Math.sqrt(d)};}
    }
    return result;
  }
  // Start on a usable stretch with room to see a junction. Recovery
  // uses the same search locally and keeps the driver's general heading.
  function spawn(x=0,z=0,heading=null,left=false){
    let best=Infinity,choice;
    for(const r of roads){
      let s=Math.max(0,Math.min(r.len,(x-r.a.x)*r.dx+(z-r.a.z)*r.dz));
      const dir=heading!==null&&r.dx*Math.sin(heading)-r.dz*Math.cos(heading)<0?-1:1;
      const margin=Math.min(r.len*.47,16);
      s=Math.max(margin,Math.min(r.len-margin,s));
      const px=r.a.x+r.dx*s,pz=r.a.z+r.dz*s;
      const score=Math.hypot(px-x,pz-z)+(heading===null?
        (r.width<7?48:0)+(r.tunnel?300:0)+(r.name?0:25)+Math.max(0,52-r.len)*1.8:0);
      if(score>=best)continue;
      best=score;
      const offset=(left?-1:1)*Math.min(1.75,r.width*.21)*dir;
      choice={x:px-offset*r.dz,z:pz+offset*r.dx,yaw:Math.atan2(dir*r.dx,-dir*r.dz),speed:0,steer:0,road:r};
    }
    return choice;
  }
  return {roads,nearest,spawn};
}

// Kinematic bicycle model with speed-sensitive steering. No path following.
// Substep so a dropped frame cannot jump over the edge of a side street.
export function moveCar(car,network,input,dt,blocked){
  const n=Math.max(1,Math.ceil(dt*90)),h=dt/n;
  car.blocked=false;
  for(let i=0;i<n;i++){
    const throttle=input.gas-input.brake;
    const slowing=throttle*car.speed<0;
    const sign=Math.sign(car.speed);
    const drag=.4+.0024*car.speed**2;
    if(throttle)car.speed+=h*(throttle*(slowing?15:car.speed<0?4:8.2)-sign*drag);
    else car.speed=sign*Math.max(0,Math.abs(car.speed)-h*(drag+1.2));
    car.speed=Math.max(-6,Math.min(car.speed,55));
    car.steer+=(input.turn-car.steer)*(1-Math.exp(-h*(input.turn?7.8:12)));
    const ds=car.speed*h,angle=.59/(1+.004*car.speed**2)*car.steer;
    const dyaw=ds*Math.tan(angle)/2.68;
    const x=car.x+Math.sin(car.yaw+dyaw/2)*ds,z=car.z-Math.cos(car.yaw+dyaw/2)*ds;
    const near=network.nearest(x,z);
    if(!near||near.d>near.r.width*.5+.15||blocked?.(car,x,z)){
      car.speed=0;car.blocked=true;break;
    }
    car.road=near.r;car.yaw+=dyaw;car.x=x;car.z=z;
  }
}
