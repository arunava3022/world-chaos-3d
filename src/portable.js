// The file edition accepts only the two indexed raster archives. The source
// document stays inert. Never copy markup, styling or game code from a donor.
export function portableHTML(shell,css,game,assets){
  const scriptEnd='</scr'+'ipt>';
  const safe=s=>s.replaceAll('</scr'+'ipt','<\\/scr'+'ipt');
  const main=shell.html.replace(/<link rel="stylesheet" href="style.css"\s*\/?>/,()=>'<style id="wcStyle">'+css+'</style>');
  return main.replace('<script src="game.js">'+scriptEnd,()=>
    '<script>window.localAssets='+JSON.stringify(assets)+';'+scriptEnd+
    '\n<script>window.wcShell='+JSON.stringify(shell).replaceAll('<','\\u003c')+';'+scriptEnd+
    '\n<script id="wcGame">'+safe(game)+scriptEnd+'\n<!--\n'+shell.notice.replaceAll('-->','-- >')+'\n-->');
}

function checkArchive(uri){
  const prefix='data:application/octet-stream;base64,';
  if(typeof uri!=='string'||!uri.startsWith(prefix)||uri.length>15000000)return false;
  const data=uri.slice(prefix.length);
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(data))return false;
  const raw=atob(data);
  if(raw.length<8)return false;
  const size=raw.charCodeAt(0)+raw.charCodeAt(1)*256+raw.charCodeAt(2)*65536+raw.charCodeAt(3)*16777216;
  if(size>64000||size<3||size+4>=raw.length)return false;
  const index=JSON.parse(raw.slice(4,4+size));
  let offset=4+size;
  for(const [id,n] of Object.entries(index)){
    if(!/^(ch|us|dem)-\d{1,2}-\d{1,6}-\d{1,6}$/.test(id)||!Number.isInteger(n)||n<0)return false;
    if(n&&!(raw.startsWith('\x89PNG',offset)||raw.startsWith('\xff\xd8',offset)))return false;
    offset+=n;
  }
  return offset===raw.length;
}

export function mergeMaps(current,source){
  const start='window.localAssets=';
  const i=source.indexOf(start);
  const j=source.indexOf('</scr'+'ipt>',i+start.length);
  if(i<0||j<0)throw Error('No embedded maps');
  const donor=JSON.parse(source.slice(i+start.length,j).trim().replace(/;$/,''));
  const output={...current};
  let count=0;
  for(const name of ['alps.dat','manhattan.dat']){
    const candidate=donor[name];
    if(checkArchive(candidate)&&candidate.length>(current[name]?.length||0)){
      output[name]=candidate;
      count++;
    }
  }
  return {output,count};
}

export function installUpgrade(){
  const button=document.getElementById('mapUpgrade');
  if(!window.wcShell||!window.localAssets||!button)return;
  const file=document.getElementById('previousGame');
  const result=document.getElementById('upgradeResult');
  button.hidden=false;
  button.onclick=()=>file.click();
  let last;
  file.onchange=async()=>{
    const selected=file.files[0];
    if(!selected)return;
    file.value='';
    result.hidden=false;
    result.textContent='Reading the map packs on this device…';
    if(last)URL.revokeObjectURL(last);
    try{
      if(selected.size>48000000)throw Error('File too large');
      const {output,count}=mergeMaps(window.localAssets,await selected.text());
      if(!count){
        result.textContent='No larger compatible map packs found. You can keep playing this edition.';
      }else{
        const html=portableHTML(window.wcShell,document.getElementById('wcStyle').textContent,
          document.getElementById('wcGame').textContent,output);
        const link=document.createElement('a');
        last=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
        link.href=last;
        link.download='WORLD-CHAOS-3D-World-Drive.html';
        link.textContent='Save game with upgraded maps';
        result.replaceChildren(link);
      }
    }catch{
      result.textContent='Could not read those maps. Choose an earlier World Chaos 3D HTML file.';
    }
    const close=document.createElement('button');
    close.textContent='Dismiss';
    close.onclick=()=>{result.hidden=true;};
    result.append(close);
  };
}
