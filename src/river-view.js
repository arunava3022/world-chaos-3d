// The viewpoints sit inside the regional packs. Distances are in km, camera
// angles in degrees. Original Earth is available even after a plate edit.
export const rivers = [
  ['Ganges',0,83.012,25.306,4.8,27,54,'Varanasi · India'],
  ['Nile',1,31.226,30.058,5.3,347,48,'Cairo · Egypt'],
  ['Hooghly',0,88.343,22.573,4.7,330,53,'Kolkata · India'],
  ['Rio Negro',4,-60.016,-3.164,10,91,52,'Amazon basin · Manaus'],
  ['Thames',2,-.115,51.507,3.7,78,47,'London · England'],
  ['Seine',2,2.345,48.854,3.6,300,48,'Paris · France'],
  ['Hudson',3,-74.02,40.724,5.8,12,54,'New York · USA'],
  ['Songhua basin',0,124.0324,45.8946,6,20,42,'Northeast China']
];

export function riverId(t){
  return t[0].toLowerCase().replaceAll(' ','-');
}
export function requestedRiver(){
  const id=new URLSearchParams(location.search).get('river');
  return rivers.find(t=>riverId(t)===id);
}

// Extend mapped centerline tangents through wet cells only. RG give direction,
// B distinguishes channels from still water. Alpha retains the original banks.
export function spreadCurrent(rgba,w,h,limit=220){
  const n=w*h;
  const queue=new Int32Array(n),dist=new Uint8Array(n);
  let end=0;
  for(let i=0;i<n;i++){
    if(rgba[4*i+3]>90 && rgba[4*i+2]>150){
      dist[i]=1;
      queue[end++]=i;
    }
  }
  function extend(i,j){
    if(dist[j]||rgba[j*4+3]<90)return;
    dist[j]=dist[i]+1;
    rgba[4*j]=rgba[4*i];rgba[4*j+1]=rgba[4*i+1];rgba[4*j+2]=245;
    queue[end++]=j;
  }
  for(let k=0;k<end;k++){
    const i=queue[k];
    if(dist[i]>=limit)continue;
    if(i>=w)extend(i,i-w);
    if(i<n-w)extend(i,i+w);
    if(i%w)extend(i,i-1);
    if(i%w!==w-1)extend(i,i+1);
  }
  return end;
}

// Build a drainage network on the final uplifted relief, without routing
// across divides. Each sample contributes catchment area to its lowest
// downhill neighbour. Flats and enclosed depressions terminate locally.
export function drainage(height,n,span){
  const level=new Float32Array(n*n);
  const area=new Float32Array(n*n);
  const to=new Int32Array(n*n).fill(-1),up=new Uint8Array(n*n);
  const order=new Int32Array(n*n);
  const step=span/(n-1);
  for(let k=0;k<level.length;k++){
    level[k]=height((k%n)*step-span/2,Math.floor(k/n)*step-span/2);
    if(level[k]>0)area[k]=step*step;
  }
  for(let k=0;k<level.length;k++){
    const x=k%n;
    if(!x||x===n-1||k<n||k>=level.length-n||level[k]<=0)continue;
    let best=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const j=k+dy*n+dx;
      const slope=(level[k]-level[j])*(dx&&dy?Math.SQRT1_2:1);
      if(slope>best){best=slope;to[k]=j;}
    }
    if(to[k]>=0)up[to[k]]++;
  }
  let count=0;
  for(let k=0;k<level.length;k++)if(!up[k])order[count++]=k;
  for(let k=0;k<count;k++){
    const i=order[k],j=to[i];
    if(j<0)continue;
    area[j]+=area[i];
    if(!--up[j])order[count++]=j;
  }
  return {level,area,to};
}

export function collisionChannels(height,span,side){
  const n=193;
  const {area,to}=drainage(height,n,span);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=side;
  const ctx=canvas.getContext('2d');
  const scale=side/(n-1);
  ctx.lineCap='round';
  for(let i=0;i<area.length;i++){
    const j=to[i];
    if(j<0||area[i]<.52)continue;
    const x=i%n,y=Math.floor(i/n),dx=j%n-x,dy=Math.floor(j/n)-y;
    const len=Math.hypot(dx,dy);
    ctx.strokeStyle='rgb('+Math.round(128+122*dx/len)+','+Math.round(128+122*dy/len)+',255)';
    ctx.lineWidth=Math.min(6,Math.max(.95,(.009+.0065*Math.sqrt(area[i]))*side/span));
    ctx.beginPath();ctx.moveTo(x*scale,y*scale);
    const swing=.135*Math.sin(i*13.2);
    ctx.quadraticCurveTo((x+.5*dx-dy*swing)*scale,(y+.5*dy+dx*swing)*scale,(x+dx)*scale,(y+dy)*scale);
    ctx.stroke();
  }
  return canvas;
}

// Remove height spikes over mapped water. Use only wet neighbours from the
// same channel so cliffs, islands, and banks don't raise the water surface.
export function smoothWater(pos,mask){
  const size=Math.round(Math.sqrt(mask.length));
  let old=new Float32Array(mask.length),next=new Float32Array(mask.length);
  const wet=[];
  for(let i=0;i<mask.length;i++){
    old[i]=pos.getY(i);
    if(mask[i]&&i>size&&i<mask.length-size&&i%size&&i%size!==size-1)wet.push(i);
  }
  next.set(old);
  for(let pass=0;pass<6;pass++){
    for(const i of wet){
      let sum=old[i]*2,weight=2;
      for(const j of [i-1,i+1,i-size,i+size]){
        if(mask[j]){sum+=old[j];weight++;}
      }
      next[i]=sum/weight;
    }
    [old,next]=[next,old];
  }
  for(const i of wet)pos.setY(i,old[i]);
}
