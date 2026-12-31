import {connect,flights,playerStorage,sync} from './client.js'
try{
 await connect()
 window.wcSync=sync
 window.wcStorage=playerStorage
 await flights()
 const steps=[]
 for(let i=0;i<13;i++){
  const s=document.createElement('script')
  s.async=false
  s.src='/stage'+i+'.js'
  steps.push(new Promise((ok,no)=>{s.onload=ok;s.onerror=no}))
  document.body.append(s)
 }
 await Promise.all(steps)
}catch{document.querySelector('#loading').innerHTML='Could not load. <a style="color:white;pointer-events:auto" href="/">Return to account</a>'}
