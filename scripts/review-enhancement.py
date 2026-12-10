"""Create comparison pages from completed batches, without approving their contents."""
from pathlib import Path
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parent.parent
folder=root/'artifacts/enhancement'
files=sorted((folder/'comparisons').glob('*.webp'))
pages=folder/'review-pages';pages.mkdir(exist_ok=True)
for start in range(0,len(files),8):
 group=files[start:start+8];sheet=Image.new('RGB',(1320,4*410),'#193643');draw=ImageDraw.Draw(sheet)
 for i,p in enumerate(group):
  im=Image.open(p);im.thumbnail((660,380));x=(i%2)*660;y=(i//2)*410
  draw.text((x+8,y+3),p.stem,fill='white');sheet.paste(im,(x,y+24))
 sheet.save(pages/f'page-{start//8+1:02}.webp',quality=92)
print(f'{len(files)} comparisons in {(len(files)+7)//8} review pages. No approvals written.')
