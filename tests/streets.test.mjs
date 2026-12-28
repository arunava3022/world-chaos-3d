import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {stops} from '../src/route.js';
import {frame} from '../src/imagery.js';
import {streetStops} from '../src/street-stops.js';
import {decodeBlock,streetIndex,moveCar} from '../src/street-map.js';

function network(i){
  const f=frame(...stops[i].slice(1));
  const b=readFileSync(new URL('../assets/streets/'+i+'.dat',import.meta.url));
  const end=b.readUInt32LE(0)+4,blocks=[];
  let off=end;
  for(const [k,s] of Object.entries(JSON.parse(b.subarray(4,end)))){
    const [zoom,tx,ty]=k.split('/').map(Number);
    assert.equal(zoom,14);
    blocks.push(decodeBlock(f,tx,ty,gunzipSync(b.subarray(off,off+s))));
    off+=s;
  }
  assert.equal(off,b.length);
  return streetIndex(blocks);
}

test('Every street pack has a mapped drivable spawn',()=>{
  assert.equal(streetStops.length,33);
  for(const i of streetStops){
    const graph=network(i),p=graph.spawn();
    assert.ok(p,stops[i][0]);
    assert.ok(graph.nearest(p.x,p.z).d<p.road.width/2);
    moveCar(p,graph,{gas:1,brake:0,turn:0},.2);
    assert.ok(!p.blocked,stops[i][0]);
  }
});
test('Manual steering can take a right turn, stop at the curb and reverse',()=>{
  const roads=[
    {a:{x:0,z:50},b:{x:0,z:-50},len:100,dx:0,dz:-1,width:8},
    {a:{x:0,z:0},b:{x:60,z:0},len:60,dx:1,dz:0,width:6}
  ];
  const graph=streetIndex([{roads}]);
  const car={x:0,z:7,yaw:0,speed:5,steer:0};
  const step=(gas,brake,turn)=>moveCar(car,graph,{gas,brake,turn},.02);
  for(let j=0;j<100&&car.yaw<1.47;j++)step(+(car.speed<5),0,1);
  for(let j=0;j<75;j++)step(1,0,0);
  assert.equal(car.road,roads[1]);
  assert.ok(car.x>12);
  for(let j=0;j<250;j++)step(1,0,0);
  assert.ok(car.blocked&&car.x<64);
  const x=car.x;
  for(let j=0;j<35;j++)step(0,1,0);
  assert.ok(car.x<x&&car.speed<0);
});
