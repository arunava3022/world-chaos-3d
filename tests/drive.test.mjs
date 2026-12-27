import test from 'node:test';
import assert from 'node:assert/strict';
import { stops, milestones, circumference, distance, position, grade, project } from '../src/route.js';
import { frame } from '../src/imagery.js';

test('World drive loops in both directions without a gap at the start',()=>{
  assert.ok(circumference>80000 && circumference<110000);
  assert.deepEqual(position(circumference),position(0));
  for(const boundary of [...milestones,circumference]){
    const a=position(boundary-.001),b=position(boundary+.001);
    assert.ok(distance([a.lon,a.lat],[b.lon,b.lat])<.0025);
  }
});
test('Each stop is selectable and close to its geographic waypoint',()=>{
  assert.equal(stops.length,38);
  for(const [i,[name,x,y]] of stops.entries()){
    const p=position(milestones[i]);
    assert.equal(p.leg,i);
    assert.ok(distance([x,y],[p.lon,p.lat])<.05,name);
  }
});
test('Crossing the date line stays local in either direction',()=>{
  for(const sign of [-1,1]){
    const f=frame(sign*179.999,50);
    const [x,z]=project(f,{lon:-sign*179.999,lat:50});
    assert.ok(Math.abs(x)<.15 && Math.abs(z)<1e-7);
  }
});
test('Road grade is limited and the deck clears simulated peaks and sea',()=>{
  const ground=Array.from({length:800},(_,i)=>i<100?0:1.5+Math.cos(i/7));
  const road=grade(ground,.008);
  road.forEach((y,i)=>{
    assert.ok(y>=.02 && y>=ground[i]+.006);
    if(i)assert.ok(Math.abs(y-road[i-1])<=.008*.095+1e-9);
  });
});
