import { execFileSync } from 'node:child_process';
import { stops } from './src/route.js';
import { portableHTML } from './src/portable.js';
import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

await build({
  entryPoints: ['src/drive.js'],
  bundle: true,
  outfile: 'game.js',
  target: 'es2020',
  minify: true,
  legalComments: 'inline',
});

const types = { mp3: 'audio/mpeg', dat: 'application/octet-stream', webp: 'image/webp', png: 'image/png', woff2: 'font/woff2' };
// Keep medium resolution starter tiles in the portable snapshot. Online
// refinements and the server build still use the full resolution layers.
function compactPack(bytes,region=null){
  const len=new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true);
  const index=JSON.parse(String.fromCharCode(...bytes.subarray(4,4+len)));
  let offset=len+4;
  const blobs=[];
  const header={};
  for(const [key,size] of Object.entries(index)){
    const [src,z,x,y]=key.split('-');
    const us=src==='us';
    const lon=us?-73.983:7.6586;
    const lat=us?40.752:45.9763;
    const lim=us?1:2;
    const cx=Math.round((lon+180)/360*2**14);
    const cy=Math.round((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**14);
    const center=+x>=cx-lim&&+x<cx+lim&&+y>=cy-lim&&+y<cy+lim;
    const site=stops[region];
    const focus=site && z==='12' &&
      Math.abs(+x+.5-(site[1]+180)/360*4096)<.5 &&
      Math.abs(+y+.5-(1-Math.asinh(Math.tan(site[2]*Math.PI/180))/Math.PI)*2048)<.5;
    if(site ? focus : z==='12'||(z==='10'&&src==='ch')||(z==='14'&&center)){
      header[key]=size;
      blobs.push(bytes.subarray(offset,offset+size));
    }
    offset+=size;
  }
  const json=JSON.stringify(header);
  const result=new Uint8Array(4+json.length+blobs.reduce((n,b)=>n+b.length,0));
  new DataView(result.buffer).setUint32(0,json.length,true);
  for(let i=0;i<json.length;i++)result[i+4]=json.charCodeAt(i);
  offset=4+json.length;
  for(const b of blobs){result.set(b,offset);offset+=b.length;}
  return result;
}

const assets = {};
for (const file of readdirSync('assets')) {
  if(!/^(auto-.*\.dat|(coat|hide)-.*\.png|.*\.mp3|.*\.woff2|(road|rock|sky|sunset)\.webp|alps\.dat|manhattan\.dat)$/.test(file))continue;
  const type = types[file.split('.').at(-1)];
  if (!type) continue;
  let bytes=readFileSync('assets/'+file);
  if (process.env.COMPACT==='1' && ['alps.dat','manhattan.dat'].includes(file)){
    bytes=Buffer.from(compactPack(bytes));
  }
  if(process.env.COMPACT==='1' && ['lake.webp','street.webp','weather.webp','rock.webp','road.webp','sky.webp','sunset.webp','overcast.webp'].includes(file)){
    const size=file==='rock.webp'||file==='road.webp'?'640':'1536';
    bytes=execFileSync('convert',['assets/'+file,'-resize',size+'x>','-quality','80','webp:-'],{maxBuffer:8000000});
  }
  assets[file]='data:'+type+';base64,'+bytes.toString('base64');
}
// The web edition streams one region at a time. The portable build embeds
// each pack individually so only the active one needs to be decoded.
{
  // Preserve the complete bank geometry, DEM and imagery at all eight river views.
  const riverPacks=new Set(['4.dat','10.dat','12.dat','31.dat','33.dat','36.dat','37.dat','38.dat']);
  const starter=new Set(['0.dat','1.dat',...riverPacks]);
  for(const file of readdirSync('assets/regions')){
    if(process.env.COMPACT==='1'&&!starter.has(file))continue;
    if(!file.endsWith('.dat'))continue;
    const data=readFileSync('assets/regions/'+file);
    const bytes=process.env.COMPACT==='1'&&!riverPacks.has(file)?Buffer.from(compactPack(data,parseInt(file))):data;
    assets['regions/'+file]='data:application/octet-stream;base64,'+bytes.toString('base64');
  }
}
for(const file of readdirSync('assets/streets')){
  if(!file.endsWith('.dat'))continue;
  assets['streets/'+file]='data:application/octet-stream;base64,'+readFileSync('assets/streets/'+file).toString('base64');
}
const read = (file) => readFileSync(file, 'utf8');
const css = read('style.css').replace(
  /url\(["']?assets\/([^"')]+)["']?\)/g,
  (_, name) => 'url("' + assets[name] + '")',
);
const resources = Object.fromEntries(Object.entries(assets).filter(([name]) => !name.endsWith('woff2')));
const shell={html:read('index.html'),notice:read('NOTICE.txt')};
const html=portableHTML(shell,css,read('game.js'),resources);
writeFileSync('../World-Drive.html',html);
