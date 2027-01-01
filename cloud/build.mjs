import {readFileSync as read,writeFileSync as write,cpSync as copy,mkdirSync,existsSync} from 'node:fs'
import {Script} from 'node:vm'
mkdirSync('web-dist',{recursive:true})
copy('flight/emblem.png','web-dist/emblem.png')
copy(existsSync('docs/collision.png')?'docs/collision.png':'assets/deep-space.webp','web-dist/valley.png')
// The combined edition retains the uploaded terrain, city, aviation and trek code.
// Its first stage preserves wcStorage and wcSync when the launcher has connected them.
let html=read('flight/World-Chaos-3D (2).html','utf8')
if(!html.includes('if(!window.wcStorage)') || !html.includes('id="driveLaunch"'))throw Error('Incomplete combined edition')
// The download carries a compressed offline Drive. On the web, use the
// authenticated /drive route so the browser fetches only the region it opens.
const packStart=html.indexOf('<script id="driveBundle"')
if(packStart===-1)throw Error('Missing portable Drive')
html=html.slice(0,packStart)+html.slice(html.indexOf('</script>',packStart)+9)
write('web-dist/index.html',read('cloud/account.html','utf8').replace('<!--brand-->',()=>html.match(/<h1>[\s\S]*?<\/h1>/)[0]))
html=html.replace('<link rel="icon" href="data:,">','').replace(/<link rel="icon"[^>]*>/,'<link rel="icon" href="/emblem.png">')
.replace(/<svg class="brand menu"[\s\S]*?<\/svg>/,'<img src="/emblem.png" class="brand menu" style="width:clamp(56px,6.7vw,108px);max-height:13vh;object-fit:contain" alt="World Chaos 3D">')
 .replace(/<a href="https:\/\/world-chaos-3d[^>]+>Play online<\/a>/,'<a href="/" class="menu" style="pointer-events:auto;color:white;padding:9px;background:#071120b0">Account</a>')
 .replace('Save this layout in this browser.', 'Save this layout to your current profile.')
let n=0
html=html.replace(/<script>([\s\S]*?)<\/script>/g,(_,code)=>{
 new Script(code)
 const url='/stage'+(n++)+'.js'
 write('web-dist'+url,code)
 return ''
})
if(n!==13)throw Error('Unexpected Flight script count')
copy('cloud/client.js','web-dist/client.js')
copy('cloud/launch.js','web-dist/launch.js')
write('web-dist/play.html',html.replace('</body>','<script type="module" src="/launch.js"></script></body>'))

// Drive shares the account and session, while retaining its own save format.
copy('drive/assets', 'web-dist/assets', {recursive:true})
for (const file of ['style.css','NOTICE.txt']) copy('drive/'+file, 'web-dist/'+file)
copy('cloud/drive-launch.js','web-dist/drive-launch.js')
const game = read('drive/game.js','utf8').replaceAll('localStorage.', 'window.driveStore.')
if (!game.includes('window.driveStore.')) throw Error('Check Drive storage integration')
new Script(game)
write('web-dist/game.js', game)
const drive = read('drive/index.html','utf8')
 .replace('<script src="game.js"></script>', '<script type="module" src="/drive-launch.js"></script>')
 .replace('<div id="morePanel" hidden>', '<div id="morePanel" hidden><button id="driveAccount">Account</button><button id="backFlight">Flight menu</button>')
 .replace('<span id="progress">Preparing your car…</span>', '<span id="progress">Opening your profile…</span><a id="guestFallback" hidden href="/drive?guest=1" style="color:#83ffe0">Play as guest</a><a href="/" style="color:white">Account</a>')
 .replace('</body>','<output hidden id="driveNotice" style="position:fixed;z-index:39;top:20%;left:50%;transform:translateX(-50%);border-radius:16px;padding:12px;background:#112033ed;color:white;pointer-events:none;text-align:center"></output></body>')
if(!drive.includes('drive-launch.js') || !drive.includes('driveAccount')) throw Error('Check Drive shell')
write('web-dist/drive.html',drive)
