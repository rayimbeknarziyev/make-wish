# Local AI artwork enhancement

The pipeline reads the preserved original JPGs using `scripts/asset-crops.json`: 31 portraits from the original character sheet, 93 individually label-verified room crops from the 24 original print sheets, and the original tree. It never reads previously compressed WebP RGB as the enhancement input or overwrites the source artwork. Transparent mattes are reviewed separately: BiRefNet general-lite improves 30 silhouettes; the previously reviewed Тилли mask is retained because the new mask introduced a small body hole. Explicit reviewed accessory regions restore details that segmentation discarded.

## Models and processing

Official [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) models run locally through the [portable ncnn/Vulkan release](https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.5.0). This workstation uses Intel Iris Xe Vulkan acceleration. No image-generation API, browser inference, face-restoration network, paid service or production server is involved.

- Portraits: `realesrgan-x4plus-anime`, genuine 4× neural inference, then 55% AI / 45% source interpolation blend.
- Rooms/tree: `realesr-animevideov3`, genuine 2× neural inference, then 45% AI / 55% source interpolation blend.
- No added unsharp mask, invented layers, re-drawn furniture or generative scene replacement. The blend limits texture smoothing and retains original colors and layout.
- Portrait exports: 128/256/768 pixels on the long edge. Sprites: 384/768, plus 1024 for Santa. Most original portraits are only about 133–150 pixels across, so their native 4× inference is around 532–600 pixels. Exporting these at 768 includes an explicitly disclosed final Lanczos presentation resize; it does **not** mean an 8× neural model or recovered 768-pixel source detail. Santa's larger source supports a 1024 export after 4× inference.
- Room exports: 640/1024 and 1600–2048 on the long edge, according to native crop size. Tree: 960/1600/2560 long edge, retaining its original 3:4 aspect ratio.
- High-quality WebP uses quality 92 for illustrations and 94 for transparent sprites. BiRefNet/retained reviewed alpha is resampled with Lanczos; the super-resolution model does not invent alpha detail. Some source-resolution matte halos remain possible, especially for pale/cloud characters. Enhancement cannot recover information absent from the original source.

Super-resolution predicts plausible edges and texture. It is not evidence of recovered historical detail, and cannot guarantee every tiny mark matches an unavailable high-resolution original. Before/after sheets must be inspected for identity, expression, clothing, accessory, color, room geometry and tree-frame drift. Keep the original fallback for an unacceptable result.

## Reproduce and review

```powershell
pip install -r scripts/requirements.txt
powershell -File scripts/setup-enhancement.ps1
python scripts/enhance-assets.py
python scripts/review-enhancement.py
```

The official binary archive is SHA-256 pinned in the setup script. Inference logs, intermediate PNGs, comparisons and staged exports stay under ignored `artifacts/enhancement/`. Processing is sequential and tiled (128-pixel tiles), limiting memory and avoiding GPU contention. Completed neural PNGs are cached; changed source crop pixels invalidate their cache. Interruptions can be resumed by rerunning the command. `--limit 3` supports a small trial; omit the limit for all 125 assets.

Inspect **all** comparison pages and transparent sprite contact sheets before publishing. Each comparison explicitly labels ordinary source interpolation and AI-plus-source output. Approval file `artifacts/enhancement/review.json` maps each job key to `{ "status": "accepted", "inference_sha256": "the exact reviewed inference hash", "outputs_sha256": "SHA-256 of concatenated variant SHA-256 strings" }`. Do not auto-approve uninspected results. `--publish` requires all 125 approvals and matching inference/rendered-output hashes. It then writes separate `public/assets/enhanced/` files, the frontend index and `docs/enhancement-manifest.json`. Existing artwork and canonical room paths remain available.

```powershell
python scripts/enhance-assets.py --publish
python scripts/validate-enhancement.py
npm run lint
npm run test
npm run build
```

The manifest records original source filename/SHA-256, exact crop, native dimensions, model, scale, backend, conservative blend, neural output hash and every responsive output's dimensions/size/hash. `EnhancedImage` uses this index and native `srcset`/`sizes`; missing enhanced assets fall back to the existing image. High-resolution rooms are requested only on their lazy-loaded route. Small ornament portraits use small variants. Database paths, printed-label assignments and ornament coordinates remain unchanged.

## CPU fallback

The bundled Vulkan executable was tested with `-g -1` and rejected CPU mode. The pipeline therefore includes a separate, actual PyTorch CPU SRVGGNetCompact implementation rather than presenting ordinary resizing as a CPU AI fallback.

```powershell
pip install -r scripts/requirements-enhancement-cpu.txt
Invoke-WebRequest 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-animevideov3.pth' -OutFile artifacts/enhancement/tools/realesr-animevideov3.pth
python scripts/enhance-assets.py --backend cpu --limit 1
```

Official CPU weight SHA-256: `b8a8376811077954d82ca3fcf476f1ac3da3e8a68a4f4d71363008000a18b75d`. The CPU fallback uses the official 4× SRVGG weights, strict checkpoint loading, RGB input, 128-pixel tiles with 20-pixel overlap and four CPU threads. Its neural architecture is derived from Real-ESRGAN's BSD-3-Clause implementation. Both a 32×32 → 128×128 smoke test and full 147×142 → 588×568 portrait neural inference were executed successfully on this workstation. The full 125-image collection uses Vulkan, not CPU. CPU output may differ from the default GPU models/scales and needs its own visual review before publication.

Original upstream code/model licensing applies; preserve upstream notices when redistributing the development tools. Runtime assets remain derived from the user's supplied artwork.

## Transparent-matte refinement

With `scripts/requirements-sprites.txt` installed, run `python scripts/refine-enhanced-sprites.py` after the color inference batch. It stages 31 BiRefNet general-lite candidates and old/new comparison pages. CPU thread counts are limited and memory arenas/pattern caching are disabled: an unrestricted initial test exhausted memory, so this bounded configuration was used for the completed batch.

Inspect every candidate. `artifacts/enhancement/matte-review.json` explicitly selects masks, accessory preservation regions/polygons and narrowly reviewed cleanup regions. `python scripts/select-enhanced-mattes.py` rebuilds the sprite RGB directly from the original crop and raw neural result (not from a recompressed sprite), applies these choices, refreshes variant hashes and creates final sprite contact sheets. Inspect these again before signing the output fingerprints and publishing. `docs/enhanced-sprite-mattes.json` preserves the decisions.

Rejected experiment: IS-Net anime removed parts of pale faces and cloud bodies, so none of its masks are used. BiRefNet sometimes discarded detached accessories; reviewed regions restore Лучикс's prism/furnace, Перинка's basket, Мерцана's lantern, Песчинка's hourglass/box, Хрусталик's blue key and Радужка's brush/rainbow trail. Some translucent boundary areas and a small fragment of Эхоша's icy setting are conservatively retained; these are not claimed to be flawless hand-drawn high-resolution mattes.

## Completed run, 10 December 2026

All 125 assets were processed, visually reviewed and enabled through the frontend manifest. Outputs: **438 responsive WebP files**, 31 enhanced portraits, 31 transparent sprites, 93 room sets and one tree set. Validator: 125 unchanged source lineages, 156 image mappings, 438 matching decode/hash checks, 93 unique assignments. ESLint, TypeScript, 40 unit tests, production build and **15 production browser tests** passed.

See [all comparison sheets and browser screenshots](enhancement-review/README.md), [the complete source/output manifest](enhancement-manifest.json) and [explicit matte choices](enhanced-sprite-mattes.json). Development scripts and model binaries remain outside the production runtime. The original asset files and Supabase metadata are preserved.
