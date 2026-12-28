import {renderScale} from '../src/resolution.js';
import {closestRegion,frame,onlineRegions,regionalPack} from '../src/imagery.js';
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
test('Each destination uses its centered offline data or the online-only fallback',async t=>{
  globalThis.window={localAssets:{}};
  t.after(()=>delete globalThis.window);
  assert.equal(stops.length-onlineRegions.length,34);
  for(let i=0;i<stops.length;i++){
    const p=position(milestones[i]);
    const f=frame(p.lon,p.lat);
    assert.equal(closestRegion(f),i);
    if(onlineRegions.includes(i)){
      const local=await regionalPack(f);
      assert.equal(local.size,0);
      continue;
    }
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
