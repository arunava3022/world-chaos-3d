"""Small starter windows for the driving view. Original VersaTiles PBF, gzip compressed."""
import math,struct,json,gzip,concurrent.futures,subprocess,urllib.request,time
from pathlib import Path
stops=json.loads(subprocess.check_output(['node','--input-type=module','-e','import {stops} from "./src/route.js";console.log(JSON.stringify(stops))']))
out=Path('assets/streets');out.mkdir(exist_ok=True)
def pull(key):
    for attempt in range(2):
        try:
            url='https://tiles.versatiles.org/tiles/osm-vector/'+key
            with urllib.request.urlopen(url,timeout=18) as r:raw=r.read()
            if raw[:2]==b'\x1f\x8b':raw=gzip.decompress(raw)
            if raw[:1]==b'\x1a':return key,gzip.compress(raw,compresslevel=5,mtime=0)
        except Exception:
            time.sleep(1)
    return key,None
def build(i,pool):
    name,x,y=stops[i]
    # Nearby road access for stops on water, off-road or above a cliff.
    x,y={3:(12.319,45.438),17:(167.925,-44.685),24:(-119.59,37.742),25:(-112.12,36.056),29:(-73.02,-50.475),35:(-5.103,56.681)}.get(i,(x,y))
    u=(x+180)/360*16384;v=(1-math.asinh(math.tan(math.radians(y)))/math.pi)*8192
    n=3 if i in (17,24,25,29,35) else 2 if i in (1,2,3,4,6,9,10,12,14,16,18,19,23,26,28,30,31,32,33,34,36,37) else 1
    keys=[f'14/{round(u-n/2)+a}/{round(v-n/2)+b}' for a in range(n) for b in range(n)]
    tiles={k:data for k,data in pool.map(pull,keys) if data}
    if not tiles:return print('missing',i,flush=True)
    header=json.dumps({k:len(data) for k,data in tiles.items()}).encode()
    (out/f'{i}.dat').write_bytes(struct.pack('<I',len(header))+header+b''.join(tiles.values()))
    print(i,name,len(tiles),sum(map(len,tiles.values())),flush=True)
if __name__=='__main__':
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        for i in dict.fromkeys([36,10,12,33,37,19,1,2,16,14,4,6,9,23,26,18,28,30,31,32,34,3,8,13,15,17,20,22,24,25,27,29,35]):
            if not (out/f'{i}.dat').exists():build(i,pool)
