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
  part('  function hash(x, z)','  const limestone=')+part('  function elevation(x, z)','  function rangeGround')+`
    let noiseSeed=345
    const terrainY=new Proxy({}, {get(m,k){
      if(!(k in m))m[k]=Math.fround(lattice(k%721-360,Math.floor(k/721)-360))
      return m[k]
    }})
    ;({ground:roadSurface})`)
 for(const a of backroads){
   const points=atlas.directions(a.x,a.gate)(726,1375)
   for(const [i,b] of points.entries()){
     if(!i||b.x<1500)continue
     const p=points[i-1],n=Math.ceil(Math.hypot(p.x-b.x,p.z-b.z)/4)
     let prev=ground(p.x,p.z)
     for(let j=1;j<=n;j++){
       const dx=(b.x-p.x)/n,dz=(b.z-p.z)/n
       const h=ground(p.x+dx*j,p.z+dz*j)
       assert.ok(h>0&&Math.abs(h-prev)<.31*Math.hypot(dx,dz),a.name+" at "+[p.x+dx*j,p.z+dz*j,h,prev])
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
test('Crystal Run stays open from the glacier to the sea at both terrain resolutions',()=>{
 const ascent=html.match(/<script>([^]*?)<\/script>/g).find(s=>s.includes('globalThis.Ascent =')).slice(8,-9)
 const {ground,river,head,passX,passDeck,reseed}=runInNewContext(ascent+part('  const { sin, cos','    V = (')+'stub=null;'+
  part('  function hash(x, z)','  const limestone=')+part('  function elevation(x, z)','  function rangeGround')+`
    let noiseSeed=345
    const terrainY=new Proxy({}, {get(m,k){
      if(!(k in m))m[k]=Math.fround(lattice(k%721-360,Math.floor(k/721)-360))
      return m[k]
    }})
    ;({ground,river,head:springHeight,passX,passDeck,reseed(n){noiseSeed=n;for(const k in terrainY)delete terrainY[k]}})`)
 for(const seed of [345,1,1777]){
   reseed(seed)
   assert.ok(head(4416)>1500)
   let y0=Infinity
   for(let x=4640;x>=-2750;x--){
     const z=river(x),bed=ground(x,z),level=head(x)
     assert.ok(level>=0&&level<=y0,'uphill flow at '+x)
     const u=Math.floor(x/96)*96,v=Math.floor(z/96)*96,fx=(x-u)/96,fz=(z-v)/96
     const A=ground(u,v),B=ground(u+96,v),C=ground(u,v+96),D=ground(u+96,v+96)
     const low=fx+fz<=1?A+(B-A)*fx+(C-A)*fz:D+(C-D)*(1-fx)+(B-D)*(1-fz)
     assert.ok(low<level,'far river blocked at '+x+' ('+low+' vs '+level+')')
     assert.ok(bed<level, 'channel blocked at '+x+' ('+bed+' m vs '+level+' m)')
     y0=level
   }
   assert.equal(y0,0)
   for(let z=-432;z<=80;z++){
     const x=passX(z,2304)
     assert.ok(passDeck(x,z)>head(x)+21,'deck too low at '+z)
     assert.ok(passDeck(x,z)>=ground(x,z)-.02,'road buried at '+z)
     if(z===-432||z===80)assert.ok(passDeck(x,z)-ground(x,z)<.6,'uneven joint at '+z)
   }
 }
})
test('High speeds never issue traffic tickets or deduct credits',()=>{
 const dispatch=runInNewContext(html.match(/<script>([^]*?)<\/script>/g)[6].slice(8,-9)+';Dispatch')
 const wallet={credits:500,rep:9,law:{fast:2.99}}
 for(let i=0;i<2000;i++)assert.equal(dispatch.traffic(wallet,.1,i<1000?71:-60,true),undefined)
 assert.deepEqual([wallet.credits,wallet.rep,wallet.law.points||0],[500,9,0])
})
test('Rock contacts work from both directions and only loose stones change wheel heights',()=>{
 const api=runInNewContext(part('  const { sin, cos','    V = (')+'stub=null;'+
  part('  function solid(','  let noiseSeed =')+`
    const colliders=new Map(),net=null,port=null
    let mode='drive'
    scatterBody(3228,100,42,1.7,1,1.4,1.1)
    scatterBody(3252,100,55,.36,.36,0,10)
    looseStone(3210,22,.67,.8,.4,.19)
    ;({stoneLift,blocked})`)
 for(const d of [-1,1]){
   assert.ok(api.blocked(3228,100.3,42+d*1.7,1,1.6))
   assert.ok(api.blocked(3252+d,100.3,55,1,1.6))
   assert.equal(api.stoneLift(3228,42+d),0)
   assert.ok(api.stoneLift(3210,22+d*.4)>0)
   assert.equal(api.stoneLift(3210,22+d*1.4),0)
 }
 assert.equal(api.stoneLift(3210,22),.19)
 assert.ok(!api.blocked(3210,100,22,1,1.6))
})
test('Giza stays dry and sunlight ramps up through the dune boundary',()=>{
 const air=runInNewContext(part('  const { sin, cos','    V = (')+'stub=null;'+
  part('  function desertAir','  function atmosphere')+';desertAir')
 assert.equal(air(3200,-1200),0)
 assert.equal(air(6630,-1400),1)
 assert.equal(air(4800,4200),0)
 assert.equal(air(8870,-9950),1)
 for(let x=4800;x<6100;x+=10){
   const d=air(x+10,-1200)-air(x,-1200)
   assert.ok(d>=0&&d<.015)
 }
})
test('Each seal pays once and only the complete set awards the chamber bonus',()=>{
 const {wallet,inspect,done}=runInNewContext(part('  const records=[','  function royalChamber')+`
  const wallet={sites:[],credits:20},storage="test",notify=()=>{},write=()=>{}
  ;({wallet,done:relicCount,inspect:i=>inspectExhibit({seal:i,id:'seal'+i,label:seals[i]})})`)
 for(const i of [1,1,0])inspect(i)
 assert.equal(wallet.credits,20)
 assert.equal(done(),0)
 for(const i of [2,0,1,2])inspect(i)
 assert.equal(wallet.credits,320)
 assert.equal(done(),1)
 assert.equal(wallet.xp,480)
})
test('The winding Giza route, stela and shrine are accessible with solid walls',()=>{
 const {hit,halls}=runInNewContext(part('  const { sin, cos','    V = (')+'stub=null;'+
   part('  function solid(','  let noiseSeed =')+
   part('  const halls=[','  const rotors=')+`
    const colliders=new Map(),mode="walk",noop=()=>{},flat=1,beacon=2,cube=3,limestone=4,ball=5,tube=6,quad=7,pine=8,
      hash=()=>.45,canvasTex=noop,Basic=function(){},batch=(...a)=>{if(!a.slice(3).every(Number.isFinite))throw Error('Invalid instance')}
    royalChamber({x:6630,z:-1480,level:490})
    ;({halls,hit:(x,z)=>!!blocked(6630+x,490.2,z-1480,.38,1.68)})`)
 assert.equal(halls.length,10)
 let px=0,pz=161
 for(const [x,z] of halls){
   const n=Math.ceil(Math.hypot(x-px,z-pz)*5)
   for(let i=0;i<n;i++){
     const X=px+(x-px)*i/n,Z=pz+(z-pz)*i/n
     if(Math.abs(X)+Math.abs(Z)<2.5)continue
     assert.ok(!hit(X,Z),'blocked at '+X+','+Z)
   }
   px=x;pz=z
 }
 assert.ok(hit(0,0)&&hit(3,110)&&hit(-3,110)&&hit(0,68))
 assert.ok(hit(-43,175)&&!hit(-43,181)&&!hit(0,-3))
 for(const [x,z] of [[-69.6,81],[65.6,-61],[-33.6,41]]){
   assert.ok(hit(x,z)&&!hit(x,z+2))
 }
})
test('Dirt tracks stay dry until rain and stop pooling when it clears',()=>{
 const sample=runInNewContext(part('  const { sin, cos','    V = (')+'stub=null;'+
   part('  const spacing = 3840;','  function reserve(')+part('  function trailX','  function trailY')+`
   const U={rain:{value:0}}
   ;(rain=>{
     U.rain.value=rain
     let pools=0,soil=0
     for(let x=3300;x<=5300;x+=5){
       const z=passZ(x,4320)
       soil+=Number(dirt(x,z)>0)
       pools+=Number(wetPatch(z,x)>.5)
     }
     return [soil,pools,dirt(3600,passZ(3600,1200))]
   })`)
 assert.deepEqual([...sample(0)],[401,0,0])
 const pools=sample(1)[1]
 assert.ok(pools>20&&pools<390)
 assert.equal(sample(0)[1],0)
})
test('Grass matches road acceleration, and climbing keeps extra torque at speed',()=>{
 const step=runInNewContext(part('  const { sin, cos','    V = (')+'stub=null;'+`
  ;((paved,incline)=>{
    const s={grade:incline,load:1,throttle:1,pedal:0},state={fuel:1,damage:0},setup=[0,0,0,0,0,1,1],
      c={max:76,acc:9},escapeTrack={},gas=1,brake=0,grounded=true,bike=false,locked=false,torque=1,grip=1,
      steerAxis=0,wet=0,mud=0,crestRoad=false,onRoad=paved,dt=.02,ford=()=>0,pos={},U={rain:{value:0}}
    let speed=28,driftAmount=0
    `+part('    const grade=s.grade, cosGrade','    // Older saves can contain')+
    part('    const sliding=!locked','    // Static brake hold')+`
    return speed
  })`)
 assert.equal(step(true,0),step(false,0))
 assert.ok(step(false,.3)>28)
})
