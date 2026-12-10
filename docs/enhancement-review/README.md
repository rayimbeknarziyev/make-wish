# AI enhancement visual review

Reviewed 10 December 2026. All 125 original-source comparisons were inspected before enabling the new assets. Each panel labels source interpolation (left) and local neural super-resolution with conservative source blending (right). Source artwork is preserved.

- [Before/after page 01](page-01.webp)
- [Before/after page 02](page-02.webp)
- [Before/after page 03](page-03.webp)
- [Before/after page 04](page-04.webp)
- [Before/after page 05](page-05.webp)
- [Before/after page 06](page-06.webp)
- [Before/after page 07](page-07.webp)
- [Before/after page 08](page-08.webp)
- [Before/after page 09](page-09.webp)
- [Before/after page 10](page-10.webp)
- [Before/after page 11](page-11.webp)
- [Before/after page 12](page-12.webp)
- [Before/after page 13](page-13.webp)
- [Before/after page 14](page-14.webp)
- [Before/after page 15](page-15.webp)
- [Before/after page 16](page-16.webp)

Final transparent sprites: [1–12](final-sprites-01.webp), [13–24](final-sprites-13.webp), [25–31](final-sprites-25.webp).

The four `matte-review-*.webp` pages show why the original masks were refined and where model-only mattes dropped accessories. Explicit preservation choices are stored in [the matte audit](../enhanced-sprite-mattes.json). Some tiny pale boundary fragments remain; no flawless manual redrawing is claimed.

See [the pipeline guide](../IMAGE_ENHANCEMENT.md) and [source/output manifest](../enhancement-manifest.json). Browser screenshots and executed test results are recorded below after the final test run.

## Executed verification

- Local Intel Iris Xe Vulkan inference completed for all 125 original-source assets.
- 438 WebP variants decoded and matched recorded file hashes/dimensions; 156 canonical image references resolve.
- All original JPG hashes remained unchanged, all original 125 fallback assets remain present, and all 93 room assignments remain unique.
- PyTorch CPU inference passed both small-tile and full-portrait tests.
- ESLint, TypeScript, 40 unit tests and the production build passed.
- Production-preview Playwright suite: **15/15 passed**, including the real Supabase family workflow, enhanced-image selection, original-image fallback, seven viewport widths, all three Тилли scenes, reduced motion, pairing, approval, gifts/refunds and revocation.
- Browser screenshots were visually inspected: [desktop tree](browser/home-1440.webp), [mobile tree](browser/home-390.webp), [Тилли](browser/v2-tilli-before.webp), [living room](browser/v2-tilli-room-1-restored.webp), [bedroom](browser/v2-tilli-room-2-restored.webp), [observatory](browser/v2-tilli-room-3-restored.webp), [mobile room](browser/v2-room-390.webp), [Santa](browser/v2-santa-appearance.webp).

New responsive exports total 89.57 MiB on disk, spread across 438 independent files; this collection is not downloaded as one bundle. The shared image index adds approximately 3.44 kB gzip to the production JavaScript. Native browser variant selection and route/lazy loading control image transfer. There is no browser model download or runtime AI computation.

The existing Supabase schema and canonical database asset paths were retained; no new migration is needed for the responsive asset lookup. This change does not deploy the website to hosting. Source-resolution limitations and conservative matte remnants are documented in the guide.
