"""CPU segmentation at original resolution, preserving source portraits and documenting fallbacks."""
import json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from rembg import new_session,remove
ROOT=Path(__file__).resolve().parent.parent
catalog=json.loads((ROOT/'scripts/character-catalog.json').read_text(encoding='utf-8'))
out=ROOT/'public/assets/characters/transparent';out.mkdir(parents=True,exist_ok=True)
session=new_session('u2netp',providers=['CPUExecutionProvider'])
manifest=[]
for c in catalog:
 source=ROOT/('public'+c['portrait']);original=Image.open(source).convert('RGBA')
 result=remove(original,session=session,post_process_mask=True)
 # Keep soft alpha rather than eroding fine scarf/hair details at the small source resolution.
 alpha=result.getchannel('A').filter(ImageFilter.GaussianBlur(.3));result.putalpha(alpha)
 path=f"/assets/characters/transparent/{c['day']:02}-{c['slug']}.webp"
 result.save(ROOT/('public'+path),'WEBP',quality=92,method=6)
 manifest.append({'day':c['day'],'name':c['name'],'source':c['portrait'],'sprite':path,'method':'u2netp-segmentation','native_size':list(original.size),'review':'pending-visual-review','parts':'flattened-whole-sprite-no-rigging'})
 print(f"Segmented {c['day']:02}",flush=True)
(ROOT/'scripts/character-sprites.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',19)
for offset in range(0,31,12):
 group=manifest[offset:offset+12];sheet=Image.new('RGB',(1200,((len(group)+5)//6)*290),'#143443');draw=ImageDraw.Draw(sheet)
 for i,item in enumerate(group):
  im=Image.open(ROOT/('public'+item['sprite']));im.thumbnail((180,240));x=(i%6)*200;y=(i//6)*290
  sheet.paste(im,(x+(200-im.width)//2,y+5),im);draw.text((x+8,y+250),f"{item['day']}. {item['name']}",fill='#f2d593',font=font)
 sheet.save(ROOT/f'artifacts/sprites-{offset+1:02}.webp',quality=92)
print('Review all sprite contact sheets before marking segmentation verified.')
