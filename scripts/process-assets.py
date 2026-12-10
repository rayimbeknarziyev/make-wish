"""Inspect original assets, safely extract rooms, then apply reviewed, explicit crop boxes."""
import json
import shutil
import zipfile
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'source-assets'
EXPECTED = ['photo_2026-12-07_17-28-07.jpg', 'photo_2026-12-07_17-28-05.jpg', '1_Komnatki.zip']


def safe_extract(archive, destination):
    destination = destination.resolve()
    with zipfile.ZipFile(archive) as z:
        infos = z.infolist()
        if len(infos) > 2000 or sum(i.file_size for i in infos) > 1_000_000_000:
            raise ValueError('Archive exceeds safety limits')
        for i in infos:
            target = (destination / i.filename.replace('\\', '/')).resolve()
            if not target.is_relative_to(destination) or ((i.external_attr >> 16) & 0o170000) == 0o120000:
                raise ValueError(f'Unsafe archive entry: {i.filename}')
            if i.file_size > 100_000_000 or i.file_size / max(1, i.compress_size) > 300:
                raise ValueError(f'Unsafe compression ratio: {i.filename}')
        z.extractall(destination)


def crop(entry, output):
    source = (SOURCE / entry['source']).resolve()
    if not source.is_relative_to(SOURCE.resolve()):
        raise ValueError('Source outside source-assets')
    with Image.open(source) as original:
        image = ImageOps.exif_transpose(original).convert('RGB')
        box = entry.get('box', [0, 0, image.width, image.height])
        if len(box) != 4 or not (0 <= box[0] < box[2] <= image.width and 0 <= box[1] < box[3] <= image.height):
            raise ValueError(f'Invalid crop: {entry}')
        image = image.crop(box)
        if entry.get('circle'):
            image = image.convert('RGBA')
            mask = Image.new('L', image.size, 0)
            ImageDraw.Draw(mask).ellipse((0, 0, image.width-1, image.height-1), fill=255)
            image.putalpha(mask)
        image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
        output.parent.mkdir(parents=True, exist_ok=True)
        image.save(output, 'WEBP', quality=88, method=6)


def main():
    SOURCE.mkdir(exist_ok=True)
    for name in EXPECTED:
        if not (SOURCE / name).exists() and (ROOT / name).exists():
            shutil.copy2(ROOT / name, SOURCE / name)
    missing = [name for name in EXPECTED if not (SOURCE / name).exists()]
    if missing:
        print('Missing source artwork: ' + ', '.join(missing))
        return 1
    safe_extract(SOURCE / EXPECTED[2], SOURCE / 'extracted')
    inventory = []
    for path in SOURCE.rglob('*'):
        if path.suffix.lower() in ['.jpg', '.jpeg', '.png', '.webp']:
            with Image.open(path) as image:
                image.verify()
            with Image.open(path) as image:
                inventory.append({'path': str(path.relative_to(SOURCE)), 'size': image.size, 'format': image.format})
    (SOURCE / 'inventory.json').write_text(json.dumps(inventory, indent=2), encoding='utf-8')
    manifest = json.loads((ROOT / 'scripts/asset-crops.json').read_text(encoding='utf-8'))
    catalog = json.loads((ROOT / 'scripts/character-catalog.json').read_text(encoding='utf-8'))
    if not manifest['tree'] or len(manifest['characters']) != 31 or len(manifest['rooms']) != 93:
        print('Inventory created. Review source contact sheets and fill all explicit crops before processing.')
        return 1
    for entry in manifest['characters']:
        c = catalog[entry['day'] - 1]
        crop(entry, ROOT / ('public' + c['portrait']))
    for entry in manifest['rooms']:
        crop(entry, ROOT / f"public/assets/rooms/{entry['day']:02}/room-{entry['number']}.webp")
    crop(manifest['tree'], ROOT / 'public/assets/backgrounds/christmas-tree.webp')
    with Image.open(ROOT / 'public/assets/characters/01-tilli.webp') as icon:
        for size in [192, 512]:
            ImageOps.pad(icon, (size, size), color='#0c2938').save(ROOT / f'public/icon-{size}.png')
    status = {'ready': True, 'characterCount': 31, 'roomCount': 93, 'treeVerified': True, 'missing': []}
    (ROOT / 'src/data/asset-status.json').write_text(json.dumps(status), encoding='utf-8')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
