"""Bake regional starter packs for World Drive. Run from the repository root.
Uses the same tile coordinates and source attribution as src/imagery.js.
Includes the 38 drive stops and one additional river basin.
"""
import subprocess, os, threading, gzip
from survey import *

stops=json.loads(subprocess.check_output(['node','--input-type=module','-e',
    'import {stops,milestones,position} from "./src/route.js"; console.log(JSON.stringify(milestones.slice(0,stops.length).map(position)))']))
stops.append(dict(lon=124.14,lat=45.9158))
out=Path('assets/regions')
out.mkdir(exist_ok=True)
def keys(p,z,n,lon,lat):
    x=round((lon+180)/360*2**z-n/2)
    y=round((1-asinh(tan(radians(lat)))/pi)/2*2**z-n/2)
    return [f'{p}-{z}-{i}-{j}' for j in range(y,y+n) for i in range(x,x+n)]
def paths(idx,lon,lat,**_):
    p='ch' if idx<2 else 'us' if idx in [24,25,32,33] else 'eo'
    levels=[('osm',12,3),(p,12,4),('dem',12,4),('dem',10,4),(p,10,4)]
    if idx in [4,10,12,31,36,37,38]:levels.append(('eo',13,4))
    if idx in [0,1,2,5,11,17,18,24,25,28,29]:
        levels.append(('dem',13,4))
    if p!='eo':
        levels.append((p,14,6))
        levels.append((p,16,4))
    if idx==0:
        levels.extend([('dem',14,6),('ch',15,8)])
    if idx==1:levels.append(('ch',15,6))
    items=[k for a,z,n in levels for k in keys(a,z,n,lon,lat)]
    if idx==38:
        for source,z,n in [("eo",13,4),("osm",12,3),("dem",12,4),("eo",12,4)]:
            items.extend(keys(source,z,n,124.0324,45.8946))
    return list(dict.fromkeys(items))
def load(key):
    f=cache/key
    if f.exists():return True
    p,z,x,y=key.split('-')
    if p=='eo':url=f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
    elif p=='osm':url=f'https://tiles.versatiles.org/tiles/osm-vector/{z}/{x}/{y}'
    else:url=source(p,z,x,y)
    for attempt in range(2):
        try:
            b=urlopen(url,timeout=12).read()
            if p=='osm':
                if b[:2]==b'\x1f\x8b':b=gzip.decompress(b)
                if b[:1]!=b'\x1a':raise ValueError('no features')
            else:
                img=Image.open(io.BytesIO(b))
                if img.size!=(256,256):raise ValueError(img.size)
                if p=='dem':
                    channels=np.array(img.convert('RGB'))
                    channels[:,:,2]=0
                    raw=io.BytesIO()
                    Image.fromarray(channels).save(raw,'PNG')
                    b=raw.getvalue()
            f.write_bytes(b)
            return True
        except Exception as ex:
            if getattr(ex,'code',None) in (400,403,404):break
            time.sleep(.6)
    return False
def save(i,items):
    blobs={k:(cache/k).read_bytes() for k in items if (cache/k).exists()}
    header=json.dumps({k:len(b) for k,b in blobs.items()}).encode()
    data=struct.pack('<I',len(header))+header+b''.join(blobs.values())
    if blobs:(out/f'{i}.dat').write_bytes(data)
    print(i,len(blobs),len(items),len(data),flush=True)
if __name__=='__main__':
    tasks={i:paths(i,**s) for i,s in enumerate(stops)}
    order=list(dict.fromkeys([0,1,10,12,4,31,2,11,24,25,13,18,17,23,33,*tasks]))
    with cf.ThreadPoolExecutor(8) as pool:
        for i in order:
            if not os.getenv('OFFLINE'):list(pool.map(load,tasks[i]))
            save(i,tasks[i])
