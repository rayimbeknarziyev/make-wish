"""Stage improved BiRefNet mattes, retaining reviewed originals for later comparison.
Does not publish or approve assets. CPU memory arenas are disabled for bounded reuse.
"""
import gc,json
from pathlib import Path
from PIL import Image,ImageDraw
import onnxruntime as ort
from rembg import new_session,remove
root=Path(__file__).resolve().parent.parent
work=root/'artifacts/enhancement';stage=work/'release/characters'
out=work/'matte-candidates';out.mkdir(exist_ok=True)
opts=ort.SessionOptions();opts.intra_op_num_threads=2;opts.inter_op_num_threads=1
opts.enable_cpu_mem_arena=False;opts.enable_mem_pattern=False
session=new_session('birefnet-general-lite',providers=['CPUExecutionProvider'],sess_opts=opts)
catalog=json.loads((root/'scripts/character-catalog.json').read_text(encoding='utf-8'))
for c in catalog:
 target=out/f'{c["day"]:02}.png'
 if not target.exists():
  sample=work/f'samples/sprite-biref-{c["day"]:02}.png'
  if sample.exists():
   Image.open(sample).save(target)
  else:
   source=stage/f'{c["day"]:02}-{c["slug"]}-768.webp'
   result=remove(Image.open(source),session=session);result.save(target);del result;gc.collect()
 print('Matte candidate',c['day'],flush=True)
for start in range(0,31,8):
 sheet=Image.new('RGB',(1600,4*260),'#193643');draw=ImageDraw.Draw(sheet)
 for i,c in enumerate(catalog[start:start+8]):
  x=i%2*800;y=i//2*260;draw.text((x+8,y+4),f'{c["day"]}: retained matte / BiRefNet candidate',fill='white')
  old=Image.open(stage/f'{c["day"]:02}-{c["slug"]}-sprite-768.webp');new=Image.open(out/f'{c["day"]:02}.png')
  for j,im in enumerate([old,new]):
   im.thumbnail((370,230));sheet.paste(im,(x+j*400,y+25),im)
 sheet.save(work/f'review-pages/matte-review-{start//8+1:02}.webp',quality=92)
print('Inspect matte comparison pages before selecting any replacement.')
