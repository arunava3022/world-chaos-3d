"""Compact NYC Open Data building footprints into local east/south metres."""
from urllib.request import urlopen
from pathlib import Path
import json,math,struct
src='https://data.cityofnewyork.us/resource/5zhs-2jue.geojson?%24where=within_box%28the_geom%2C40.774%2C-74.006%2C40.737%2C-73.962%29&%24limit=40000'
data=Path('../scratch/midtown.json')
data.parent.mkdir(exist_ok=True,parents=True)
if not data.exists():data.write_bytes(urlopen(src,timeout=90).read())
out=bytearray()
count=0
for f in json.loads(data.read_bytes())['features']:
    p=f['properties']
    height=float(p['height_roof'] or 0)*.3048
    if height<4 or not f['geometry']:continue
    if height>255: print(p['name'],p['bin'],height)
    for poly in f['geometry']['coordinates']:
        edge=poly[0][:-1]
        if len(edge)<3:continue
        points=[(round((lon+73.983)*111319.49*math.cos(math.radians(40.752))*10),round((40.752-lat)*111319.49*10)) for lon,lat,*_ in edge]
        if max(abs(k) for pt in points for k in pt)>32767: continue
        year=int(p['construction_year'] or 1965)
        out.extend(struct.pack('<HHH',len(edge),round(height*10),year))
        for x,y in points:out.extend(struct.pack('<hh',x,y))
        count+=1
print(count,len(out))
Path('assets/city.dat').write_bytes(out)
