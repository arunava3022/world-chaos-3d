import * as T from 'three';
import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';
import { retrieve, mosaic } from './imagery.js';
import { Survey } from './survey.js';

// Represent water independently from the switchable cartographic overlay.
// R/G encode the mapped tangent, B distinguishes moving water from standing
// water. Preserve islands by filling all rings of a feature together.
function paintWater(tile,ctx,i,j,side){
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
      if(p.tunnel||p.kind==='ditch'||p.kind==='drain')continue;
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
        ctx.lineWidth=p.kind==='river'?3:p.kind==='canal'?1.7:1.05;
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

async function rivers(f,signal){
  const zoom=12,n=2**zoom,side=640;
  const left=Math.floor(f.u*n)-1,top=Math.floor(f.v*n)-1;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=side*3;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  let count=0;
  await Promise.all(Array.from({length:9},async(_,k)=>{
    const i=k%3,j=Math.floor(k/3),y=top+j;
    if(y<0||y>=n)return;
    const path=[zoom,(left+i+n)%n,y].join('/');
    try{
      const blob=await retrieve('osm-'+path,'https://tiles.versatiles.org/tiles/osm-vector/'+path,signal);
      const data=new Uint8Array(await blob.arrayBuffer());
      if(signal.aborted)return;
      paintWater(new VectorTile(new PbfReader(data)),ctx,i,j,side);
      count++;
    }catch{ /* Keep the satellite pixels wherever the vector source is unavailable. */ }
  }));
  if(signal.aborted||!count)return;
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;map.anisotropy=2;
  return {map,bounds:new T.Vector3(...f.offset(left/n,top/n),3*f.span/n)};
}

const dry=new T.DataTexture(new Uint8Array(4),1,1);
dry.needsUpdate=true;

export class Landscape extends Survey {
  constructor(geo,renderer,status){
    super(geo,renderer,status);
    Object.assign(this.u,{
      waterways:{value:dry},waterRect:{value:new T.Vector3(0,0,1)},
      earthMap:{value:geo.planet.meshes[0].material.uniforms.daylight.value},
      originMap:{value:new T.Vector3()},winter:{value:0},snowLine:{value:3.1},
      reliefShadow:{value:dry},shadeRect:{value:new T.Vector3(0,0,1)}
    });
    this.status=(msg,busy,failed)=>{
      if(failed){this.loaded=true;this.coarse=true;this.rebuild=true;}
      status(failed?'Regional imagery unavailable · Global relief':msg,busy,false);
    };
  }
  releaseWater(){
    for(const key of ['waterways','reliefShadow']){
      if(this.u[key].value!==dry)this.u[key].value.dispose();
      this.u[key].value=dry;
    }
  }
  close(){
    this.releaseWater();
    super.close();
  }
  async begin(site,quality,custom=null){
    this.coarse=false;
    const loading=super.begin(site,quality,custom);
    const token=this.serial,signal=this.abort.signal;
    const {u,v,span,lat}=this.f;
    this.u.originMap.value.set(u,v,span);
    this.u.snowLine.value=Math.max(.25,5.25-4.95*Math.pow(Math.abs(lat)/86,1.53));
    const timeout=setTimeout(()=>{
      if(token!==this.serial||this.loaded)return;
      this.loaded=true;this.coarse=true;this.rebuild=true;
      this.status('Showing global relief · Loading local detail',false);
    },2900);
    try{await loading;}finally{clearTimeout(timeout);}
    if(token!==this.serial)return;
    if(this.u.middle.value.image?.width>1||this.u.wide.value.image?.width>1){
      this.coarse=false;this.status('',false);
    }
    if(this.coarse||this.border||navigator.onLine===false)return;
    rivers(this.f,signal).then(layer=>{
      if(!layer)return;
      if(this.serial!==token){layer.map.dispose();return;}
      this.u.waterways.value=layer.map;
      this.u.waterRect.value.copy(layer.bounds);
    });
    if(!this.u.urban.value && !this.highway){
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
    return this.terrain.precise?.(x,z,base)??base;
  }
  displace(){
    super.displace();
    if(this.u.urban.value||this.coarse)return;
    // Conservative horizon shadow sampled along the actual light vector.
    // Bake once per elevation revision, independent of the display frame rate.
    const n=this.quality==='high'?256:144;
    const span=Math.min(this.f.span/1100,20),pixels=new Uint8Array(n*n*4);
    const step=span/n;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x=(i+.5-n/2)*step,z=(j+.5-n/2)*step;
      const y=this.height(x,z);
      let shade=0;
      for(let d=.6*step;d<4.1&&shade<1;d*=1.52){
        const delta=this.height(x-.72*d,z+.41*d)-y-d;
        shade=Math.max(shade,delta/(.012+d*.09));
      }
      pixels[(j*n+i)*4]=Math.min(1,shade)*255;
    }
    if(this.u.reliefShadow.value!==dry)this.u.reliefShadow.value.dispose();
    const tex=new T.DataTexture(pixels,n,n);
    tex.magFilter=tex.minFilter=T.LinearFilter;
    tex.needsUpdate=true;
    this.u.reliefShadow.value=tex;
    this.u.shadeRect.value.set(-span*.5,-span*.5,span);
  }
}
