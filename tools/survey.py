"""Build starter map data from open WMTS tiles. See NOTICE.txt for attribution.
Run from the repository root. Requires Pillow and NumPy.
"""
from math import *
from pathlib import Path
from urllib.request import urlopen
import concurrent.futures as cf, io,struct,json,time
from PIL import Image
import numpy as np
cache=Path('../scratch/earth-cache')
cache.mkdir(exist_ok=True,parents=True)
def source(provider,z,x,y):
    if provider=='ch':return f'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg'
    if provider=='us':return f'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'
    return f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
def tile(key):
    f=cache/key
    if f.exists():return f.read_bytes()
    p,z,x,y=key.split('-')
    for attempt in range(3):
        try:
            b=urlopen(source(p,z,x,y),timeout=20).read()
            img=Image.open(io.BytesIO(b))
            if img.size!=(256,256):raise ValueError(img.size)
            if p=='dem':
                channels=np.array(img.convert('RGB')).astype('int32')
                h=(channels[:,:,0]*256+channels[:,:,1]-32768)
                # Pack integer metres into the red and green channels.
                raw=io.BytesIO()
                Image.fromarray(np.stack([(h+32768)//256,h%256,h*0],axis=2).astype('uint8')).save(raw,'PNG',optimize=True)
                b=raw.getvalue()
            f.write_bytes(b)
            return b
        except Exception as ex:
            if attempt==2:print('Missing',key,ex,flush=True)
            time.sleep(.5)
    return b''
def pack(name,provider,lat,lon,levels):
    keys=[]
    for z,n,kind in levels:
        x=round((lon+180)/360*2**z-n/2)
        y=round((1-asinh(tan(radians(lat)))/pi)/2*2**z-n/2)
        keys.extend(f'{kind or provider}-{z}-{i}-{j}' for j in range(y,y+n) for i in range(x,x+n))
    with cf.ThreadPoolExecutor(4) as pool:
        blobs=list(pool.map(tile,keys))
    header=json.dumps({k:len(v) for k,v in zip(keys,blobs)}).encode()
    data=struct.pack('<I',len(header))+header+b''.join(blobs)
    Path('assets/'+name+'.dat').write_bytes(data)
    print(name,len(keys),len(data),flush=True)

if __name__=='__main__':
    base=[(10,4,'dem'),(10,4,''),(12,4,'dem'),(12,4,'')]
    pack('alps','ch',45.9763,7.6586,base+[(14,6,''),(16,4,'')])
    pack('manhattan','us',40.752,-73.983,[(10,4,''),(12,4,''),(14,4,''),(16,6,'')])
