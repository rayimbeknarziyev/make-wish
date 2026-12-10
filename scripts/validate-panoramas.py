"""Check every room association and exported panorama without asserting artistic approval."""
import hashlib
import json
import argparse
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--require-complete', action='store_true')
args = parser.parse_args()
manifest = json.loads((root / 'src/data/panorama-manifest.json').read_text(encoding='utf-8'))
assert len(manifest) == 93
assert {(r['characterId'], r['roomNumber']) for r in manifest} == {(d, n) for d in range(1, 32) for n in range(1, 4)}
assert len({r['id'] for r in manifest}) == 93
generated = 0
source_hashes = set()
for room in manifest:
    assert (root / 'public' / room['originalImage'].lstrip('/')).is_file(), room['id']
    assert room['projection'] == 'equirectangular', room['id']
    assert room['panorama'] in [v['path'] for v in room['variants']], room['id']
    for variant in room['variants']:
        path = root / 'public' / variant['path'].lstrip('/')
        assert path.stat().st_size == variant['bytes'], str(path)
        assert hashlib.sha256(path.read_bytes()).hexdigest() == variant['sha256'], str(path)
        with Image.open(path) as image:
            assert image.format == 'WEBP' and image.size == (variant['width'], variant['height']), str(path)
            assert image.width == 2 * image.height, str(path)
            image.verify()
    if room.get('generatedSource') and '-gallery-' not in room['panorama']:
        generated += 1
        assert {v['width'] for v in room['variants']} == {2048, 4096}, room['id']
        source = root / room['generatedSource']
        assert source.is_file(), room['id']
        checksum = hashlib.sha256(source.read_bytes()).hexdigest()
        assert checksum == room['sourceSha256'], room['id']
        assert checksum not in source_hashes, f"Duplicate generated artwork: {room['id']}"
        source_hashes.add(checksum)
assert manifest == json.loads((root / 'docs/panorama-manifest.json').read_text(encoding='utf-8'))
if args.require_complete:
    assert generated == 93, f'{93 - generated} rooms still require generated artwork'
    assert all('Real-ESRGAN' in r.get('localEnhancement', '') for r in manifest if r['id'] not in {'01-1', '01-2', '01-3', '02-1'}), 'New artwork still requires neural finishing exports'
print(json.dumps({'associations': 93, 'generatedArtworks': generated, 'galleryFallbacksStillAwaitingArtwork': 93 - generated, 'filesAndHashesValid': True}))
