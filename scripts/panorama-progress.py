"""Resumable inventory and export of actual generated artwork. Never generates placeholders."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / 'src/data/panorama-manifest.json'
PROGRESS = ROOT / 'docs/panorama-progress.json'

def write_json(path, value):
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temp.replace(path)

def inventory(rows):
    previous = json.loads(PROGRESS.read_text(encoding='utf-8')) if PROGRESS.exists() else {}
    rooms = []
    for row in rows:
        generated = bool(row.get('generatedSource')) and '-gallery-' not in (row.get('panorama') or '')
        rooms.append({'id': row['id'], 'originalImage': row['originalImage'],
                      'state': 'generated-needs-sphere-review' if generated else 'awaiting-generation',
                      'generatedSource': row.get('generatedSource'),
                      'title': row['title']})
    return {**previous, 'total': len(rows), 'generated': sum(r['state'] != 'awaiting-generation' for r in rooms),
            'remaining': sum(r['state'] == 'awaiting-generation' for r in rooms), 'rooms': rooms}

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--room')
parser.add_argument('--source', type=Path)
parser.add_argument('--prompt-file', type=Path)
parser.add_argument('--blocked')
parser.add_argument('--jobs', action='store_true')
parser.add_argument('--source-latest-since', type=float)
parser.add_argument('--reexport', action='store_true')
args = parser.parse_args()
rows = json.loads(MANIFEST.read_text(encoding='utf-8'))
if args.jobs:
    jobs = []
    for row in rows:
        if row.get('generatedSource') and '-gallery-' not in (row.get('panorama') or ''):
            continue
        prompt = f'''Use case: illustration-story. Asset: ONE seamless 2:1 equirectangular 360-degree magical room interior panorama for room {row['id']} ({row['title']}).
Input image 1 is the original room illustration and the authoritative subject reference. Preserve its exact room purpose, palette, recognizable furniture, decorations, materials, window style, lighting and magical fairytale atmosphere. Expand this specific room into a continuous coherent interior surrounding the camera: front, left wall, right wall, rear wall, complete ceiling above and floor below. Furnish the unseen sides with different complementary objects fitting the original theme, without duplicating or mirroring furniture. Make this a rich full environment with intricate painterly textures, soft luminous lighting, tactile fabrics and detailed woodwork. It must feel as beautiful and carefully illustrated as the original.
Input image 2 is ONLY the existing Tilli panorama as a quality and spherical layout reference. Do not copy its bedroom, bed, star theme or colors into this room.
Projection: true full spherical equirectangular panorama, 360 degrees horizontal and 180 degrees vertical, exact 2:1 canvas, ideally 4096x2048. Camera at the center of the room. Horizon at half image height. Ceiling and floor progressively converge at the zenith and nadir. Left and right edges must join seamlessly with matching continuous architecture and lighting; place quiet continuous wall at the boundary. Center the original focal furnishings at longitude zero (image center). Keep perspective coherent around the entire sphere.
No circular border, no collage, no panels, no framed copy of the original room on a wall, no empty geometric placeholder architecture, no text, no watermark, no characters. Output one complete high-detail illustrated panorama and save the generated file.'''
        prompt_file = ROOT / f"source-assets/panoramas/{row['characterId']:02}-room-{row['roomNumber']}.prompt.txt"
        prompt_file.parent.mkdir(parents=True, exist_ok=True)
        prompt_file.write_text(prompt, encoding='utf-8')
        jobs.append({'id': row['id'], 'prompt': prompt, 'promptFile': str(prompt_file),
                     'reference': str(ROOT / 'public' / row['originalImage'].lstrip('/'))})
    print(json.dumps(jobs, ensure_ascii=True))
    raise SystemExit(0)
if args.room:
    row = next(r for r in rows if r['id'] == args.room)
    if not args.reexport and row.get('generatedSource') and '-gallery-' not in (row.get('panorama') or ''):
        raise SystemExit(f"Skip {args.room}: generated artwork already registered")
    if args.source_latest_since is not None:
        candidates = [p for p in (Path.home() / '.codex/generated_images').rglob('*.png')
                      if p.stat().st_mtime >= args.source_latest_since]
        if not candidates:
            raise SystemExit('Generation returned no newly saved PNG; refusing to reuse another room output')
        args.source = max(candidates, key=lambda p: p.stat().st_mtime)
    if not args.source:
        if args.reexport and row.get('generatedSource'):
            args.source = ROOT / row['generatedSource']
        else:
            parser.error('--source is required with --room')
    with Image.open(args.source) as opened:
        image = opened.convert('RGB')
    if image.width != 2 * image.height:
        raise SystemExit('Source must be native 2:1; refusing to stretch or crop artwork')
    day, number = row['characterId'], row['roomNumber']
    source = ROOT / f'source-assets/panoramas/{day:02}-room-{number}.png'
    source.parent.mkdir(parents=True, exist_ok=True)
    if args.source.resolve() != source.resolve():
        shutil.copy2(args.source, source)
    if args.prompt_file and args.prompt_file.resolve() != source.with_suffix('.prompt.txt').resolve():
        shutil.copy2(args.prompt_file, source.with_suffix('.prompt.txt'))
    dest = ROOT / f'public/assets/panoramas/{day:02}'
    dest.mkdir(parents=True, exist_ok=True)
    native_size = list(image.size)
    enhanced = ROOT / f"artifacts/panorama-finishing/{row['id']}-2x.png"
    finishing = 'Lanczos WebP exports; 4096 variant is presentation upscaling when native generation is smaller.'
    if enhanced.exists():
        with Image.open(enhanced) as neural:
            image = Image.blend(image.resize(neural.size, Image.Resampling.LANCZOS), neural.convert('RGB'), .4)
        finishing = 'Real-ESRGAN animevideov3 2x, 40% source blend, matching the existing Tilli pipeline; 4096 includes final presentation resampling.'
        pixels = np.asarray(image).astype(np.float32)
        height, width = pixels.shape[:2]
        for x in range(24):
            weight = (1 - x / 24) ** 2
            average = (pixels[:, x] + pixels[:, -1 - x]) / 2
            pixels[:, x] = pixels[:, x] * (1 - weight) + average * weight
            pixels[:, -1 - x] = pixels[:, -1 - x] * (1 - weight) + average * weight
        for y in range(12):
            weight = (1 - y / 12) ** 2
            for index in (y, height - 1 - y):
                pixels[index] = pixels[index] * (1 - weight) + pixels[index].mean(axis=0) * weight
        image = Image.fromarray(np.clip(pixels, 0, 255).astype('uint8'))
        row['seamTreatment'] = '24-pixel wrap band and 12-row pole convergence at neural resolution, matching Tilli; geometric seam review remains pending.'
    variants = []
    for width in (2048, 4096):
        out = dest / f'room-{number}-{width}.webp'
        image.resize((width, width // 2), Image.Resampling.LANCZOS).save(out, 'WEBP', quality=91, method=6)
        variants.append({'width': width, 'height': width // 2, 'path': '/' + out.relative_to(ROOT / 'public').as_posix(),
                         'bytes': out.stat().st_size, 'sha256': hashlib.sha256(out.read_bytes()).hexdigest()})
    row.update(panorama=variants[0]['path'], variants=variants, status='ready-for-review',
               generatedSource=source.relative_to(ROOT).as_posix(), nativeGenerationSize=native_size,
               sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
               initial={'yaw': 0, 'pitch': -5, 'zoom': 18},
               provenance='AI-created spherical room expansion using the original illustration as visual reference. Unseen architecture is newly generated. Spherical seam and pole review pending.',
               localEnhancement=finishing)
    write_json(MANIFEST, rows)
    write_json(ROOT / 'docs/panorama-manifest.json', rows)
progress = inventory(rows)
if args.room:
    progress.pop('generationBlocker', None)
if args.blocked:
    progress['generationBlocker'] = args.blocked
write_json(PROGRESS, progress)
print(json.dumps({k: progress[k] for k in ('total', 'generated', 'remaining')}))
