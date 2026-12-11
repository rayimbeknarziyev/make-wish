import { readFileSync, writeFileSync } from 'node:fs'

// Preserve the original drawing at its native resolution. The previous raster
// crop started at y=92 and removed the top of Zvenka's hair and bow.
// A self-contained SVG viewport restores the missing source pixels without
// generating new artwork or depending on source-assets at runtime.
const sheet = readFileSync(
  new URL('../source-assets/photo_2026-12-07_17-28-07.jpg', import.meta.url),
).toString('base64')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="133" height="158" viewBox="292 76 133 158">
  <title>Звенька — полная иллюстрация</title>
  <defs><clipPath id="portrait"><path d="M294 104Q294 80 318 80H388Q424 80 424 112V216Q424 234 406 234H312Q294 234 294 216Z"/></clipPath></defs>
  <image width="853" height="1280" clip-path="url(#portrait)" href="data:image/jpeg;base64,${sheet}"/>
</svg>
`
writeFileSync(
  new URL('../public/assets/characters/03-zvenka-full.svg', import.meta.url),
  svg,
)
