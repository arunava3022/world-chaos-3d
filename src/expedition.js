import { Landscape } from './landscape.js';
import { viaduct, stretch } from './viaduct.js';
import { wrap, stops, milestones, position, circumference } from './route.js';

const byId=id=>document.getElementById(id);
const limit=(v,a,b)=>Math.max(a,Math.min(v,b));
const ease=(a,b,dt)=>a+(b-a)*(1-Math.exp(-dt*5));
const pretty=v=>Math.round(v).toLocaleString('en-US');
const pointText=p=>Math.abs(p.lat).toFixed(3)+'°'+(p.lat>=0?'N':'S')+'  '+Math.abs(p.lon).toFixed(3)+'°'+(p.lon>=0?'E':'W');

function weatherSystem(){
  const canvas=byId('flakes'),ctx=canvas.getContext('2d');
  const select=byId('climate'),report=byId('forecast');
  const particles=Array.from({length:1100},()=>[Math.random(),Math.random(),Math.random()]);
  let last='',controller,conditions,clock=0;
  async function weather(p,key){
    controller?.abort();
    controller=new AbortController();
    last=key;conditions=null;report.textContent='Getting weather…';
    try{
      const url='https://api.open-meteo.com/v1/forecast?latitude='+p.lat.toFixed(3)+'&longitude='+p.lon.toFixed(3)+
        '&current=temperature_2m,snowfall,rain,snow_depth,wind_speed_10m,wind_direction_10m,cloud_cover';
      const response=await fetch(url,{signal:controller.signal});
      if(!response.ok)throw Error('Weather unavailable');
      const body=await response.json();
      if(last!==key)return;
      const c=body.current;
      if(!Number.isFinite(c?.temperature_2m))throw Error('Missing temperature');
      conditions={...c,elevation:body.elevation};
      report.textContent=Math.round(c.temperature_2m)+' °C · '+Math.round(c.wind_speed_10m||0)+' km/h · Open-Meteo';
    }catch{if(key===last)report.textContent='Weather unavailable · Using imagery';}
  }
  select.onchange=()=>{
    conditions=null;last='';controller?.abort();
    report.textContent=select.value==='winter'?'Simulated snowstorm':'';
    select.blur();
  };
  function clear(){canvas.hidden=true;}
  function update(scene,p,dt){
    const live=select.value==='now',storm=select.value==='winter';
    const key=Math.round(p.lat*8)+'/'+Math.round(p.lon*8)+'/'+Math.floor(Date.now()/900000);
    if(live&&last!==key)weather(p,key);
    const c=live?conditions:null;
    const falling=storm||c?.snowfall>0;
    const rain=!falling&&c?.rain>0;
    const winter=storm?1:c?limit((c.snow_depth||0)*5+(falling?.6:0),0,1):0;
    const baseline=Math.max(.25,5.25-4.95*Math.pow(Math.abs(p.lat)/86,1.53));
    scene.u.snowLine.value=storm?-.4:c?(c.elevation||0)/1000+c.temperature_2m/6.5:baseline;
    scene.u.winter.value=ease(scene.u.winter.value,winter,dt);
    if(c)scene.u.clouds.value=limit((c.cloud_cover||0)/85,0,1);
    if(falling)scene.u.clouds.value=1;
    if((!falling&&!rain)||scene.panorama){clear();return;}
    canvas.hidden=false;
    const w=innerWidth,h=innerHeight;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    ctx.clearRect(0,0,w,h);
    clock+=dt;
    const wind=c?Math.sin((c.wind_direction_10m||0)*Math.PI/180)*-(c.wind_speed_10m||0)*4:52;
    const fog=ctx.createLinearGradient(0,0,0,h);
    fog.addColorStop(0,'rgba(192,211,228,.46)');
    fog.addColorStop(.56,'rgba(177,201,223,.16)');
    fog.addColorStop(1,'rgba(130,164,193,.06)');
    ctx.fillStyle=fog;ctx.fillRect(0,0,w,h);
    const amount=Math.min(particles.length,Math.round(w*h/1050));
    for(let i=0;i<amount;i++){
      const v=particles[i],scale=.2+v[2]*v[2];
      v[0]=wrap(v[0]+(wind+28*Math.sin(clock*1.2+i))*scale*dt/w,1);
      v[1]=wrap(v[1]+(rain?970:127)*scale*dt/h,1);
      ctx.fillStyle='rgba(244,250,255,'+(.15+scale*(rain?.17:.5))+')';
      const x=v[0]*w,y=v[1]*h;
      if(rain)ctx.fillRect(x,y,.9,scale*15);
      else{ctx.beginPath();ctx.arc(x,y,scale*2.15,0,Math.PI*2);ctx.fill();}
    }
  }
  return {clear,update};
}

// One active terrain window, one prefetch. Distance stays global while the
// camera and the road are reprojected together at each window boundary.
export function expedition(air,geo,renderer,settings,launch){
  const weather=weatherSystem(),root=byId('survey'),hud=byId('driver');
  const selector=byId('leg'),slider=byId('odometer'),pad=byId('windshield');
  const keys=new Set();
  let active=false,paused=false,speed=90,target=90,side=1.9,desired=1.9;
  let distance=0,now=null,next=null,camera=0,look=0,pitch=0,hold,refresh=0;
  const cameras=['Driver','Chase','Scenic'];
  stops.forEach(([name],i)=>selector.add(new Option(name,i)));
  slider.max=Math.floor(circumference*100);
  function free(chunk){
    if(!chunk)return;
    const map=chunk.map;
    chunk.road?.dispose();map.close();
    map.surface.geometry.dispose();map.surface.material.dispose();
    for(const mesh of map.group.children)if(mesh!==map.surface){
      mesh.geometry?.dispose();mesh.material?.dispose();
    }
  }
  function load(km){
    const p=position(km);
    const map=new Landscape(geo,renderer,()=>{});
    map.highway=true;
    const chunk={map,km,road:null};
    // Drive on the geographic Earth. The editor's synthetic contacts remain
    // in Simulation. No urban extrusions obstruct the fictional carriageway.
    map.begin({ids:[],original:[p.lon,p.lat],type:'World drive'},settings.quality==='low'?'low':'medium')
      .catch(()=>{if(map.active)map.status('',false,true);});
    return chunk;
  }
  function jump(km){
    free(now);free(next);next=null;
    look=pitch=0;distance=km;
    now=load(km);
    byId('roadLoad').hidden=false;
    refresh=0;
    selector.value=position(km+.001).leg;
    slider.value=Math.round(wrap(distance,circumference)*100);
  }
  function setPause(v){
    paused=v;
    byId('halt').textContent=paused?'Resume':'Pause';
  }
  function start(){
    active=true;
    root.classList.add('driving');
    hud.hidden=false;
    setPause(false);
    keys.clear();
    jump(distance);
  }
  function exit(visit){
    if(!active)return;
    const p=position(distance);
    active=false;keys.clear();free(now);free(next);now=next=null;
    weather.clear();hud.hidden=true;root.classList.remove('driving');
    if(visit)launch({...geo.fromOriginal(p),original:[p.lon,p.lat]});
  }
  byId('worldDrive').onclick=start;
  byId('leaveDrive').onclick=()=>exit(false);
  byId('exploreDrive').onclick=()=>exit(true);
  selector.onchange=()=>{jump(milestones[+selector.value]);selector.blur();};
  slider.onchange=()=>{jump(+slider.value/100);slider.blur();};
  byId('skipDrive').onclick=()=>jump(milestones[(position(distance+.001).leg+1)%stops.length]);
  byId('halt').onclick=()=>setPause(!paused);
  function changeCamera(){
    camera=(camera+1)%3;
    byId('viewDrive').textContent=cameras[camera];
    look=pitch=0;
  }
  byId('viewDrive').onclick=changeCamera;
  byId('pace').onchange=e=>{target=+e.target.value;e.target.blur();};
  pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);hold={x:e.clientX,y:e.clientY};};
  pad.onpointermove=e=>{
    if(!hold)return;
    look=limit(look+(e.clientX-hold.x)*.006,-1.5,1.5);
    pitch=limit(pitch+(e.clientY-hold.y)*.004,-.5,.75);
    hold={x:e.clientX,y:e.clientY};
  };
  pad.onlostpointercapture=()=>{hold=null;};
  for(const [id,code] of [['veerLeft','KeyA'],['veerRight','KeyD']]){
    const b=byId(id);
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(code);};
    b.onlostpointercapture=()=>keys.delete(code);
  }
  window.addEventListener('keydown',e=>{
    if(!active)return;
    e.stopImmediatePropagation();
    if(e.code==='Escape'){exit(false);return;}
    if(['SELECT','INPUT'].includes(e.target?.tagName))return;
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyA','KeyD','KeyW','KeyS','Space','KeyC'].includes(e.code))return;
    e.preventDefault();
    if(e.code==='Space'&&!e.repeat)setPause(!paused);
    if(e.code==='KeyC'&&!e.repeat)changeCamera();
    keys.add(e.code);
  },true);
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',()=>keys.clear());
  function prepare(chunk){
    const map=chunk.map;
    if(!map.loaded)return false;
    if(!chunk.road||map.rebuild){
      map.displace();
      chunk.road?.dispose();
      chunk.road=viaduct(map,chunk.km);
    }
    return true;
  }
  function drive(dt){
    if(!prepare(now)){weather.clear();return;}
    byId('roadLoad').hidden=true;
    if(!next&&distance-now.km>1.35)next=load(now.km+stretch);
    if(next&&distance-now.km>=stretch&&prepare(next)){
      free(now);now=next;next=null;
    }
    const waiting=distance-now.km>stretch+.15;
    const forward=keys.has('KeyW')||keys.has('ArrowUp');
    const brake=keys.has('KeyS')||keys.has('ArrowDown');
    const right=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
    if(!paused&&!waiting){
      speed=ease(speed,brake?0:forward?Math.max(target,155):target,dt*.24);
      distance+=speed*dt/3600;
      desired=limit(desired+right*dt*3.7,-3,3);
      side=ease(side,desired,dt);
    }
    const {map,road}=now;
    const p=position(distance);
    const cam=map.cam;
    const back=[0,.023,.30][camera],rise=[.0021,.008,.155][camera];
    const eye=road.sample(distance-back,side);
    const aim=road.sample(distance+[.067,.11,.235][camera],side);
    eye.y+=rise;aim.y+=camera===0?.0017:.002;
    eye.y=Math.max(eye.y,map.height(eye.x,eye.z)+.0016);
    cam.fov=[68,60,53][camera];cam.near=camera===2?.0009:.00018;
    cam.aspect=innerWidth/innerHeight;
    cam.position.copy(eye);
    cam.lookAt(aim);
    cam.rotateY(look);cam.rotateX(pitch);
    cam.updateProjectionMatrix();
    if(!hold){look=ease(look,0,dt*.65);pitch=ease(pitch,0,dt*.65);}
    map.u.time.value+=dt;
    map.u.clouds.value=settings.clouds?.75:0;
    weather.update(map,p,dt);
    renderer.render(map.group,cam);
    refresh-=dt;
    if(refresh>0)return;
    refresh=.15;
    const km=wrap(distance,circumference);
    if(document.activeElement!==selector)selector.value=p.leg;
    if(document.activeElement!==slider)slider.value=Math.round(km*100);
    byId('driveSpeed').textContent=pretty(paused||waiting?0:speed);
    byId('driveInfo').textContent=pointText(p)+'  ·  '+pretty(eye.y*1000)+' m';
    byId('driveNext').textContent='To '+stops[(p.leg+1)%stops.length][0]+' · '+pretty((milestones[p.leg+1]??circumference)-km)+' km';
    byId('driveDistance').textContent=waiting?'Loading next stretch…':pretty(km)+' / '+pretty(circumference)+' km';
    byId('driveSource').textContent=map.coarse?'Global relief · NASA':(map.provider==='ch'?'© swisstopo':map.provider==='us'?'USGS':'EOX · Sentinel-2')+' · Mapzen';
  }
  return {
    get active(){return active;},
    drive,
    update(dt){
      if(!air.active){weather.clear();return;}
      const [lon,lat]=air.f.coords(air.x,air.z);
      weather.update(air,{lon,lat},dt);
      byId('flowCredit').hidden=air.panorama||!air.u.waterways.value.isCanvasTexture||air.streets;
    }
  };
}
