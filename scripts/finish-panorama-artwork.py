"""Cache the same local neural finishing used for Tilli, without touching live manifests.
Run while generation is active, then use panorama-progress.py --reexport to package caches.
"""
import json
import subprocess
import time
from pathlib import Path

root = Path(__file__).resolve().parent.parent
exe = root / 'artifacts/enhancement/tools/realesrgan/realesrgan-ncnn-vulkan.exe'
cache = root / 'artifacts/panorama-finishing'
cache.mkdir(parents=True, exist_ok=True)
assert exe.is_file(), 'The existing local Real-ESRGAN tool is missing'
initial = {'01-1', '01-2', '01-3', '02-1'}
while True:
    rows = json.loads((root / 'src/data/panorama-manifest.json').read_text(encoding='utf-8'))
    pending = [r for r in rows if r['id'] not in initial and r.get('generatedSource') and not (cache / f"{r['id']}-2x.png").exists()]
    for row in pending:
        out = cache / f"{row['id']}-2x.png"
        temporary = cache / f"{row['id']}-working.png"
        result = subprocess.run([str(exe), '-i', str(root / row['generatedSource']), '-o', str(temporary),
                                 '-m', str(exe.parent / 'models'), '-n', 'realesr-animevideov3',
                                 '-s', '2', '-t', '128', '-j', '1:1:1'], capture_output=True, timeout=600)
        (cache / f"{row['id']}.log").write_bytes(result.stdout + result.stderr)
        if result.returncode:
            raise RuntimeError(f"Neural finishing failed for {row['id']}; original generated artwork preserved")
        temporary.replace(out)
        print(f"Finished local neural detail pass: {row['id']}", flush=True)
    if len(list(cache.glob('*-2x.png'))) == 89:
        break
    time.sleep(5)
