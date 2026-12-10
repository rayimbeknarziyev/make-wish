import argparse
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps
parser = argparse.ArgumentParser()
parser.add_argument('--source', action='store_true', help='Review extracted originals instead of final crops')
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
paths = sorted((root / ('source-assets' if args.source else 'public/assets')).rglob('*'))
paths = [p for p in paths if p.suffix.lower() in ['.jpg', '.jpeg', '.png', '.webp']]
if not paths:
    raise SystemExit('No original or processed images are present. No contact sheet generated.')
out = root / 'artifacts'; out.mkdir(exist_ok=True)
for offset in range(0, len(paths), 40):
    page = paths[offset:offset+40]
    sheet = Image.new('RGB', (1000, ((len(page)+4)//5)*180), '#eaf0ed')
    draw = ImageDraw.Draw(sheet)
    for i,p in enumerate(page):
        with Image.open(p) as im:
            thumb = ImageOps.contain(ImageOps.exif_transpose(im).convert('RGB'), (190, 145))
            x,y=(i%5)*200,(i//5)*180
            sheet.paste(thumb, (x+(200-thumb.width)//2,y))
            draw.text((x+5,y+148), str(p.relative_to(root))[-34:], fill='#152c36')
    sheet.save(out / f'contact-sheet-{offset//40+1}.jpg', quality=90)
print(f'Created contact sheets for {len(paths)} images.')
