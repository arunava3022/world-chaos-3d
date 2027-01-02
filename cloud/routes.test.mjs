import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const html=readFileSync(new URL('../flight/World-Chaos-3D-Terminal.html',import.meta.url),'utf8')
const region=html.match(/<script>([^]*?)<\/script>/g).find(s=>s.includes('function makeRegion('))
function part(a,b){
 const start=region.indexOf(a),end=region.indexOf(b,start+1)
 assert.ok(start>=0&&end>start,a)
 return region.slice(start,end)
}
const {wonders,backroads,bendX,atlas,bridges,guard}=runInNewContext(
 part('  const { sin, cos','    V = (')+'stub=null;'+
 part('  const spacing = 3840;','  function reserve(')+
 part('  const bridges =','  let ridge;')+
 part('  function trailX','  function jungle')+
 part('  function buildRoadAtlas','  let atlas=null')+
 part('  function constrainBridge','  function carTravel')+
 'let yaw=0;({wonders:destinations,backroads,bendX,atlas:buildRoadAtlas(),bridges,guard:(x,z,y,c)=>{yaw=y;return constrainBridge(x,z,c)}})')
test('Single world with reachable scenic stops and airport connections',()=>{
 assert.doesNotMatch(html,/driveLaunch|driveBundle/)
 assert.equal(wonders.length,10)
 for(const a of wonders){
   const routes=atlas.directions(a.x,a.gate)
   for(const start of [[90,3980],[90,-3980],[726,1375],[-1200,-1680],...wonders.map(s=>[s.x,s.gate])]){
     const p=routes(...start)
     assert.equal(p.at(-1).x,a.x)
     assert.equal(p.at(-1).z,a.gate)
     assert.ok(p.length<=atlas.nodes.length)
     for(let i=1;i<p.length;i++){
       const b=p[i],c=p[i-1]
       assert.ok(c.edges.some(([v])=>v===b))
       if(Math.abs(b.z)<230&&b.x<1500)assert.ok(bridges.includes(b.x))
     }
   }
 }
})
test('The collision envelope clears rails and towers in both directions',()=>{
 const c={l:5.5,w:2.3}
 for(const b of bridges)for(const side of [-1,1])for(const yaw of [0,.1,1,Math.PI/2,Math.PI]){
  for(const z of [-217,-118,0,118,217]){
    const x=guard(b+side*12,z,yaw,c),width=(Math.abs(Math.cos(yaw))*c.w+Math.abs(Math.sin(yaw))*c.l)/2
    assert.ok(Math.abs(x-b)+width<=(Math.abs(z)===118?10:11.7))
    assert.equal(guard(x,z,yaw,c),x)
    assert.equal(guard(b,z,yaw,c),b)
  }
 }
})
function physics(){
 return runInNewContext(part('  const { sin, cos','    V = (')+'stub=null;'+
  part('  const bridges =','  let ridge;')+part('  function constrainBridge','  function drive(dt)')+`
    let yaw=0,speed=0,trek=null,duty=null,job=null;
    const chassis={omega:0},c={l:4.8,w:2,h:1.5},pos={x:0,y:8,z:400};
    const vel={x:0,z:0,set(x,y,z){Object.assign(this,{x,z})}};
    const surface=()=>8,shuttleHull=()=>false,blocked=(x,y,z,r)=>Math.abs(x-2)<r+.05;
    ({pos,move(vx,vz,heading=0,prior=heading){
       yaw=heading;vel.set(vx,0,vz);
       const impact=carTravel(.1,c,prior);
       return {impact,yaw,speed};
    }})`)
}
test('Drivers can reverse without snapping after attempting to turn into a wall',()=>{
 const {pos,move}=physics()
 pos.x=.94
 assert.equal(move(0,5,.1,0).yaw,0)
 assert.ok(pos.z>400.49)
 assert.equal(pos.x,.94)
})
test('Fast impacts stop at thin walls and rail scrapes keep forward speed',()=>{
 const {pos,move}=physics()
 pos.x=-8
 assert.equal(move(100,0,Math.PI/2).impact,100)
 assert.ok(pos.x> -1&&pos.x<-.44)
 assert.equal(move(-5,0,Math.PI/2).impact,0)
 assert.ok(pos.x<0)
 pos.x=730.5
 pos.z=0
 const hit=move(1,-66)
 assert.equal(hit.impact,1)
 assert.equal(hit.speed,66)
 assert.ok(pos.z< -6.5)
})
test('Each remote trail has a single entrance and follows every bend in both directions',()=>{
 assert.equal(backroads.length,6)
 for(const a of backroads){
   const route=atlas.directions(a.x,a.gate)(726,1375)
   const junction=route.findIndex(n=>n.x===a.x&&n.z===a.exit)
   assert.ok(junction>0,a.name)
   const path=route.slice(junction)
   assert.ok(path.length>=a.len/8,a.name)
   assert.equal(path[0].edges.length,3)
   assert.equal(path.at(-1).edges.length,1)
   let total=0
   for(let i=1;i<path.length;i++){
     const b=path[i],prev=path[i-1],t=(b.z-a.exit)*a.side
     assert.ok(Math.abs(bendX(a,t)-b.x)<.001)
     assert.ok((b.z-prev.z)*a.side>0)
     const mid=(b.z+prev.z)*.5
     assert.ok(Math.abs(bendX(a,(mid-a.exit)*a.side)-(prev.x+b.x)*.5)<.5)
     total+=Math.hypot(b.x-prev.x,b.z-prev.z)
     if(i<path.length-1)assert.equal(b.edges.length,2)
   }
   assert.ok(total>a.len*1.09)
   const reverse=atlas.directions(a.x,a.exit)(a.x,a.gate)
   assert.deepEqual(reverse.map(n=>n.id),path.reverse().map(n=>n.id))
   console.log(a.name,(route.slice(1).reduce((d,b,i)=>d+Math.hypot(b.x-route[i].x,b.z-route[i].z),0)/1000).toFixed(1)+' km')
 }
})
test('Both approaches to every new turnout stay driveable on the rendered terrain grid',()=>{
 const ascent=html.match(/<script>([^]*?)<\/script>/g).find(s=>s.includes('globalThis.Ascent =')).slice(8,-9)
 const {ground}=runInNewContext(ascent+part('  const { sin, cos','    V = (')+'stub=null;'+
  part('  function hash(x, z)','  const rotors=')+part('  function elevation(x, z)','  function rangeGround')+`
    let noiseSeed=345
    const terrainY=new Proxy({}, {get(m,k){
      if(!(k in m))m[k]=Math.fround(lattice(k%721-360,Math.floor(k/721)-360))
      return m[k]
    }})
    ;({ground})`)
 for(const a of backroads){
   const points=atlas.directions(a.x,a.gate)(726,1375)
   for(const [i,b] of points.entries()){
     if(!i||b.x<1500)continue
     const p=points[i-1],n=Math.ceil(Math.hypot(p.x-b.x,p.z-b.z)/4)
     let prev=ground(p.x,p.z)
     for(let j=1;j<=n;j++){
       const dx=(b.x-p.x)/n,dz=(b.z-p.z)/n
       const h=ground(p.x+dx*j,p.z+dz*j)
       assert.ok(h>0&&Math.abs(h-prev)<.31*Math.hypot(dx,dz),a.name)
       prev=h
     }
   }
   const h=ground(a.x,a.gate)
   for(const d of [-12,12])assert.ok(Math.abs(h-ground(a.x+d,a.gate+d))<.04)
 }
})
function recoveryTrack(water){
 return runInNewContext(part('  const { sin, cos','    V = (')+'stub=null;'+
  part('  const bridges =','  let ridge;')+part('  function constrainBridge','  function drive(dt)')+`
    let yaw=0,speed=0,trek=null,duty=null,job=null,notice='';
    const chassis={omega:0},c={l:4.8,w:2,h:1.5},pos={x:365,y:2,z:514};
    const vel={x:0,z:0,multiplyScalar(f){this.x*=f;this.z*=f},set(x,y,z){Object.assign(this,{x,z})}}
    const surface=(x,z)=>water?(z-505)*.22:2,shuttleHull=()=>false,blocked=(x,y,z,r)=>!water&&z<500+r
    function notify(m){notice=m}
    function noiseBurst(){}
    function step(gas,dt=1/120){
      speed+=gas*10*dt
      vel.set(0,0,-speed)
      carTravel(dt,c,yaw,gas)
      shallows(c,dt,gas)
      pos.y=surface(pos.x,pos.z)
    }
    ;({pos,step,escapeTrack,read:()=>notice})
  `,{water})
}
test('A held reverse input backs out of shallow water without resetting or moving on its own',()=>{
 const car=recoveryTrack(true)
 for(let i=0;i<600;i++)car.step(1)
 assert.equal(car.escapeTrack.wet,1)
 assert.ok(car.pos.y<=-.65&&car.pos.y>=-.83)
 assert.match(car.read(),/Hold S/)
 const stop=car.pos.z
 for(let i=0;i<80;i++)car.step(0)
 assert.equal(car.pos.z,stop)
 for(let i=0;i<450;i++)car.step(-1)
 assert.equal(car.escapeTrack.wet,0)
 assert.ok(car.pos.z>stop+8)
})
test('After a long wall contact the recovery path persists until reverse is held',()=>{
 const car=recoveryTrack(false)
 for(let i=0;i<500;i++)car.step(1)
 const stop=car.pos.z
 assert.ok(stop>=502.39&&stop<502.7)
 for(let i=0;i<120;i++)car.step(0)
 assert.equal(car.pos.z,stop)
 for(let i=0;i<200;i++){
   const z=car.pos.z
   car.step(-1)
   assert.ok(car.pos.z>=z&&car.pos.z-z<.2)
 }
 assert.ok(car.pos.z>stop+3)
})
test('Starting with the nose already in the river still allows a full exit in reverse',()=>{
 const car=recoveryTrack(true)
 car.pos.z=506
 for(let i=0;i<390;i++)car.step(1)
 assert.equal(car.escapeTrack.wet,1)
 for(let i=0;i<400;i++)car.step(-1)
 assert.equal(car.escapeTrack.wet,0)
 assert.ok(car.pos.z>510)
})
test('Master keeps oriented buildings and lets pedestrians walk past trees',()=>{
 const {solid,check}=runInNewContext(part('  const { sin, cos','    V = (')+'stub=null;'+
  part('  function solid(','  let noiseSeed =')+`
    const colliders=new Map(),reserve=()=>false
    let mode='walk'
    ;({solid,check:(x,z,kind)=>{mode=kind;return !!blocked(x,8,z,.38,1.8)}})`)
 solid(0,50,18,2,15,0,Math.PI/2)
 assert.equal(check(0,57,'walk'),true)
 assert.equal(check(6,50,'drive'),false)
 solid(10,50,1,1,15,0,0,true)
 assert.equal(check(10,50,'walk'),false)
 assert.equal(check(10,50,'drive'),true)
})
test('Cars respect aircraft, terminal and cross traffic during collision substeps',()=>{
 const {hit}=runInNewContext(part('  const { sin, cos','    V = (')+'stub=null;'+
  part('  function driveObstacleWC','  function constrainBridge')+`
    const net=null,port=null,pos={y:8},streetY=()=>8
    const airportRig={root:{visible:true,position:{z:3400}},jet:{position:{x:0,y:1,z:4}}}
    const traffic=[{x:480,z:770,hl:2.4,hw:1,across:true}]
    ;({hit:(x,z)=>driveObstacleWC(x,z,1,1.6)})`)
 assert.equal(hit(145,3000),true)
 assert.equal(hit(192,-3000),false)
 assert.equal(hit(1,3406),true)
 assert.equal(hit(482,770),true)
 assert.equal(hit(482,775),false)
})
test('A second car on a bridge blocks the saved reverse path only while it occupies the lane',()=>{
 const {pos,traffic,step}=runInNewContext(part('  const { sin, cos','    V = (')+'stub=null;'+
  part('  const bridges =','  let ridge;')+part('  function driveObstacleWC','  function drive(dt)')+`
    const net=null,port=null,airportRig=null,streetY=()=>8
    const surface=streetY,shuttleHull=()=>false,blocked=()=>false
    const traffic=[{x:720,z:0,hw:1,hl:2.6,across:false}]
    let yaw=0,speed=0,trek=null,duty=null,job=null
    const chassis={omega:0},c={l:4.8,w:2,h:1.5},pos={x:720,y:8,z:16}
    const vel={x:0,z:0,set(x,y,z){Object.assign(this,{x,z})}}
    function step(gas,n){
      for(let i=0;i<n;i++){
        speed+=gas*12/120
        vel.set(0,0,-speed)
        carTravel(1/120,c,yaw,gas,driveObstacleWC)
      }
    }
    ;({pos,traffic,step})`)
 step(1,300)
 assert.ok(pos.z>=5&&pos.z<5.2)
 traffic.push({x:720,z:10.95,hw:1,hl:2.6,across:false})
 step(-1,190)
 assert.ok(pos.z>5.4&&pos.z<=5.95)
 traffic.pop()
 step(-1,180)
 assert.ok(pos.z>12)
 assert.equal(pos.x,720)
})
