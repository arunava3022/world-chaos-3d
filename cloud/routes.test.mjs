import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const html=readFileSync(new URL('../flight/World-Chaos-3D (2).html',import.meta.url),'utf8')
const region=html.match(/<script>([^]*?)<\/script>/g).find(s=>s.includes('function makeRegion('))
function part(a,b){
 const start=region.indexOf(a),end=region.indexOf(b,start+1)
 assert.ok(start>=0&&end>start,a)
 return region.slice(start,end)
}
const {wonders,atlas,bridges,guard}=runInNewContext(
 part('  const { sin, cos','    V = (')+'stub=null;'+
 part('  const spacing = 3840;','  function reserve(')+
 part('  const bridges =','  let ridge;')+
 part('  function trailX','  function jungle')+
 part('  function buildRoadAtlas','  let atlas=null')+
 part('  function constrainBridge','  function carTravel')+
 'let yaw=0;({wonders,atlas:buildRoadAtlas(),bridges,guard:(x,z,y,c)=>{yaw=y;return constrainBridge(x,z,c)}})')
test('Single world with reachable scenic stops and airport connections',()=>{
 assert.doesNotMatch(html,/driveLaunch|driveBundle/)
 assert.equal(wonders.length,4)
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
