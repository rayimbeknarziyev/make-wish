"""One character and its three labeled rooms per row; native fonts retain Russian labels."""
import json
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw, ImageFont
ROOT = Path(__file__).resolve().parent.parent
catalog=json.loads((ROOT/'scripts/character-catalog.json').read_text(encoding='utf-8'))
manifest=json.loads((ROOT/'docs/room-assignments.json').read_text(encoding='utf-8'))
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',20)
small=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',14)
for offset in range(0,31,8):
    group=catalog[offset:offset+8]
    sheet=Image.new('RGB',(1100,260*len(group)),'#eaf0ed');draw=ImageDraw.Draw(sheet)
    for row,c in enumerate(group):
        entries=[{'output':c['portrait'],'label':f"{c['day']:02}. {c['name']}"}]
        entries += [dict(r,label=f"{r['character_name']} {r['number']}") for r in sorted(manifest,key=lambda r:r['number']) if r['day']==c['day']]
        for col,e in enumerate(entries):
            with Image.open(ROOT/('public'+e['output'])) as im:
                image=ImageOps.contain(im.convert('RGBA'),(240,200))
                x=col*275+(275-image.width)//2;y=row*260
                sheet.paste(image,(x,y),image)
                draw.text((col*275+15,y+204),e['label'],font=font,fill='#173546')
                if 'source_filename' in e:
                    draw.text((col*275+15,y+234),e['source_filename']+' / '+e['position'],font=small,fill='#385e6c')
    sheet.save(ROOT/f'artifacts/character-rooms-{offset+1:02}-{offset+len(group):02}.webp',quality=90)
print('Created four contact sheets grouped by character with source attribution.')
