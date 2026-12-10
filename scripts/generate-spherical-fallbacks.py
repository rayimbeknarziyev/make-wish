"""Render complete 360-degree illustrated galleries for rooms missing panoramas.
These are procedural rooms with the original artwork as a framed magical window,
NOT reconstructions of unseen parts of the source illustrations. Existing AI panoramas are preserved.
Run from the project root after installing Pillow and numpy.
"""
import hashlib, json
from pathlib import Path
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parent.parent
manifest=ROOT/'src/data/panorama-manifest.json'
rows=json.loads(manifest.read_text(encoding='utf-8'))
W,H=2048,1024
lon=(np.arange(W,dtype=np.float32)+.5)*2*np.pi/W-np.pi
lat=np.pi/2-(np.arange(H,dtype=np.float32)+.5)*np.pi/H
x=np.cos(lat[:,None])*np.sin(lon[None,:]); z=np.cos(lat[:,None])*np.cos(lon[None,:]); y=np.broadcast_to(np.sin(lat[:,None]),x.shape)
# Camera at the center of a rectangular gallery, height 1.55 m.
with np.errstate(divide='ignore',invalid='ignore'):
 tx=3.3/np.maximum(abs(x),1e-7); tz=4.0/np.maximum(abs(z),1e-7); ty=np.where(y>0,2.05,1.55)/np.maximum(abs(y),1e-7)
t=np.minimum(np.minimum(tx,tz),ty); X=x*t; Y=y*t+1.55; Z=z*t
floor=(ty<=tx)&(ty<=tz)&(y<0); ceiling=(ty<=tx)&(ty<=tz)&(y>0); front=(tz<=tx)&(tz<=ty)&(z>0); back=(tz<=tx)&(tz<=ty)&(z<0); side=~(floor|ceiling|front|back)
u=np.where(side,Z,X)
# Architecture: wainscot, repeating wall mouldings, parquet, ceiling beams.
rail=(abs(Y-.92)<.045)|(abs(Y-1.02)<.022)|(abs(Y-3.32)<.055)|(abs(Y-.12)<.04)
panel=(abs((u+0.6)%1.2-.6)>.565)&(Y>1.12)&(Y<3.28)
plank=(np.floor(X/.28)+np.floor(Z/1.15))%2
seam=(X%.28<.012)|(Z%1.15<.015)
beam=(abs(X%1.35-.675)>.60)|(abs(Z%1.7-.85)>.79)
# Portal is a single original illustration on the front wall; opposite view has a door.
r=np.sqrt((X/1.48)**2+((Y-1.92)/1.48)**2)
window=front&(r<1); rim=front&(r>=1)&(r<1.065)
door=back&(abs(X)<.72)&(Y<2.55); doortrim=back&(abs(X)<.81)&(Y<2.65)&~door
knob=back&((X-.53)**2+(Y-1.12)**2<.045**2)
# soft wall sconces at each side of the portal and on the opposite wall
lampdist=np.minimum((u-2.35)**2+(Y-2.15)**2,(u+2.35)**2+(Y-2.15)**2)
wall=~(floor|ceiling); glow=np.exp(-lampdist*1.4)*wall
light=0.68+0.24*np.exp(-((Y-2.25)**2)/2)+0.13*glow
for row in rows:
 if row.get('panorama') and row.get('status')!='rejected': continue
 source=ROOT/'public'/row['originalImage'].lstrip('/')
 if not source.exists(): raise FileNotFoundError(source)
 art=Image.open(source).convert('RGB'); thumb=np.asarray(art.resize((64,64)),dtype=np.float32)
 palette=np.median(thumb[14:50,14:50].reshape(-1,3),axis=0)
 base=np.clip(palette*.48+np.array([40,30,38]),35,145)
 rgb=np.broadcast_to(base,(H,W,3)).copy(); rgb[Y<.92]=base*.69
 rgb[panel&wall]=base*.78; rgb[rail&wall]=[164,112,61]
 rgb[floor]=np.array([115,74,45])+plank[floor,None]*13; rgb[floor&seam]=[69,45,31]
 rgb[ceiling]=[180,155,116];rgb[ceiling&beam]=[105,70,43]
 rgb[door]=[78,47,31]; rgb[doortrim]=[175,119,62];rgb[knob]=[250,203,99]
 rgb[rim]=[230,176,81]
 rgb*=light[:,:,None];rgb+=glow[:,:,None]*np.array([48,30,12])
 a=np.asarray(art.resize((1024,1024),Image.Resampling.LANCZOS)); ix=np.clip(((X[window]/1.48+1)*511.5).astype(int),0,1023);iy=np.clip(((1-(Y[window]-1.92)/1.48)*511.5).astype(int),0,1023);rgb[window]=a[iy,ix]
 im=Image.fromarray(np.clip(rgb,0,255).astype(np.uint8)); day=row['characterId']; n=row['roomNumber']; dest=ROOT/f'public/assets/panoramas/{day:02}';dest.mkdir(parents=True,exist_ok=True)
 out=dest/f'room-{n}-gallery-2048.webp';im.save(out,'WEBP',quality=86,method=3)
 path='/'+out.relative_to(ROOT/'public').as_posix();row.update(panorama=path,variants=[dict(width=W,height=H,path=path,bytes=out.stat().st_size,sha256=hashlib.sha256(out.read_bytes()).hexdigest())],status='ready-for-review',initial=dict(yaw=0,pitch=0,zoom=25),provenance='Procedural 360-degree gallery with original room illustration as a framed magical window. Not a reconstruction of the original interior.')
 row['character'].update(yaw=-30,pitch=-22,width=140,height=180); row['environment']=[];row['hotspots']=[]
 print(f'{day:02}/{n}: {out.name}',flush=True)
manifest.write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Panoramas registered:',sum(bool(r.get('panorama')) for r in rows))
