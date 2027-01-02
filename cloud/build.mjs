import {readFileSync as read,writeFileSync as write,cpSync as copy,mkdirSync,existsSync} from 'node:fs'
import {Script} from 'node:vm'
mkdirSync('web-dist',{recursive:true})
copy('flight/emblem.png','web-dist/emblem.png')
copy(existsSync('docs/collision.png')?'docs/collision.png':'assets/deep-space.webp','web-dist/valley.png')
// The combined edition retains the uploaded terrain, city, aviation and trek code.
// Its first stage preserves wcStorage and wcSync when the launcher has connected them.
let html=read('flight/World-Chaos-3D-Terminal.html','utf8')
if(!html.includes('if(!window.wcStorage)') || !html.includes('function buildRoadAtlas()'))throw Error('Incomplete combined edition')
write('web-dist/index.html',read('cloud/account.html','utf8').replace('<!--brand-->',()=>html.match(/<h1>[\s\S]*?<\/h1>/)[0]))
html=html.replace(/<link [^>]*rel="icon"[^>]*>/,'<link rel="icon" href="/emblem.png">')
.replace(/<img [^>]*class="brand menu"[^>]*>/,'<img src="/emblem.png" class="brand menu" style="width:clamp(56px,6.7vw,108px);max-height:13vh;object-fit:contain" alt="World Chaos 3D">')
 .replace(/<a [^>]*href="https:\/\/world-chaos-3d[^>]+>Play online<\/a>/,'<a href="/" class="menu" style="pointer-events:auto;color:white;padding:9px;background:#071120b0">Account</a>')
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

// Existing bookmarks stay in the original world and keep their guest setting.
write('web-dist/drive.html', `<!doctype html><meta charset="utf-8"><title>Open world</title><script>location.replace('/play'+(new URLSearchParams(location.search).get('guest')==='1'?'?guest=1':''))</script><a href="/play">Enter world</a>`)
