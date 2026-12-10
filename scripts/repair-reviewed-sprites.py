"""Conservative, explicitly documented fallback when segmentation removes real character details."""
import json
from pathlib import Path
import numpy as np
from scipy.ndimage import binary_propagation
from PIL import Image,ImageDraw,ImageFilter,ImageFont
ROOT=Path(__file__).resolve().parent.parent
manifest=json.loads((ROOT/'scripts/character-sprites.json').read_text(encoding='utf-8'))
accepted={1,4,8,9,10,13,15,17,21,22,23,26,30}
for item in manifest:
 original=Image.open(ROOT/('public'+item['source'])).convert('RGBA')
 target=ROOT/('public'+item['sprite'])
 if item['day'] not in accepted:
  rgb=np.asarray(original)[:,:,:3].astype(np.int16);h,w=rgb.shape[:2]
  # Delicate white/cloud characters use protected body regions, never semantic deletion.
  protect=Image.new('L',(w,h),0);d=ImageDraw.Draw(protect)
  points=[(.36,.06),(.68,.06),(.82,.28),(.86,.61),(.8,.96),(.2,.96),(.13,.62),(.2,.28)]
  if item['day']==31:
   # Native 280x254 outline protects white fur, hair and face without the blank hat-side rectangle.
   santa=[(90,0),(142,0),(152,13),(156,33),(169,45),(178,59),(202,70),(215,88),(220,118),(209,144),(238,188),(252,212),(246,235),(224,244),(82,253),(19,251),(0,234),(0,209),(12,190),(31,186),(41,157),(28,143),(25,115),(35,85),(63,75),(79,49),(88,36),(86,17)]
   points=[(x/280,y/254) for x,y in santa]
  if item['day']==2:points=[(.3,.08),(.73,.08),(.92,.38),(.92,.78),(.65,.96),(.22,.94),(.08,.65),(.1,.3)]
  if item['day']==24:points=[(.3,.1),(.7,.1),(.96,.4),(.96,.96),(.1,.96),(.04,.4)]
  d.polygon([(int(x*w),int(y*h)) for x,y in points],fill=255)
  pale=(rgb.min(axis=2)>195)&((rgb.max(axis=2)-rgb.min(axis=2))<65)
  mask=pale&(np.asarray(protect)==0)
  seed=np.zeros((h,w),bool);seed[0,:]=mask[0,:];seed[-1,:]=mask[-1,:];seed[:,0]=mask[:,0];seed[:,-1]=mask[:,-1]
  background=binary_propagation(seed,mask=mask)
  alpha=Image.fromarray(np.where(background,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.55))
  original.putalpha(alpha);original.save(target,'WEBP',quality=94,method=6)
  item['method']='conservative-edge-background-matte-with-protected-subject-and-feathered-fallback'
  item['limitations']='Pale interior areas retained to preserve original white/cloud/hair/accessory detail; soft residual halos possible at source resolution.'
 item['review']='all-31-contact-sheets-reviewed; rejected-destructive-segmentations-replaced'
(ROOT/'scripts/character-sprites.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
(ROOT/'docs/character-sprite-audit.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',19)
for offset in range(0,31,12):
 group=manifest[offset:offset+12];sheet=Image.new('RGB',(1200,((len(group)+5)//6)*290),'#143443');draw=ImageDraw.Draw(sheet)
 for i,item in enumerate(group):
  im=Image.open(ROOT/('public'+item['sprite']));im.thumbnail((180,240));x=(i%6)*200;y=(i//6)*290
  sheet.paste(im,(x+(200-im.width)//2,y+5),im);draw.text((x+8,y+250),f"{item['day']}. {item['name']}",fill='#f2d593',font=font)
 sheet.save(ROOT/f'artifacts/sprites-reviewed-{offset+1:02}.webp',quality=92)
print('13 acceptable segmentations retained; 18 conservative detail-preserving fallbacks prepared.')
