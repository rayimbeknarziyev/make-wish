# Snowy lavender fairy-tale theme

The global website now uses snow white `#F8F6FF`, soft lavender `#E8E1FA`,
icy lavender `#C9C5EF`, champagne gold `#E4C58B`, deep plum text `#403456`
and secondary text `#655D80`. Text-sized gold accents use a deeper bronze
for readability; borders and buttons retain the champagne tones.

## Exact supplied background

Source: `C:\Users\user\Downloads\Qorli ertak saroyi manzarasi.png`.
An original local copy is retained at `source-assets/winter-fairytale-reference.png`.
The deployed asset is `public/assets/backgrounds/winter-fairytale.webp`.
No generated replacement artwork is used.

- Original dimensions: 1448 × 1086, preserved without enlargement.
- Original PNG: 2,648,526 bytes.
- Optimized WebP: 281,194 bytes, about 89% smaller.
- Encoding: Pillow WebP, quality 86, method 6; no changes to the illustration.
- Source SHA-256: `4E528E781E26E845EC38587FB6BBE15768E05AFDECBE0133495F47C465472124`.
- WebP SHA-256: `2FA2BE77B961EBB26C4ACC6FA169880535386C1A26079E0342194F6F4A14DCFA`.

The shell loads the image with high priority. A fixed, noninteractive layer uses
`object-fit: cover`, no tiling, and responsive positioning. Snow-white veils
keep the center readable without altering the image file. Its lower edge fades
into the page background. The original Christmas tree and character assets are
unchanged.

## UI and visual boundaries

`src/styles/global.css` defines the light tokens and native light form controls.
`src/styles/winter.css` styles navigation, public pages, translucent cards,
buttons, native dialogs/backdrops, forms, parent mission unlocking, adventure
pages, gift management, the shop, wallet and certificate. It retains the
existing mission-unlock layouts and portrait framing rules.

The theme uses explicit CSS scope boundaries and local dark tokens for
`.story-cinema`, `.story-loading`, `.immersive-room`, `.panorama-shell`,
`.cinematic-portal` and `.santa-cinematic`. Room routes do not mount the global
background image. Intro/finale, 360° interiors and Santa's cinematic keep their
authored visual treatment. Snow and golden star pulsing respect reduced-motion
and the existing animation preferences.

`index.html` and `public/manifest.webmanifest` use the light browser chrome color.

The authenticated visual checks also exposed a pre-existing Realtime collision
when the dashboard and cinematic preview both mount the same data hook.
`useAdventure.ts` and `useEconomy.ts` now give each mounted subscription a unique
topic, preventing one consumer from adding callbacks to or removing another's
subscribed channel. Table filters, query keys, ownership and database logic are
unchanged. The story test now waits for the asynchronous seen-state request
after dismissal before asserting persistence.

## Validation

Completed validation: typecheck and production build passed; 45 unit tests,
44 database checks, 37 economy checks and 58 browser tests passed. The single
remote live-family test was skipped. An additional production-preview run
passed 19 public/theme checks, skipping two development-only Auth fixtures.
The browser suite successfully opened all 93 panorama associations.

Run `npm run typecheck`, `npm test`, `npm run test:db`, `npm run test:economy`,
`npm run test:e2e` and `npm run build`.

`tests/e2e/light-theme.spec.ts` covers public forms and native dialogs, responsive
background loading, parent labels/controls, adventure, shop, wallet, gift editor,
rewards, reduced motion and isolated cinema/interiors. The authenticated visual
fixture uses mock network responses and does not write to a remote database.
The existing live-family test remains opt-in. The existing panorama suite opens
all 93 room associations and exercises 360° controls and fallback behavior.

Visual review screenshots are generated in `artifacts/light-theme/` at 390px
and 1440px. Existing public screenshots cover 320–1440px in `artifacts/home-*.png`.

## Release

No database changes, migrations, new environment variables or route changes.
Deploy through the existing Vercel workflow after review. This task does not
perform a deployment.
