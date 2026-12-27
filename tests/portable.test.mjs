import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeMaps, portableHTML } from '../src/portable.js';

const shell={html:'<link rel="stylesheet" href="style.css"><script src="game.js"></script>',notice:'Sample'};
const files=['alps.dat','manhattan.dat'];
function source(data){
  return portableHTML(shell,'','throw Error("unused code")',data);
}
test('The local upgrader keeps only the two larger indexed archives',()=>{
  const packs=Object.fromEntries(files.map(file=>[file,'data:application/octet-stream;base64,'+
    readFileSync(new URL('../assets/'+file,import.meta.url)).toString('base64')]));
  const donor=source({...packs,extra:'ignored'});
  const result=mergeMaps({'terrain.webp':'original'},donor);
  assert.equal(result.count,2);
  assert.deepEqual(result.output,{...packs,'terrain.webp':'original'});
  assert.equal(mergeMaps(result.output,donor).count,0);
});
test('Malformed data cannot replace the packaged game assets',()=>{
  const donor=source({'alps.dat':'data:application/octet-stream;base64,AAAAAA=='});
  assert.equal(mergeMaps({},donor).count,0);
  assert.throws(()=>mergeMaps({},'<script>throw Error()</script>'));
});
