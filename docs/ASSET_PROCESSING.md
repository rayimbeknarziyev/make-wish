# Original artwork and verification

Original files are preserved both at the project root and under ignored `source-assets/`. They are never in `dist/`. The character collection is `photo_2026-12-07_17-28-07.jpg` (853 × 1280). The tree is `photo_2026-12-07_17-28-05.jpg` (960 × 1280). The ZIP contains 24 print sheets at 2480 × 3508: 23 with four circular room illustrations, one with one, totaling 93.

Every footer was inspected at native pixel resolution; `artifacts/full-resolution-room-labels.png` records those crops. All 24 pages were also viewed to check visual themes. There are no unreadable or provisional labels. Footer reading order is top-left, top-right, bottom-left, bottom-right. Labels override any assumption of consecutive triples. Examples: page 01 top-right belongs to Облачун; page 03 bottom-left belongs to Звенька; page 10 bottom-left belongs to Шёпотик; page 16 top-left belongs to Клубочка.

The explicit mapping is in `scripts/prepare-reviewed-manifests.py`. The detailed editable manifest `scripts/asset-crops.json` and audit copy `docs/room-assignments.json` contain source filename, quadrant, original pixel crop, character name/ID, room number, printed label, verification, and output path. The resulting frontend manifest is `src/data/room-manifest.ts`. `character_rooms` stores this same provenance.

```powershell
python -m pip install -r scripts/requirements.txt
python scripts/process-assets.py
python scripts/prepare-reviewed-manifests.py
python scripts/process-assets.py
python scripts/validate-assets.py
python scripts/create-contact-sheet.py
python scripts/create-grouped-contact-sheet.py
```

On first use, process-assets extracts and inventories originals, then requires reviewed crop data. Extraction checks traversal, symlinks, size and compression limits. Crops always read native-resolution originals, preserve aspect ratio, and export WebP. Circular room exteriors are masked transparently; no neighboring illustrations or footer text are retained. Grouped review sheets show each portrait with exactly its own three rooms and source attribution.

The tree has 31 circles plus the top star. Characters 1–29 occupy bottom rows in reading order. Character 30 occupies the left circle of the highest circular row; its right circle is the decorative progress counter. Character 31 occupies the star. `docs/tree-coordinates.json` preserves measured inner bounds; `src/data/ornament-positions.ts` uses normalized percentages. Keep the image and overlay in the same 3:4 container. Review browser screenshots at every required width after changing these values.

Room illustrations already include furnishings. Restoration uses filters and overlays on the same images; there are no separate before/after source images. No characters or rooms were generated or replaced with stock artwork.

## V2 transparent sprites and scene metadata

`pip install -r scripts/requirements-sprites.txt` installs Pillow and rembg CPU support. `prepare-character-sprites.py` creates initial native-resolution u2netp cutouts; `repair-reviewed-sprites.py` applies reviewed conservative masks to the 18 destructive segmentations. Original portraits are preserved. Review all contact sheets after regenerating; pale residual edges are documented, not silently called perfect cutouts. `scripts/character-sprites.json` is the editable manifest. The u2netp model is downloaded by rembg from its upstream model release; no unrelated generated artwork is used.

`src/data/room-scenes.json` and `docs/room-scene-audit.json` contain all 93 source/position/title/placement/environment records. They preserve the printed-label assignments. Fireplace coordinates were visually recalibrated against all 31 living rooms. `prepare-v2-scenes.py` also writes migration 005: never use regeneration to change an already-applied migration; add a new migration if database titles need further changes.

## AI super-resolution upgrade

See [IMAGE_ENHANCEMENT.md](IMAGE_ENHANCEMENT.md). The enhancement pipeline uses original JPG RGB, exact verified crops and local Real-ESRGAN inference. It publishes separate responsive variants through `EnhancedImage`; original fallback files remain untouched. `docs/enhancement-manifest.json` records source lineage, model/scale/blend and exported hashes. Transparent matte candidates are staged and visually reviewed separately.
