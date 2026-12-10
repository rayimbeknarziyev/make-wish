from pathlib import Path
from PIL import Image
import hashlib, json, shutil
root=Path.cwd()
manifest=root/'src/data/panorama-manifest.json'
if not manifest.is_file(): raise SystemExit('Run from wish-project root')
rows=json.loads(manifest.read_text(encoding='utf-8'))
assert len(rows)==93 and len({r['id'] for r in rows})==93
incoming=Path(__file__).resolve().parent/'panorama-upgrade'
backup=root/'panorama-upgrade-backup'
backup.mkdir(exist_ok=True)
for p in [manifest,root/'docs/panorama-manifest.json',root/'src/styles/panorama.css',root/'src/styles/cinematic.css']:
 if p.exists():
  b=backup/p.relative_to(root); b.parent.mkdir(parents=True,exist_ok=True)
  if not b.exists(): shutil.copy2(p,b)
for source in sorted(incoming.glob('??-room-[123].png')):
 day,_,num=source.stem.split('-'); row=next(r for r in rows if r['id']==f'{day}-{num}')
 if day=='01': continue
 im=Image.open(source).convert('RGB'); w,h=im.size
 if w!=2*h: raise ValueError(f'Not 2:1: {source.name} {im.size}')
 # Small symmetric seam feather, no claim of geometric reconstruction.
 import numpy as np
 a=np.array(im,dtype=np.float32); band=min(16,w//100)
 for x in range(band):
  k=(1-x/band)**2; mean=(a[:,x]+a[:,-1-x])/2
  a[:,x]=a[:,x]*(1-k)+mean*k; a[:,-1-x]=a[:,-1-x]*(1-k)+mean*k
 im=Image.fromarray(np.clip(a,0,255).astype('uint8'))
 dest=root/'public/assets/panoramas'/day; dest.mkdir(parents=True,exist_ok=True)
 original=root/'source-assets/panoramas'/source.name; original.parent.mkdir(parents=True,exist_ok=True); shutil.copy2(source,original)
 variants=[]
 for width in [2048,4096]:
  out=dest/f'room-{num}-{width}.webp'; im.resize((width,width//2),Image.Resampling.LANCZOS).save(out,'WEBP',quality=88 if width==2048 else 90,method=4)
  variants.append(dict(width=width,height=width//2,path=f'/assets/panoramas/{day}/{out.name}',bytes=out.stat().st_size,sha256=hashlib.sha256(out.read_bytes()).hexdigest()))
 row.update(panorama=variants[0]['path'],variants=variants,status='ready-for-review',provenance='AI-created artistic panorama candidate based on room theme; unseen areas are invented. Spherical projection and seam require browser review.',generatedSource=str(original.relative_to(root)),nativeGenerationSize=[w,h],sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),localEnhancement='Lanczos resampling; no neural enhancement claimed')
 row['initial']={'yaw':0,'pitch':-5,'zoom':18}
 print('Upgraded',row['id'],row['title'])
for p in [manifest,root/'docs/panorama-manifest.json']:
 p.parent.mkdir(exist_ok=True); p.write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf-8')
css=root/'src/styles/panorama.css'
marker='/* mobile-panorama-upgrade-20261210 */'
if marker not in css.read_text(encoding='utf-8'):
 with css.open('a',encoding='utf-8') as f:f.write('''\n/* mobile-panorama-upgrade-20261210 */
.has-panorama { box-sizing: border-box; width: 100%; max-width: 100%; }
@media (max-width: 600px) {
 .has-panorama .scene-controls { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 6px; padding: 8px; }
 .has-panorama .scene-controls > span { grid-column: 1 / -1; grid-row: 2; overflow-wrap: anywhere; }
 .has-panorama .scene-back { min-height: 44px; padding: 8px 12px; justify-self: start; }
 .panorama-toolbar { width: min(350px,calc(100% - 16px)); bottom: max(12px,env(safe-area-inset-bottom)); box-sizing: border-box; }
 .panorama-toolbar button,.panorama-toolbar summary { min-width: 44px; min-height: 44px; }
 .panorama-art-note { top: 105px; max-width: calc(100% - 24px); }
 .panorama-hint { max-width: 90%; }
 .cinematic-portal .portal-cloud { filter: blur(12px); }
 .cinematic-portal .portal-particles i:nth-child(n+19) { display: none; }
 .cinematic-portal .portal-story-label { padding: 20px; }
 .cinematic-portal .portal-story-label > span { font-size: clamp(1.8rem,8vw,2.5rem); }
 .cinematic-portal .portal-rays { opacity: .55; }
}
''')
print('Manifest entries:',len(rows),'| all original associations preserved')
