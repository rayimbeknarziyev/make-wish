from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
ROOT = Path(__file__).resolve().parent.parent
canvas=Image.new('RGB',(1200,630),'#0b2535');draw=ImageDraw.Draw(canvas)
title=ImageFont.truetype('C:/Windows/Fonts/georgia.ttf',63)
body=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',27)
draw.text((60,85),'Потерявшаяся',font=title,fill='#f2e9d3')
draw.text((60,165),'звезда желаний',font=title,fill='#edcc86')
draw.text((65,285),'31 день семейного волшебства',font=body,fill='#b5ccd5')
draw.text((65,333),'Маленькие дела. Большое чудо.',font=body,fill='#b5ccd5')
with Image.open(ROOT/'public/assets/backgrounds/christmas-tree.webp') as image:
    image=ImageOps.contain(image,(390,550))
    canvas.paste(image,(775,40))
with Image.open(ROOT/'public/assets/characters/01-tilli.webp') as image:
    icon=ImageOps.pad(image.convert('RGB'),(512,512),color='#f9f2e5')
    for size in [192,512]:icon.resize((size,size),Image.Resampling.LANCZOS).save(ROOT/f'public/icon-{size}.png')
(ROOT/'public/assets/decorations').mkdir(exist_ok=True)
canvas.save(ROOT/'public/assets/decorations/social-sharing.webp',quality=90,method=6)
print('Artwork-derived icons and social sharing image created.')
