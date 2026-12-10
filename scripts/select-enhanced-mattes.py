"""Apply explicit visual-review choices to staged sprites, without publishing them.
Run after inference and matte review; updates lineage hashes in the staged manifest.
"""
import hashlib,json,argparse
import numpy as np
from pathlib import Path
from PIL import Image,ImageChops,ImageFilter,ImageDraw
root=Path(__file__).resolve().parent.parent;work=root/'artifacts/enhancement'
catalog=json.loads((root/'scripts/character-catalog.json').read_text(encoding='utf-8'))
choice_path=work/'matte-review.json'
if not choice_path.exists():choice_path=root/'scripts/enhanced-matte-choices.json'
choices=json.loads(choice_path.read_text(encoding='utf-8'))
records=json.loads((work/'manifest.json').read_text(encoding='utf-8'))
parser=argparse.ArgumentParser();parser.add_argument('--only',type=int);args=parser.parse_args()
audit=[]
for c in catalog:
 day=c['day'];choice=choices[str(day)];row=next(r for r in records if r['kind']=='character' and r['key']==f'character-{day:02}-0')
 if args.only and day!=args.only:
  audit.append({'day':day,'name':c['name'],**row.get('sprite_matte',choice)})
  continue
 old=Image.open(root/f'public/assets/characters/transparent/{day:02}-{c["slug"]}.webp').getchannel('A')
 candidate=Image.open(work/f'matte-candidates/{day:02}.png').getchannel('A')
 mask=old.resize(candidate.size,Image.Resampling.LANCZOS) if choice['method']=='retained-reviewed' else candidate
 # Explicit reviewed accessory regions restore source details discarded by segmentation.
 for box in choice.get('preserve_regions',[]):
  region=tuple(round(box[i]*(mask.width if i%2==0 else mask.height)) for i in range(4))
  original=old.resize(mask.size,Image.Resampling.LANCZOS)
  mask.paste(ImageChops.lighter(mask.crop(region),original.crop(region)),region)
 for polygon in choice.get('preserve_polygons',[]):
  region=Image.new('L',mask.size,0);ImageDraw.Draw(region).polygon([(round(x*mask.width),round(y*mask.height)) for x,y in polygon],fill=255)
  original=old.resize(mask.size,Image.Resampling.LANCZOS)
  mask=ImageChops.lighter(mask,ImageChops.multiply(original,region))
 if choice.get('blue_key_regions'):
  rgb=np.array(Image.open(work/f'release/characters/{day:02}-{c["slug"]}-768.webp').convert('RGB')).astype(np.int16)
  blue=(rgb[:,:,0]<180)&(rgb[:,:,2]>rgb[:,:,0]+25)
  colored=Image.fromarray((blue*255).astype('uint8')).resize(mask.size)
  for box in choice['blue_key_regions']:
   region=tuple(round(box[i]*(mask.width if i%2==0 else mask.height)) for i in range(4))
   mask.paste(ImageChops.lighter(mask.crop(region),colored.crop(region)),region)
 for box in choice.get('erase_regions',[]):
  region=tuple(round(box[i]*(mask.width if i%2==0 else mask.height)) for i in range(4));ImageDraw.Draw(mask).rectangle(region,fill=0)
 for polygon in choice.get('erase_polygons',[]):
  ImageDraw.Draw(mask).polygon([(round(x*mask.width),round(y*mask.height)) for x,y in polygon],fill=0)
 if choice.get('keep_main_component'):
  from scipy.ndimage import label
  values=np.array(mask);components,total=label(values>16)
  areas=np.bincount(components.ravel());areas[0]=0
  values[components!=areas.argmax()]=0;mask=Image.fromarray(values)
 native=Image.open(root/'source-assets'/row['source']).convert('RGB').crop(row['crop'])
 ai=Image.open(work/f'inference/{row["backend"]}/{row["key"]}.png').convert('RGB')
 base=Image.blend(native.resize(ai.size,Image.Resampling.LANCZOS),ai,row['ai_strength']).convert('RGBA')
 for v in row['variants']:
  if '-sprite-' not in v['path']:continue
  p=work/'release'/v['path'].removeprefix('/assets/enhanced/')
  im=base.resize((v['width'],v['height']),Image.Resampling.LANCZOS);im.putalpha(mask.resize(im.size,Image.Resampling.LANCZOS))
  im.save(p,'WEBP',quality=94,method=6,exact=True)
  v['bytes']=p.stat().st_size;v['sha256']=hashlib.sha256(p.read_bytes()).hexdigest()
 row['sprite_matte']=choice
 audit.append({'day':day,'name':c['name'],**choice})
(work/'manifest.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
(root/'docs/enhanced-sprite-mattes.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf-8')
for start in range(0,31,12):
 sheet=Image.new('RGB',(1200,2*290),'#193643');draw=ImageDraw.Draw(sheet)
 for i,c in enumerate(catalog[start:start+12]):
  im=Image.open(work/f'release/characters/{c["day"]:02}-{c["slug"]}-sprite-768.webp');im.thumbnail((190,250))
  x=i%6*200;y=i//6*290;sheet.paste(im,(x,y+24),im);draw.text((x+8,y+4),str(c['day']),fill='white')
 sheet.save(work/f'review-pages/final-sprites-{start+1:02}.webp',quality=92)
print('Staged selected mattes; inspect final sprite sheets before publishing.')
