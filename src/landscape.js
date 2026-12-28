import * as T from 'three';
import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';
import { retrieve, mosaic } from './imagery.js';
import { materialMaps,precipitation } from './atmosphere.js';
import { smoothWater, spreadCurrent, collisionChannels } from './river-view.js';
import { woodland } from './forest.js';
import { Survey } from './survey.js';

// Represent water independently from the switchable cartographic overlay.
// R/G encode the mapped tangent, B distinguishes moving water from standing
// water. Preserve islands by filling all rings of a feature together.
function paintWater(tile,ctx,i,j,side,forest){
  const land=tile.layers.land;
  if(land && forest){
    forest.save();
    const q=forest.canvas.width/3;
    forest.translate(q*i,q*j);
    forest.beginPath();forest.rect(0,0,q,q);forest.clip();
    forest.scale(q/land.extent,q/land.extent);
    for(let k=0;k<land.length;k++){
      const feat=land.feature(k);
      if(!['forest','wood'].includes(feat.properties.kind))continue;
      forest.beginPath();
      for(const line of feat.loadGeometry()){
        line.forEach(({x,y},n)=>n?forest.lineTo(x,y):forest.moveTo(x,y));
        forest.closePath();
      }
      forest.fill('evenodd');
    }
    forest.restore();
  }
  ctx.save();
  ctx.translate(i*side,j*side);
  ctx.beginPath();
  ctx.rect(0,0,side,side);
  ctx.clip();
  for(const name of ['ocean','water_polygons','water_lines']){
    const layer=tile.layers[name];
    if(!layer)continue;
    const scale=side/layer.extent;
    for(let k=0;k<layer.length;k++){
      const feature=layer.feature(k);
      const p=feature.properties;
      if(p.kind==='glacier'||p.kind==='ice_shelf'||p.tunnel===true||p.tunnel==='yes'||p.kind==='ditch'||p.kind==='drain')continue;
      const lines=feature.loadGeometry();
      if(name!=='water_lines'){
        ctx.fillStyle='rgb(128,128,0)';
        ctx.beginPath();
        for(const line of lines){
          line.forEach(({x,y},n)=>n?ctx.lineTo(x*scale,y*scale):ctx.moveTo(x*scale,y*scale));
          ctx.closePath();
        }
        ctx.fill('evenodd');
      }else{
        ctx.lineWidth=p.kind==='river'?2.5:p.kind==='canal'?1.35:.85;
        ctx.lineCap='round';
        for(const line of lines)for(let n=1;n<line.length;n++){
          const a=line[n-1],b=line[n],dx=b.x-a.x,dy=b.y-a.y;
          const len=Math.hypot(dx,dy)||1;
          ctx.strokeStyle='rgb('+Math.round(128+124*dx/len)+','+Math.round(128+124*dy/len)+',255)';
          ctx.beginPath();ctx.moveTo(a.x*scale,a.y*scale);ctx.lineTo(b.x*scale,b.y*scale);ctx.stroke();
        }
      }
    }
  }
  ctx.restore();
}

export async function waterLayer(f,signal,pack,trees,side=768,localOnly=false){
  const zoom=12,n=2**zoom;
  const left=Math.floor(f.u*n)-1,top=Math.floor(f.v*n)-1;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=side*3;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const cover=document.createElement('canvas');
  cover.width=cover.height=1536;
  const forest=trees?cover.getContext('2d',{willReadFrequently:true}):null;
  let count=0;
  await Promise.all(Array.from({length:9},async(_,k)=>{
    const i=k%3,j=Math.floor(k/3),y=top+j;
    if(y<0||y>=n)return;
    const path=[zoom,(left+i+n)%n,y].join('/');
    try{
      const saved=pack?.get("osm-"+path.replaceAll("/","-"));
      if(localOnly&&!saved)return;
      const blob=saved||await retrieve('osm-'+path,'https://tiles.versatiles.org/tiles/osm-vector/'+path,signal);
      const data=new Uint8Array(await blob.arrayBuffer());
      if(signal.aborted)return;
      paintWater(new VectorTile(new PbfReader(data)),ctx,i,j,side,forest);
      count++;
    }catch{ /* Keep the satellite pixels wherever the vector source is unavailable. */ }
  }));
  if(signal.aborted||!count)return;
  let water;
  if(!localOnly){
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    spreadCurrent(pixels.data,canvas.width,canvas.height);
    ctx.putImageData(pixels,0,0);
    water=new Uint8Array(canvas.width*canvas.height);
    for(let i=0;i<water.length;i++)water[i]=pixels.data[i*4+3]>164?1:0;
  }
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;map.anisotropy=2;
  return {map,water,cover:trees?cover:null,bounds:new T.Vector3(...f.offset(left/n,top/n),3*f.span/n)};
}

const dry=new T.DataTexture(new Uint8Array(4),1,1);
dry.needsUpdate=true;

export class Landscape extends Survey {
  constructor(geo,renderer,status){
    super(geo,renderer,status);
    Object.assign(this.u,{
      wind:{value:new T.Vector2()},
      waterways:{value:dry},waterRect:{value:new T.Vector3(0,0,1)},
      earthMap:{value:geo.planet.meshes[0].material.uniforms.daylight.value},
      originMap:{value:new T.Vector3()},winter:{value:0},snowLine:{value:3.1},
      reliefShadow:{value:dry},shadeRect:{value:new T.Vector3(0,0,1)}
    });
    this.particles=precipitation(this);
    this.status=(msg,busy,failed)=>{
      if(failed){this.loaded=true;this.coarse=true;this.rebuild=true;}
      status(failed?'Regional imagery unavailable · Global relief':msg,busy,false);
    };
  }
  removeTrees(){
    if(!this.trees)return;
    this.trees.removeFromParent();
    this.trees.geometry.dispose();
    this.trees.material.dispose();
    this.trees=null;
  }
  plantTrees(){
    this.removeTrees();
    if(this.cover&&!this.rebuild){
      this.trees=woodland(this,this.cover,this.u.waterways.value.image,this.u.waterRect.value);
    }
  }
  releaseWater(){
    for(const key of ['waterways','reliefShadow']){
      if(this.u[key].value!==dry)this.u[key].value.dispose();
      this.u[key].value=dry;
    }
  }
  close(){
    this.removeTrees();
    clearTimeout(this.shadowJob);
    this.cover=null;
    this.waterPixels=null;
    this.pack=null;
    this.releaseWater();
    super.close();
  }
  async begin(site,quality,custom=null){
    if(!this.u.daySky)Object.assign(this.u,materialMaps(this.highway));
    this.coarse=false;
    const loading=super.begin(site,quality,custom);
    const token=this.serial,signal=this.abort.signal;
    const {u,v,span,lat}=this.f;
    this.u.originMap.value.set(u,v,span);
    this.u.snowLine.value=Math.max(.25,5.25-4.95*Math.pow(Math.abs(lat)/86,1.53));
    if(!this.highway){
      // Display the bundled global relief even when a tile request stalls.
      this.coarse=true;
      this.status('Loading regional detail…',false);
    }
    const timeout=setTimeout(()=>{
      if(token!==this.serial||this.loaded)return;
      this.loaded=true;this.coarse=true;this.rebuild=true;
      this.status('Showing global relief · Loading local detail',false);
    },2900);
    try{await loading;}finally{clearTimeout(timeout);}
    if(token!==this.serial)return;
    if(this.u.middle.value.image?.width>1||this.u.wide.value.image?.width>1){
      this.coarse=false;
      this.status(this.border?'Simulated terrain and drainage':'',false);
    }else if(this.coarse){
      this.status(this.border?'Simulated terrain and drainage':'Global relief · Local imagery unavailable',false);
    }
    if(this.coarse||this.border)return;
    waterLayer(this.f,signal,this.pack,this.highway&&quality!=="low",quality==='low'?320:quality==='medium'?512:768).then(layer=>{
      if(!layer)return;
      if(this.serial!==token){layer.map.dispose();return;}
      this.u.waterways.value=layer.map;
      this.u.waterRect.value.copy(layer.bounds);
      this.cover=layer.cover;
      this.waterPixels=layer.water;
      if(!this.rebuild){
        if(this.levelRivers()){
          this.surface.geometry.computeVertexNormals();
          this.surface.geometry.computeBoundingSphere();
        }
        this.plantTrees();
      }
    });
    if(!this.u.urban.value && !this.terrain.precise && navigator.onLine!==false){
      mosaic(this.f,new Map(),'dem',13,4,signal).then(detail=>{
        if(detail&&this.serial===token){
          this.terrain.precise=detail;
          this.rebuild=true;
        }
      });
    }
  }
  height(x,z){
    if(this.coarse&&!this.terrain.local&&!this.terrain.base){
      const {u,v,span}=this.f;
      const a=(u+x/span)*2048-.5;
      const b=Math.min(1022,Math.max(0,1024*(.5-Math.atan(Math.sinh(Math.PI*(1-2*(v+z/span))))/Math.PI)-.5));
      const ix=Math.floor(a),iy=Math.floor(b),t=a-ix;
      const px=this.geo.pixels;
      const row=j=>px[(j*2048+(ix&2047))*4]*(1-t)+px[(j*2048+((ix+1)&2047))*4]*t;
      const h=(row(iy)*(1-b+iy)+row(iy+1)*(b-iy))*6.5/255;
      return h+(this.border?.lift(x,z)||0);
    }
    const base=super.height(x,z);
    const detail=this.terrain.precise?.(x,z,base)??base;
    return this.terrain.summit?.(x,z,detail)??detail;
  }
  levelRivers(){
    if(!this.waterPixels||this.u.urban.value)return;
    const g=this.surface.geometry,pos=g.attributes.position;
    const rect=this.u.waterRect.value;
    const w=Math.sqrt(this.waterPixels.length),scale=w/rect.z;
    const mask=new Uint8Array(pos.count);
    for(let i=0;i<pos.count;i++){
      const x=Math.floor((pos.getX(i)-rect.x)*scale);
      const z=Math.floor((pos.getZ(i)-rect.y)*scale);
      if(x>=0&&x<w&&z>=0&&z<w)mask[i]=this.waterPixels[z*w+x];
    }
    smoothWater(pos,mask);
    pos.needsUpdate=true;
    return true;
  }
  displace(){
    super.displace();
    clearTimeout(this.shadowJob);
    this.plantTrees();
    if(this.border){
      const span=Math.min(25,this.f.span/1260);
      const canvas=collisionChannels((x,z)=>this.height(x,z),span,this.quality==='low'?1024:1536);
      if(this.u.waterways.value!==dry)this.u.waterways.value.dispose();
      const tex=new T.CanvasTexture(canvas);
      tex.flipY=false;tex.anisotropy=4;
      this.u.waterways.value=tex;
      this.u.waterRect.value.set(-span/2,-span/2,span);
    }
    if(this.u.urban.value||this.coarse)return;
    // Conservative horizon shadow sampled along the actual light vector.
    // Bake once per elevation revision, independent of the display frame rate.
    const n=this.quality==='high'?224:128;
    const span=Math.min(this.f.span/1100,20),pixels=new Uint8Array(n*n*4);
    const step=span/n;
    // Yield between small groups of scanlines. A new region, DEM update
    // or exit cancels the previous job before it can publish stale shading.
    let j=0;
    const bake=()=>{
      const until=performance.now()+5;
      for(;j<n;j++){
        if(performance.now()>until){
          this.shadowJob=setTimeout(bake,0);
          return;
        }
        for(let i=0;i<n;i++){
          const x=(i+.5-n/2)*step,z=(j+.5-n/2)*step;
          const y=this.height(x,z);
          let shade=0;
          for(let d=.6*step;d<4.1&&shade<1;d*=1.52){
            const delta=this.height(x-.72*d,z+.41*d)-y-d;
            shade=Math.max(shade,delta/(.012+d*.09));
          }
          pixels[(j*n+i)*4]=Math.min(1,shade)*255;
        }
      }
      if(this.u.reliefShadow.value!==dry)this.u.reliefShadow.value.dispose();
      const tex=new T.DataTexture(pixels,n,n);
      tex.magFilter=tex.minFilter=T.LinearFilter;
      tex.needsUpdate=true;
      this.u.reliefShadow.value=tex;
      this.u.shadeRect.value.set(-span*.5,-span*.5,span);
    };
    this.shadowJob=setTimeout(bake,0);
  }
}
