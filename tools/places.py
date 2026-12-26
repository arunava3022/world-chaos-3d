"""Create the local search index. Run from project root with pyshp installed."""
import json
from pathlib import Path
from urllib.request import urlopen

import shapefile

url = "https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_populated_places_simple.zip"
path = Path("../scratch/cities.zip")
path.parent.mkdir(exist_ok=True)
if not path.is_file():
    path.write_bytes(urlopen(url, timeout=60).read())
with shapefile.Reader(str(path)) as reader:
    cities = sorted(reader.iterRecords(), key=lambda r: -r.pop_max)
    rows = [[r.name, r.adm0name, round(r.longitude, 5), round(r.latitude, 5)] for r in cities]
Path("src/cities.json").write_text(json.dumps(rows, ensure_ascii=False).replace("], [", "],\n[") + "\n")
