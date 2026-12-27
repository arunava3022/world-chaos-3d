import { portableHTML } from './src/portable.js';
import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  outfile: 'game.js',
  target: 'es2020',
  minify: true,
  legalComments: 'inline',
});

const types = { dat: 'application/octet-stream', webp: 'image/webp', png: 'image/png', woff2: 'font/woff2' };
// Keep medium resolution starter tiles in the portable snapshot. Online
// refinements and the server build still use the full resolution layers.
function compactPack(bytes){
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
    if(z==='12'||(z==='10'&&src==='ch')||(z==='14'&&center)){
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
  const type = types[file.split('.').at(-1)];
  if (!type) continue;
  let bytes=readFileSync('assets/'+file);
  if (process.env.COMPACT==='1' && ['alps.dat','manhattan.dat'].includes(file)){
    bytes=Buffer.from(compactPack(bytes));
  }
  assets[file]='data:'+type+';base64,'+bytes.toString('base64');
}
const read = (file) => readFileSync(file, 'utf8');
const css = read('style.css').replace(
  /url\(["']?assets\/([^"')]+)["']?\)/g,
  (_, name) => 'url("' + assets[name] + '")',
);
const resources = Object.fromEntries(Object.entries(assets).filter(([name]) => !name.endsWith('woff2')));
const shell={html:read('index.html'),notice:read('NOTICE.txt')};
const html=portableHTML(shell,css,read('game.js'),resources);
writeFileSync('../WORLD-CHAOS-3D.html',html);
