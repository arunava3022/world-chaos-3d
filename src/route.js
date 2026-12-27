// WGS84 waypoints for a fictional, continuous route. Distances are in km.
// The final Pacific segment crosses +180. Keep interpolation unwrapped.
export const stops = [
  ['Matterhorn', 7.621, 45.986],
  ['Zermatt', 7.75, 46.02],
  ['Lake Como', 9.25, 46.01],
  ['Venice', 12.34, 45.43],
  ['Nile · Cairo', 31.23, 30.055],
  ['Kilimanjaro', 37.34, -3.12],
  ['Cape Town', 18.41, -33.94],
  ['Antarctic coast', 24.5, -70.46],
  ['Madagascar', 47.51, -18.92],
  ['Mumbai', 72.87, 19.08],
  ['Ganges · Varanasi', 83.01, 25.305],
  ['Everest', 86.89, 27.965],
  ['Kolkata', 88.341, 22.567],
  ['Mekong Delta', 105.76, 10.04],
  ['Singapore', 103.83, 1.35],
  ['Uluru', 131.03, -25.34],
  ['Sydney', 151.21, -33.86],
  ['Milford Sound', 167.91, -44.66],
  ['Mount Fuji', 138.72, 35.34],
  ['Tokyo', 139.76, 35.67],
  ['Hokkaido', 141.35, 43.06],
  ['Aleutians', 177.4, 51.95],
  ['Alaska', -149.9, 61.21],
  ['Vancouver', -123.12, 49.28],
  ['Yosemite Valley', -119.62, 37.74],
  ['Grand Canyon', -112.12, 36.09],
  ['Mexico City', -99.13, 19.43],
  ['Panama Canal', -79.68, 9.1],
  ['Andes · Cusco', -71.97, -13.52],
  ['Patagonia', -72.99, -50.47],
  ['Rio de Janeiro', -43.17, -22.95],
  ['Amazon · Manaus', -60.01, -3.14],
  ['Miami', -80.19, 25.76],
  ['New York', -74.015, 40.72],
  ['Reykjavík', -21.94, 64.14],
  ['Scottish Highlands', -5.02, 56.8],
  ['London', -.12, 51.5],
  ['Paris', 2.35, 48.86]
];

const rad = Math.PI/180;
export const wrap = (v,n) => v>=0&&v<n?v:((v%n)+n)%n;
const node = i => {
  const [,x,y] = stops[wrap(i,stops.length)];
  return [x + 360*Math.floor(i/stops.length) + (wrap(i,stops.length)>=22 ? 360 : 0), y];
};
export function distance(a,b){
  const u = Math.sin((a[1]-b[1])*rad/2);
  const v = Math.sin((a[0]-b[0])*rad/2);
  return 12742*Math.asin(Math.min(1,Math.sqrt(u*u+v*v*Math.cos(a[1]*rad)*Math.cos(b[1]*rad))));
}
function curve(i,t){
  const a=node(i-1),b=node(i),c=node(i+1),d=node(i+2);
  const len=distance(b,c),l=distance(a,b),r=distance(c,d);
  return b.map((v,k)=>{
    const left=.5*((b[k]-a[k])/l+(c[k]-b[k])/len)*Math.min(l,len);
    const right=.5*((c[k]-b[k])/len+(d[k]-c[k])/r)*Math.min(r,len);
    return v+(c[k]-v)*t*t*(3-2*t)+t*(1-t)*((1-t)*left-t*right);
  });
}

// Arc-length lookup avoids large speed changes at international boundaries.
export const milestones=[];
const samples=[];
let length=0;
for(let i=0;i<stops.length;i++){
  milestones.push(length);
  const count=Math.max(160,Math.ceil(distance(node(i),node(i+1))/6));
  let prev=node(i);
  for(let j=0;j<count;j++){
    samples.push([length,prev[0],prev[1],i]);
    const p=curve(i,(j+1)/count);
    length+=distance(prev,p);
    prev=p;
  }
}
export const circumference=length;
samples.push([length,...node(stops.length),0]);
export function position(km){
  const s=wrap(km,length);
  let lo=0,hi=samples.length-1;
  while(hi-lo>1){
    const m=(lo+hi)>>1;
    if(samples[m][0]<=s)lo=m;else hi=m;
  }
  const [d,x,y,i]=samples[lo],b=samples[hi],t=(s-d)/(b[0]-d);
  const prior=lo===0?samples.at(-2):samples[lo-1];
  const after=hi===samples.length-1?samples[1]:samples[hi+1];
  const span=b[0]-d;
  const beforeD=lo===0?prior[0]-length:prior[0];
  const afterD=hi===samples.length-1?after[0]+length:after[0];
  function interpolated(k,origin){
    const a=prior[k]-(k===1&&lo===0?360:0);
    const c=after[k]+(k===1&&hi===samples.length-1?360:0);
    const m=(b[k]-a)*span/(b[0]-beforeD),n=(c-origin)*span/(afterD-d);
    const delta=b[k]-origin;
    return [origin+delta*t*t*(3-2*t)+t*(1-t)*((1-t)*m-t*n),
      delta*6*t*(1-t)+m*(1-4*t+3*t*t)+n*t*(3*t-2)];
  }
  const [lon,vx]=interpolated(1,x),[lat,vy]=interpolated(2,y);
  // Local bends and a gentle transition through the loop closure.
  const phase=2*Math.PI*s/length;
  const bend=.031*Math.sin(phase*Math.round(length/1.7))+.009*Math.sin(phase*Math.round(length/.73));
  const east=vx*Math.cos(lat*rad),north=vy;
  const offset=bend/(111.195*Math.hypot(east,north));
  return {lon:wrap(lon-north*offset/Math.cos(lat*rad)+180,360)-180,
    lat:lat+east*offset,leg:i};
}
export function project(f,pos){
  const y=(1-Math.asinh(Math.tan(pos.lat*rad))/Math.PI)/2;
  return [wrap((pos.lon-f.lon)/360+.5,1)*f.span-f.span/2,(y-f.v)*f.span];
}

// Raise the deck over obstructions with a bounded grade. Smoothing a
// Lipschitz envelope preserves the grade and leaves space for the deck.
export function grade(ground,step){
  const y=ground.map(h=>Math.max(.022,h+.009));
  const rise=step*.095;
  for(let i=1;i<y.length;i++)y[i]=Math.max(y[i],y[i-1]-rise);
  for(let i=y.length-2;i>=0;i--)y[i]=Math.max(y[i],y[i+1]-rise);
  for(let pass=0;pass<6;pass++){
    const old=y.slice();
    for(let j=1;j<y.length-1;j++)y[j]=.25*(old[j-1]+2*old[j]+old[j+1]);
  }
  return y;
}
