import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as write,cpSync as copy,mkdirSync,existsSync} from 'node:fs'
mkdirSync('web-dist',{recursive:true})
for(const name of ['assets','style.css','NOTICE.txt'])copy(name,'web-dist/'+name,{recursive:true})
copy(existsSync('docs/collision.png')?'docs/collision.png':'assets/deep-space.webp','web-dist/valley.png')
const html=read('index.html','utf8')
write('web-dist/index.html',read('cloud/account.html','utf8').replace('<!--brand-->',()=>html.match(/<h1>[\s\S]*?<\/h1>/)[0]))
write('web-dist/play.html',html.replace('<button data-action="sound"','<a href="/" class="menu" style="pointer-events:auto;color:white;font:600 14px system-ui;padding:10px;background:#071120b0;border-radius:12px">Account</a><button data-action="sound"'))
await build({entryPoints:['src/main.js'],bundle:true,outfile:'web-dist/game.js',target:'es2020',minify:true,plugins:[{name:'cloud',setup(b){
 b.onLoad({filter:/src\/(main|history)\.js$/},({path})=>{
  let contents=read(path,'utf8').replaceAll('localStorage.','playerStorage.')
  if(path.endsWith('main.js'))contents=contents.replace('initIcons();','await connect();initIcons();').replace("toast('World saved in this browser');","sync('world',history.saved,toast);").replace('JSON.stringify(settings));','JSON.stringify(settings));sync("settings",settings,toast);').replace('Save this layout in this browser.', 'Save this layout to your current profile.')
  return {contents:"import {connect,playerStorage,sync} from '../cloud/client.js';\n"+contents,loader:'js'}
 })
 b.onLoad({filter:/src\/ui\.js$/},({path})=>({contents:read(path,'utf8').replace('keeps one planet in this browser.', 'syncs one planet when signed in. Guest worlds stay on this device.'),loader:'js'}))
}}]})
