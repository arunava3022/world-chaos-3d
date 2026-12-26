"""Train the local downscaling model on land relief, using only real map pixels.
Run with the original elev_bump_4k.jpg in the working directory.
The precomputed model and data are included, so training is optional.
"""
import json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from sklearn.neural_network import MLPRegressor
from sklearn.metrics import r2_score
out=Path(__file__).resolve().parents[1]
np.random.seed(25)
def read(path, mode):
    with Image.open(path) as image:
        assert image.size == (4096, 2048)
        return np.array(image.convert(mode))

elev=read('elev_bump_4k.jpg','L').astype('f')
color=read(out/'assets'/'terrain.webp','RGB').astype('f')
land=(read(out/'assets'/'coasts.png','L')&31)>=16
def reduce2(x):
    return x.reshape(1024,2,2048,2).mean((1,3))
h=reduce2(np.clip((elev-23)/141,0,1))
r,g,b=[reduce2(x/255) for x in color.transpose((2,0,1))]
moist=np.clip(.53+(g-r)*2.1+(g-b)*.48,0,1)
gradient=np.clip(np.hypot(*np.gradient(h))*5,0,1)
lat=np.abs(np.sin(np.linspace(np.pi/2,-np.pi/2,1024)))[:,None]+0*h
inputs=np.stack([h,gradient,moist,lat],axis=2)
# Learn fine-scale relief from broader geography. Remove coastline contamination.
residual=elev-gaussian_filter(elev,1.8)
target=np.clip(np.sqrt(reduce2(gaussian_filter(residual**2,1.8)))/12,0,1)
mask=reduce2(gaussian_filter(land.astype('f'),1.3))>.97
x=inputs[mask]; y=target[mask]
k=np.random.permutation(len(y))
fit=k[:120000];test=k[120000:150000]
m=MLPRegressor(hidden_layer_sizes=(12,8),activation='relu',batch_size=512,max_iter=115,random_state=25,early_stopping=True,tol=1e-5)
m.fit(x[fit],y[fit])
print('training',len(fit),'held out',len(test),'R2',r2_score(y[test],m.predict(x[test])),flush=True)
weights=[np.round(np.vstack((w,b)),6).tolist() for w,b in zip(m.coefs_,m.intercepts_)]
(out/'src'/'weights.json').write_text(json.dumps(weights,separators=(',',':')))
# Numeric channels for the three geographic inputs, latitude computed at runtime.
data=(np.clip(inputs[:,:,:3],0,1)*255).round().astype('uint8')
data[reduce2(land.astype('f'))==0]=0
Image.fromarray(data).save(out/'assets'/'geology.png')
