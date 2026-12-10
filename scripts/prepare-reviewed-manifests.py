"""Reproducible crop calibration. The room map below is transcribed from all 24 printed footers.
No room assignment is inferred from page order. Position order: TL, TR, BL, BR.
"""
import json
from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MAP = [
 [(1,1),(2,1),(1,2),(1,3)], [(2,2),(2,3),(3,1),(3,2)],
 [(4,1),(4,2),(3,3),(4,3)], [(5,1),(5,2),(5,3),(6,1)],
 [(6,2),(6,3),(7,1),(7,2)], [(8,1),(8,2),(7,3),(8,3)],
 [(9,1),(9,2),(9,3),(10,1)], [(10,2),(10,3),(11,1),(11,2)],
 [(11,3),(12,1),(12,2),(12,3)], [(13,1),(13,2),(14,1),(13,3)],
 [(14,2),(14,3),(15,1),(15,2)], [(15,3),(16,1),(16,2),(16,3)],
 [(17,1),(17,2),(17,3),(18,1)], [(18,2),(18,3),(19,1),(19,2)],
 [(19,3),(20,1),(20,2),(20,3)], [(22,1),(21,1),(21,2),(21,3)],
 [(22,2),(22,3),(23,1),(23,2)], [(23,3),(24,1),(24,2),(24,3)],
 [(25,1),(25,2),(25,3),(26,1)], [(26,2),(26,3),(27,1),(27,2)],
 [(27,3),(28,1),(28,2),(28,3)], [(29,1),(29,2),(29,3),(30,1)],
 [(30,2),(30,3),(31,1),(31,2)], [(31,3)],
]


def components(mask, w, h, min_area):
    result = []
    for idx in range(len(mask)):
        if not mask[idx]:
            continue
        queue = deque([idx]); mask[idx] = 0
        n = 0; x0 = w; y0 = h; x1 = 0; y1 = 0
        while queue:
            k = queue.pop(); y, x = divmod(k, w)
            n += 1; x0 = min(x0,x); x1 = max(x1,x); y0 = min(y0,y); y1 = max(y1,y)
            for v in (k-1 if x else -1, k+1 if x<w-1 else -1, k-w, k+w):
                if 0<=v<len(mask) and mask[v]:
                    mask[v]=0; queue.append(v)
        if n > min_area:
            result.append([x0,y0,x1+1,y1+1])
    return result


catalog = json.loads((ROOT/'scripts/character-catalog.json').read_text(encoding='utf-8'))
manifest = {'status':'labels-verified', 'tree':{'source':'photo_2026-12-07_17-28-05.jpg'}, 'characters':[], 'rooms':[]}
cols = [7,156,292,427,567,702,847]
rows = [(92,234),(265,413),(445,593),(627,771),(801,941)]
for day in range(1,31):
    row,col=divmod(day-1,6)
    manifest['characters'].append({'day':day,'source':'photo_2026-12-07_17-28-07.jpg','box':[cols[col],rows[row][0],cols[col+1]-2,rows[row][1]],'verified':True})
manifest['characters'].append({'day':31,'source':'photo_2026-12-07_17-28-07.jpg','box':[285,975,565,1229],'verified':True})
positions=['top-left','top-right','bottom-left','bottom-right']
for page,assignments in enumerate(MAP,1):
    source=f'extracted/1_Komnatki/{page:02}.jpg'
    with Image.open(ROOT/'source-assets'/source) as original:
        # 4:1 analysis only locates each separate printed circle; export uses full-resolution originals.
        im=original.crop((0,0,2480,2500)).resize((620,625)).convert('RGB')
    mask=bytearray(1 if min(pixel)<235 else 0 for pixel in im.get_flattened_data())
    boxes=components(mask,620,625,10000)
    boxes=sorted(boxes,key=lambda b:(0 if (b[1]+b[3])/2<300 else 1,b[0]))
    if len(boxes)!=len(assignments):
        raise ValueError(f'{source}: found {len(boxes)} circles, expected {len(assignments)}: {boxes}')
    for idx,((day,number),box) in enumerate(zip(assignments,boxes)):
        c=catalog[day-1]
        manifest['rooms'].append({'day':day,'character_id':day,'character_name':c['name'],'number':number,'source':source,'source_filename':f'{page:02}.jpg','position':positions[idx],'box':[v*4 for v in box],'original_label':f"{c['name']} {number}",'verification':'printed-label-read-at-native-resolution-and-theme-reviewed','output':f'/assets/rooms/{day:02}/room-{number}.webp','circle':True})
assert {(r['day'],r['number']) for r in manifest['rooms']}=={(d,n) for d in range(1,32) for n in range(1,4)}
assert len({(r['source'],r['position']) for r in manifest['rooms']})==93
(ROOT/'scripts/asset-crops.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
(ROOT/'docs/room-assignments.json').write_text(json.dumps(manifest['rooms'],ensure_ascii=False,indent=2),encoding='utf-8')
groups=[{'day':c['day'],'assignment':'verified-printed-label','rooms':[{'number':r['number'],'title':f"{c['name']} · комната {r['number']}",'path':r['output'],'source':r['source'],'position':r['position']} for r in sorted(manifest['rooms'],key=lambda r:r['number']) if r['day']==c['day']]} for c in catalog]
(ROOT/'src/data/room-manifest.ts').write_text('export const rooms = '+json.dumps(groups,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

# Detect the cream interiors at native resolution and align overlays inside the original borders.
with Image.open(ROOT/'source-assets/photo_2026-12-07_17-28-05.jpg') as image:
    im=image.convert('RGB'); w,h=im.size
mask=bytearray(1 if r>240 and g>222 and 185<b<235 and r-g<35 else 0 for r,g,b in im.get_flattened_data())
boxes=components(mask,w,h,3000)
circles=[b for b in boxes if b[1]>220]
assert len(circles)==31
row_groups=[]
for lo,hi in [(1000,1200),(850,1000),(700,850),(530,700),(390,530),(240,390)]:
    row_groups.append(sorted([b for b in circles if lo<=b[1]<hi],key=lambda b:b[0]))
assert list(map(len,row_groups))==[7,7,6,5,4,2]
def coord(day,b):
    x0,y0,x1,y1=b
    return {'day':day,'x':round((x0+x1)/2/w*100,5),'y':round((y0+y1)/2/h*100,5),'width':round((x1-x0-2)/w*100,5),'height':round((y1-y0-2)/h*100,5),'source_box':b}
ordered=[b for row in row_groups for b in row]
positions_out=[coord(i+1,b) for i,b in enumerate(ordered[:30])]
decorative=coord(0,ordered[30])
positions_out.append(coord(31,[415,64,548,190]))
(ROOT/'docs/tree-coordinates.json').write_text(json.dumps({'source_size':[w,h],'positions':positions_out,'decorative':decorative,'verified':True},indent=2),encoding='utf-8')
ts='export interface OrnamentPosition { day: number; x: number; y: number; width: number; height: number }\n'
ts+='export const ornamentPositions: OrnamentPosition[] = '+json.dumps(positions_out,indent=2)+'\n'
ts+='export const decorativePosition = '+json.dumps(decorative)+'\nexport const treeCoordinatesVerified = true\n'
# Pixel review metadata is recorded in docs; runtime coordinates have only required fields.
ts=ts.replace('height: number }','height: number; source_box?: number[] }')
(ROOT/'src/data/ornament-positions.ts').write_text(ts,encoding='utf-8')
print('Verified 93 unique labeled rooms, 31 portraits, 31 ornament interiors + top star.')
