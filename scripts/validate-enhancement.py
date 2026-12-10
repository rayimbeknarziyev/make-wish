"""Validate published enhancement lineage, variants, alpha, assignments and originals."""
import hashlib,json
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parent.parent
rows=json.loads((root/'docs/enhancement-manifest.json').read_text(encoding='utf-8'))
index=json.loads((root/'src/data/enhanced-assets.json').read_text(encoding='utf-8'))
crops=json.loads((root/'scripts/asset-crops.json').read_text(encoding='utf-8'))
assert len(rows)==125 and len(index)==156
assert len({r['key'] for r in rows})==125
assert len({(r['day'],r['number']) for r in crops['rooms']})==93
count=0
for row in rows:
 source=root/'source-assets'/row['source']
 assert hashlib.sha256(source.read_bytes()).hexdigest()==row['source_sha256']
 assert row['review']=='accepted-after-visual-comparison'
 for v in row['variants']:
  path=root/('public'+v['path']);data=path.read_bytes()
  assert len(data)==v['bytes'] and hashlib.sha256(data).hexdigest()==v['sha256']
  with Image.open(path) as im:
   assert im.size==(v['width'],v['height']) and im.format=='WEBP'
   if '-sprite-' in v['path']:
    assert im.mode=='RGBA' and im.getchannel('A').getextrema()[0]==0
   count+=1
for original,item in index.items():
 assert (root/('public'+original)).exists(),'Original fallback missing'
 assert (root/('public'+item['src'])).exists()
print(f'PASS: 125 reviewed originals, 156 image references, {count} decoded/hashed responsive variants; source hashes intact; 93 assignments unique.')
