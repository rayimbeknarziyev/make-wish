"""Package generated 2:1 spherical artwork; never project a circular source onto a sphere.
Missing directions are explicitly AI-created extensions, not recovered original artwork.
"""
import hashlib,json,subprocess
from pathlib import Path
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parent.parent
work=ROOT/'artifacts/v3';work.mkdir(exist_ok=True)
exe=ROOT/'artifacts/enhancement/tools/realesrgan/realesrgan-ncnn-vulkan.exe'
models=exe.parent/'models'
scenes=json.loads((ROOT/'src/data/room-scenes.json').read_text(encoding='utf-8'))
manifest=[]
existing_path=ROOT/'src/data/panorama-manifest.json'
existing={r['id']:r for r in json.loads(existing_path.read_text(encoding='utf-8'))} if existing_path.exists() else {}
for s in scenes:
 day=s['day'];number=s['number'];available=day==1
 previous=existing.get(f'{day:02}-{number}')
 if previous and previous.get('panorama') and previous.get('variants'):
  manifest.append(previous)
  continue
 row={'id':f'{day:02}-{number}','characterId':day,'roomNumber':number,'title':s['title'],'originalImage':s['image'],'sourceFilename':s['source_filename'],'sourcePosition':s['source_position'],'panorama':None,'projection':'equirectangular','variants':[],'status':'awaiting-artwork','initial':{'yaw':0,'pitch':-5,'zoom':18},'character':{'yaw':-28,'pitch':-28,'distance':2.8,'width':180,'height':220},'environment':[],'hotspots':[],'provenance':'No complete surrounding artwork available; original illustrated fallback retained.'}
 if available:
  source=ROOT/f'source-assets/panoramas/01-room-{number}.png';im=Image.open(source).convert('RGB');assert im.width==im.height*2
  ai=work/f'panorama-{number}-ai.png'
  if not ai.exists():
   p=subprocess.run([str(exe),'-i',str(source),'-o',str(ai),'-m',str(models),'-n','realesr-animevideov3','-s','2','-t','128','-j','1:1:1'],capture_output=True,timeout=600)
   (work/f'panorama-{number}-inference.log').write_bytes(p.stdout+p.stderr)
   if p.returncode:raise RuntimeError('Local panorama enhancement failed')
  neural=Image.open(ai).convert('RGB');im=Image.blend(im.resize(neural.size,Image.Resampling.LANCZOS),neural,.4)
  arr=np.asarray(im).astype(np.float32);h,w=arr.shape[:2]
  # Tiny wrap band and pole convergence, not repeated artwork or a synthesized rear.
  band=24
  for x in range(band):
   weight=(1-x/band)**2
   avg=(arr[:,x]+arr[:,-1-x])/2
   arr[:,x]=arr[:,x]*(1-weight)+avg*weight;arr[:,-1-x]=arr[:,-1-x]*(1-weight)+avg*weight
  for y in range(12):
   weight=(1-y/12)**2
   for r in [y,h-1-y]:arr[r]=arr[r]*(1-weight)+arr[r].mean(axis=0)*weight
  im=Image.fromarray(np.clip(arr,0,255).astype('uint8'))
  dest=ROOT/'public/assets/panoramas/01';dest.mkdir(parents=True,exist_ok=True)
  for width in [2048,4096]:
   out=dest/f'room-{number}-{width}.webp';im.resize((width,width//2),Image.Resampling.LANCZOS).save(out,'WEBP',quality=91,method=6)
   row['variants'].append({'width':width,'height':width//2,'path':f'/assets/panoramas/01/{out.name}','bytes':out.stat().st_size,'sha256':hashlib.sha256(out.read_bytes()).hexdigest()})
  row.update(panorama=row['variants'][0]['path'],status='ready-for-review',provenance='AI-created spherical reinterpretation based on the original room; unseen architecture is newly created, not original source content.',generatedSource=str(source.relative_to(ROOT)),nativeGenerationSize=list(Image.open(source).size),sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),localEnhancement='Real-ESRGAN animevideov3 2x, 40% source blend; 4096 export includes final presentation resampling',seamTreatment='24-pixel symmetric wrap band and 12-row pole convergence at neural resolution')
  if number==1:
   row['environment']=[{'id':'fireplace','kind':'fireplace','yaw':58,'pitch':-10,'width':100,'height':120},{'id':'window','kind':'snow','yaw':0,'pitch':18,'width':180,'height':210},{'id':'star','kind':'star','yaw':3,'pitch':-28,'width':65,'height':65}]
   row['hotspots']=[{'id':'fireplace','label':'Согреть камин','kind':'warmth','yaw':58,'pitch':-10},{'id':'star','label':'Зажечь звёздочку','kind':'stars','yaw':3,'pitch':-28}]
  elif number==2:
   row['environment']=[{'id':'dream','kind':'star','yaw':18,'pitch':5,'width':95,'height':95}]
   row['hotspots']=[{'id':'dream','label':'Разбудить добрый сон','kind':'stars','yaw':18,'pitch':5}]
  else:
   row['environment']=[{'id':'sky','kind':'star','yaw':0,'pitch':30,'width':170,'height':170}]
   row['hotspots']=[{'id':'telescope','label':'Посмотреть на звёзды','kind':'constellation','yaw':0,'pitch':-10}]
 manifest.append(row)
(ROOT/'src/data/panorama-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
(ROOT/'docs/panorama-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print(f'{len(manifest)} room associations retained. Existing panoramas preserved; see docs/panorama-progress.json for generation status.')
