import { frame, regionalPack, mosaic, sheetFor } from './imagery.js';
import { rivers, requestedRiver, riverId } from './river-view.js';
import { waterLayer } from './landscape.js';

// A separate, CPU-backed canvas survives loss of the WebGL drawing buffer.
// It uses the real map tiles and the same geographic bounds as the 3D view.
export function recovery(){
  const root=document.getElementById('mapBackup'), select=document.getElementById('backupPlaces');
  const canvas=document.getElementById('backupSurface'),status=document.getElementById('backupStatus');
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  let source,controller,current,ox=0,oy=0,scale=1,drag,reason;
  let initial=requestedRiver()||rivers[0];
  const world=new Image();
  const reset=()=>{scale=1;ox=oy=0;};
  function draw(){
    if(root.hidden||!current)return;
    const w=canvas.width=innerWidth,h=canvas.height=innerHeight;
    ctx.fillStyle='#102f47';ctx.fillRect(0,0,w,h);
    if(!source){
      if(world.naturalWidth){
        const size=Math.max(w,h*2);
        ctx.drawImage(world,(w-size)/2,(h-size/2)/2,size,size/2);
        const x=w/2+current.lon*size/360,y=h/2-current.lat*size/360;
        ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);
        ctx.fillStyle='#a4eed2';ctx.fill();ctx.strokeStyle='#0a2537';ctx.lineWidth=2;ctx.stroke();
      }
      return;
    }
    const unit=Math.max(w,h)/source.span*scale;
    const cx=w*.5+ox,cy=h*.5+oy;
    for(const layer of source.layers){
      if(!layer)continue;
      const {x,y,z}=layer.bounds;
      ctx.drawImage(layer.image,cx+x*unit,cy+y*unit,z*unit,z*unit);
    }
  }
  world.onload=draw;
  function fitZoom(factor){scale=Math.min(6,Math.max(.65,scale*factor));draw();}
  canvas.onwheel=e=>{e.preventDefault();fitZoom(e.deltaY<0?1.2:1/1.2);};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX-ox,e.clientY-oy];};
  canvas.onpointermove=e=>{
    if(!drag)return;
    const bound=Math.max(innerWidth,innerHeight)*scale*.47;
    ox=Math.max(-bound,Math.min(bound,e.clientX-drag[0]));
    oy=Math.max(-bound,Math.min(bound,e.clientY-drag[1]));draw();
  };
  canvas.onlostpointercapture=()=>drag=null;
  document.getElementById('backupIn').onclick=()=>fitZoom(1.4);
  document.getElementById('backupOut').onclick=()=>fitZoom(1/1.4);
  document.getElementById('retry3D').onclick=()=>{
    const url=new URL(location.href);
    url.searchParams.delete('map');
    url.searchParams.set('safe','1');
    if(rivers.includes(initial))url.searchParams.set('river',riverId(initial));
    if(location.href===url.href)location.reload();else location.assign(url.href);
  };
  window.addEventListener('resize',draw);
  function hide(){
    controller?.abort();source=null;current=null;
    root.hidden=true;document.body.classList.remove('mapOnly');
    canvas.width=canvas.height=1;
  }
  async function load(t){
    controller?.abort();
    controller=new AbortController();
    const signal=controller.signal;
    initial=t;source=null;reset();
    const f=current=frame(t[2],t[3]);
    status.textContent='Loading satellite map…';
    draw();
    try{
      const pack=await regionalPack(f);
      if(signal.aborted)return;
      const kind=sheetFor(f);
      const zoom=pack.has([kind,13,Math.floor(f.u*8192),Math.floor(f.v*8192)].join('-'))?13:12;
      const base=await mosaic(f,pack,kind,zoom,4,signal,true);
      if(signal.aborted)return;
      if(!base){status.textContent='World view · Choose a river for local imagery';return;}
      source={span:Math.min(base.bounds.z*.68,13),layers:[{image:base.texture.image,bounds:base.bounds}]};
      status.textContent=reason;draw();
      const hydro=await waterLayer(f,signal,pack,false,512,true);
      if(!hydro||signal.aborted)return;
      const mask=hydro.map.image;
      const brush=mask.getContext('2d');
      brush.globalCompositeOperation='source-in';brush.fillStyle='#166981ae';
      brush.fillRect(0,0,mask.width,mask.height);
      source.layers.push({image:mask,bounds:hydro.bounds});draw();
    }catch{if(!signal.aborted)status.textContent='Map unavailable · Choose another region';}
  }
  function show(message,site){
    if(!root.hidden)return;
    reason=message;
    document.getElementById('loading').hidden=true;
    document.querySelectorAll('dialog[open]').forEach(d=>d.close());
    document.body.classList.add('mapOnly');
    root.hidden=false;
    if(!world.src)world.src=window.localAssets?.['terrain.webp']||'assets/terrain.webp';
    let t=initial;
    if(site?.f){
      const [lon,lat]=site.f.coords(site.x||0,site.z||0);
      t=[site.site?.type||'Current area',0,lon,lat];
    }
    const entries=rivers.includes(t)?rivers:[t,...rivers];
    select.replaceChildren(...entries.map(([name],i)=>new Option(name,i)));
    select.value=entries.indexOf(t);
    select.onchange=()=>load(entries[+select.value]);
    load(t);
  }
  return {show,hide,get active(){return !root.hidden;}};
}
