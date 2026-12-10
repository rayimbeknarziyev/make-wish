import json
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parent.parent
catalog = json.loads((ROOT / 'scripts/character-catalog.json').read_text(encoding='utf-8'))
paths = [ROOT / ('public' + c['portrait']) for c in catalog]
paths += [ROOT / f'public/assets/rooms/{d:02}/room-{n}.webp' for d in range(1, 32) for n in range(1, 4)]
paths += [ROOT / 'public/assets/backgrounds/christmas-tree.webp']
missing = [str(p.relative_to(ROOT)) for p in paths if not p.is_file()]
for p in paths:
    if p.is_file():
        with Image.open(p) as image:
            image.verify()
manifest=json.loads((ROOT/'docs/room-assignments.json').read_text(encoding='utf-8'))
assert len(manifest)==93
assert len({(r['source'],r['position']) for r in manifest})==93
assert {(r['day'],r['number']) for r in manifest}=={(d,n) for d in range(1,32) for n in range(1,4)}
assert all(r['verification']=='printed-label-read-at-native-resolution-and-theme-reviewed' for r in manifest)
coordinates=json.loads((ROOT/'docs/tree-coordinates.json').read_text())
report = {'expected': len(paths), 'present': len(paths)-len(missing), 'missing': missing, 'treeAlignmentVerified': coordinates['verified'], 'roomAssignmentsVerified':93, 'duplicateAssignments':0}
(ROOT / 'docs/asset-validation.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps(report, indent=2))
raise SystemExit(1 if missing else 0)
