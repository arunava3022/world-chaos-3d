import {renderScale, FrameBudget} from '../src/resolution.js';
import {closestRegion,frame,regionalPack} from '../src/imagery.js';
import {stops,position,milestones} from '../src/route.js';
import {meshHeight} from '../src/forest.js';
import * as T from 'three';
import {readFileSync} from 'node:fs';
import {PbfReader} from 'pbf';
import {VectorTile} from '@mapbox/vector-tile';
import test from 'node:test';
import assert from 'node:assert/strict';

test('1080p and 4K produce the requested dimensions at 16:9, capped on smaller GPUs',()=>{
  for(const h of [1080,1440,2160]){
    const scale=renderScale(1280,720,1,'high',h);
    assert.equal(1280*scale,h*16/9);
    assert.equal(720*scale,h);
  }
  assert.equal(renderScale(3840,2160,1,'high','auto'),1);
  assert.equal(renderScale(1280,720,1,'high',2160,2048)*1280,2048);
  assert.equal(renderScale(720,1280,1,'medium',2160)*1280,3840);
});
test('Ground sampling follows both halves of a terrain cell',()=>{
  const geometry=new T.PlaneGeometry(2,2,1,1);
  [0,1,1,4].forEach((h,k)=>geometry.attributes.position.setY(k,h));
  const height=meshHeight(geometry);
  assert.equal(height(-.5,-.5),.5);
  assert.equal(height(.5,.5),2.5);
  assert.equal(height(0,0),1);
  geometry.dispose();
});
function packAt(i){
  const buf=readFileSync(new URL('../assets/regions/'+i+'.dat',import.meta.url));
  const end=buf.readUInt32LE(0)+4;
  let k=end;
  const tiles=new Map();
  for(const [key,n] of Object.entries(JSON.parse(buf.subarray(4,end)))){
    tiles.set(key,buf.subarray(k,k+n));k+=n;
  }
  assert.equal(k,buf.length);
  return tiles;
}
test('All 38 drive destinations have centered imagery, height and map data',()=>{
  assert.equal(stops.length,38);
  for(let i=0;i<stops.length;i++){
    const p=position(milestones[i]);
    const f=frame(p.lon,p.lat);
    assert.equal(closestRegion(f),i);
    const tiles=packAt(i);
    const suffix='-12-'+Math.floor(f.u*4096)+'-'+Math.floor(f.v*4096);
    for(const id of ['dem','osm'])assert.ok(tiles.has(id+suffix),stops[i][0]+' '+id);
    assert.ok(['eo','ch','us'].some(id=>tiles.has(id+suffix)),stops[i][0]);
  }
});
test('Water polygons at the Nile, Ganges, Hooghly and Amazon come from real vector tiles',()=>{
  for(const i of [4,10,12,31]){
    const p=position(milestones[i]);
    const f=frame(p.lon,p.lat);
    const data=packAt(i).get('osm-12-'+Math.floor(f.u*4096)+'-'+Math.floor(f.v*4096));
    const layer=new VectorTile(new PbfReader(data)).layers.water_polygons;
    assert.ok(Array.from({length:layer.length},(_,k)=>layer.feature(k)).some(f=>['water','river'].includes(f.properties.kind)&&f.properties.way_area>1000000));
  }
});

import {rivers,drainage,spreadCurrent} from '../src/river-view.js';
test('River views have a local vector tile including the reported collision coordinates',()=>{
  for(const [name,,lon,lat] of rivers){
    const f=frame(lon,lat);
    const pack=packAt(closestRegion(f));
    const tile=pack.get('osm-12-'+Math.floor(f.u*4096)+'-'+Math.floor(f.v*4096));
    assert.ok(tile?.length,name);
    const layers=new VectorTile(new PbfReader(tile)).layers;
    assert.ok(layers.water_polygons||layers.water_lines,name);
  }
});
test('Propagation carries current across a wide channel without flooding islands or crossing a divide',()=>{
  const p=new Uint8Array(5*4*4);
  for(let i=0;i<20;i++)if(i%5!==3&&i!==6)p[i*4+3]=255;
  p.set([250,128,255,255],0);
  const count=spreadCurrent(p,5,4);
  assert.equal(count,11);
  assert.equal(p[6*4+3],0);
  assert.equal(p[17*4],250);
  assert.equal(p[4*4+2],0);
});
test('Collision runoff flows downhill and converges, conserving contributing area',()=>{
  const {level,area,to}=drainage((x,z)=>2+Math.abs(x)*2-z*.45,33,4);
  let out=0;
  for(let i=0;i<to.length;i++){
    if(to[i]<0)out+=area[i];
    else{
      assert.ok(level[to[i]]<level[i]);
      assert.ok(area[to[i]]>area[i]);
    }
  }
  assert.ok(Math.abs(out-33*33*.125**2)<.0001);
  assert.ok(Math.max(...area)>2);
});
test('The compact file can fall back without requesting a missing pack',async t=>{
  globalThis.window={localAssets:{}};
  t.after(()=>delete globalThis.window);
  assert.equal((await regionalPack(frame(18.41,-33.94))).size,0);
});

import {smoothWater} from '../src/river-view.js';
test('River elevation smoothing leaves dry islands and shore heights alone',()=>{
  const h=new Float32Array(25).fill(.6),mask=new Uint8Array(25);
  for(let i=6;i<=8;i++){mask[i]=1;h[i]=.1;}
  h[7]=.22;
  smoothWater({getY:i=>h[i],setY:(i,y)=>h[i]=y},mask);
  assert.ok(h[7]<.17&&h[6]>.1);
  assert.ok(Math.abs(h[12]-.6)<1e-6);
});

test('Auto starts at the screen size and responds to sustained frame pressure only',()=>{
  const auto = new FrameBudget();
  assert.equal(renderScale(960,540,1,'high','auto'),1);
  auto.sample(.6);
  for(let i=0;i<12;i++)auto.sample(.016);
  assert.equal(auto.factor,1);
  for(let i=0;i<10;i++)auto.sample(.048);
  assert.equal(auto.factor,.75);
  assert.equal(renderScale(960,540,1,'medium','auto',8192,auto.factor),.75);
  for(let i=0;i<80;i++)auto.sample(.065);
  assert.equal(auto.factor,.5);
  for(const target of [1080,1440,2160]){
    assert.equal(renderScale(960,540,1,'medium',target,8192,auto.factor)*540,target);
  }
  for(let i=0;i<800;i++)auto.sample(.016);
  assert.equal(auto.factor,1);
});
