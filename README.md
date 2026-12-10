# Magic Wish Star

**Потерявшаяся звезда желаний** is a Russian-language, 31-day Christmas adventure for children and parents. Each day reveals a character on the original illustrated tree. A real-life act of kindness, approved by the parent, restores three illustrated rooms and awards one star. All progress and permissions live in Supabase.

## V2 upgrade

The app now includes 31 living transparent character sprites, 93 fullscreen 2.5D room scenes, atomic candy rewards, a private parent-managed Santa shop, deadline-aware pricing, gift redemption/refunds and private fulfillment. See [the detailed V2 report](docs/V2_REPORT.md) and [visual review](docs/v2-screenshots/). Default earnings are 50 candies per room, 150 per approved mission and 4,650 across 31 missions.

## Run locally

Requires Node.js 22.12+ (Node 24 tested), npm, and Python 3.12+ for artwork tools.

```powershell
npm ci
Copy-Item .env.example .env.local
# Fill VITE_SUPABASE_URL and the frontend publishable key.
npm run dev
```

Open http://localhost:5173. This workspace already has `.env.local` configured for project `qdisekipeetudbojdqsk`; do not overwrite it unnecessarily. Never commit `.env.local` or store privileged Supabase credentials in a VITE variable.

## Features

![Original artwork tree](docs/screenshots/tree-desktop.webp)

See the [mobile view](docs/screenshots/tree-mobile.webp), [restored rooms](docs/screenshots/adventure-restored.webp), and [certificate](docs/screenshots/certificate.webp).

- Original Christmas tree with 30 character ornaments, a decorative progress ornament, and Дед Мороз inside the top star.
- All 31 original portraits and 93 original rooms exported to WebP. Every room is assigned by its printed Russian label, including mixed-character source sheets.
- Email/password parent login and registration, confirmation handling, password recovery, and PKCE callbacks.
- Multiple child profiles, server-controlled calendar dates and timezones, manual day opening, editable mission/dialogue/thanks and three room titles/messages.
- Temporary, hashed, single-use child-device pairing codes and device revocation using Supabase anonymous Auth.
- Mission submission, direct parent approval, idempotent star awards, approval reversal and confirmed progress reset.
- Realtime synchronization, reconnect refresh, typewriter dialogue, optional Russian browser speech, ambient music controls, snow, particles, confetti and sequential room restoration.
- Authoritative certificate eligibility with browser print/PDF styles.
- Responsive layouts, accessible navigation and dialogs, reduced-motion support, error states and private route gates.

## Local artwork enhancement

The offline Real-ESRGAN pipeline reads the original JPG crops and exports reviewed responsive WebP variants. It supports Intel/AMD/NVIDIA Vulkan inference and a tested PyTorch CPU fallback. Original artwork, room assignments and tree coordinates remain intact. See [the enhancement guide](docs/IMAGE_ENHANCEMENT.md) for reproduction, comparison review, source hashes and limitations.

## Technology

React 19, Vite 8, strict TypeScript 6, Tailwind 4, React Router 7, Motion, Supabase JS/PostgreSQL/Auth/Realtime, TanStack Query, Lucide, Canvas Confetti, React Hook Form, Zod, Vitest, Playwright, ESLint and Prettier. Versions are locked in `package-lock.json`; TypeScript 6 is used because the current ESLint TypeScript integration does not support TypeScript 7. Vercel hosts the static SPA. No dedicated backend server is needed.

## Project structure

```text
src/app/                 Providers and lazy route configuration
src/components/          Tree, layout, dialogs, loading/error UI
src/features/            Auth, storytelling and parent editors
src/pages/               Child, parent, pairing and certificate screens
src/hooks/               Authoritative queries, Realtime and countdown
src/services/            Typed RPC calls
src/data/                Public character, room and coordinate manifests
src/types/               Generated database schema and application contracts
supabase/migrations/     Reviewed incremental schema changes
supabase/seed.sql        Idempotent catalog/default story seed
public/assets/           Runtime WebP artwork only
source-assets/           Ignored, preserved original files
scripts/                 Reproducible asset and database tools
tests/                   Unit, database and browser verification
docs/                    Architecture, security, deployment and asset audit
artifacts/               Ignored review screenshots/contact sheets/test reports
```

## Supabase setup

This project uses the existing `https://qdisekipeetudbojdqsk.supabase.co` instance. Email confirmation remains enabled; anonymous Auth is enabled for paired child devices. Local callback/reset redirects use port 5173.

```powershell
npx supabase login
npx supabase link --project-ref qdisekipeetudbojdqsk
npx supabase migration list --remote
npx supabase db push --remote --include-seed --dry-run
npx supabase db push --remote --include-seed --yes
npx supabase db lint --remote
npx supabase gen types typescript --remote --schema public --output-format text
```

Use the CLI's secure prompt for privileged authentication. Inspect the existing schema before pushing. Never reset the remote database. For a fresh, empty project only, `supabase/setup.sql` combines all migrations and seed for the SQL Editor. It is not safe to rerun against an already initialized schema.

`src/types/database.types.ts` contains generated remote schema types; `rpc.types.ts` refines JSON RPC results for the UI. Realtime publication covers progress, missions, settings, child profiles and device bindings. All 20 public application tables have RLS. Family writes are only permitted through validated RPCs; future story text is excluded from public metadata and child reads. See [Database](docs/DATABASE.md) and [Security](docs/SECURITY.md).

## Parent and child usage

1. Register as a parent and confirm the email, or sign in.
2. Create a child using only a display name. Pick a convenient start date and timezone.
3. Edit the 31 age-appropriate missions and character dialogue in the parent cabinet.
4. Generate a pairing code under **Устройства**. Open `/pair` on the child's own device and enter it within ten minutes.
5. The child opens an available ornament and completes the real-life mission. The parent checks it personally and approves it.
6. The child receives the update without refreshing. Completed rooms and stars persist; reversing approval removes the reward.

## Artwork audit and processing

The tree is `photo_2026-12-07_17-28-05.jpg`; the character collection is `photo_2026-12-07_17-28-07.jpg`. `1_Komnatki.zip` contains 24 labeled print sheets, not 93 separate files. The source labels define all 93 room assignments.

```powershell
python -m pip install -r scripts/requirements.txt
python scripts/prepare-reviewed-manifests.py
python scripts/process-assets.py
python scripts/validate-assets.py
python scripts/create-grouped-contact-sheet.py
```

See [Asset processing](docs/ASSET_PROCESSING.md), [all 93 assignments](docs/room-assignments.json), and [tree coordinates](docs/tree-coordinates.json). `scripts/asset-crops.json` is editable; rerunning the preparation script regenerates it from the reviewed mapping. The grouped contact sheets in `artifacts/character-rooms-*.webp` show each portrait next to its own three rooms. Original files remain outside the production build.

## Tests

```powershell
npm run lint
npm run typecheck
npm run test
npm run test:db
npm run test:economy
npx playwright install chromium
npm run test:e2e
npm run build
```

The database suite uses actual PostgreSQL through PGlite with simulated Auth identities and tests RLS, ownership, protected defaults, date restrictions, pairing, approval state transitions and revocation. Public browser tests exercise all seven requested widths and protected route gates.

An explicitly enabled live E2E creates a disposable confirmed QA parent through the linked CLI, signs in through real Supabase Auth, pairs a separate browser through real anonymous Auth, verifies actual WebSocket completion delivery, reversal and revocation, and removes its generated records. It never logs credentials or uses a frontend service-role key. Email delivery/confirmation is separate from this seeded QA identity.

```powershell
$env:RUN_LIVE_E2E = '1'
npx playwright test tests/e2e/live-family.spec.ts
Remove-Item Env:RUN_LIVE_E2E
```

Run this only against the intended linked project. See [implementation report](docs/IMPLEMENTATION_REPORT.md) for actual results and limits. Format with `npm run format`.

## Deployment and indexing

Import the intended repository into Vercel: framework Vite, build `npm run build`, output `dist`, install `npm ci`. Copy the five public VITE environment variables. Update Supabase Site URL and exact callback/reset allowlist entries to the resulting HTTPS domain. `vercel.json` supplies SPA fallbacks, security headers and private-page noindex/no-store headers.

After the domain is verified, set `SITE_URL` and run `npm run seo:generate`, then rebuild. This writes a real canonical URL and sitemap. Add the artwork-derived social sharing image URL, verify domain ownership in Google Search Console, and submit the sitemap. Deployment and Google indexing are not assumed. See [deployment guide](docs/DEPLOYMENT.md).

## Troubleshooting and limitations

- **No child access:** enable anonymous Auth, generate a new code, and verify that the device has not been revoked. Anonymous login alone grants no family access.
- **Missing missions:** apply migrations and seed before creating children; confirm the configured date/timezone. Browser clock changes cannot open future days.
- **No live update:** check the Realtime publication, websocket connection and RLS; reconnect/focus and the 30-second authoritative refresh recover missed events.
- **Email/reset link fails:** use the same browser that requested it and configure exact redirects. Verify SMTP delivery before real family onboarding.
- **No Russian voice:** the device must have a Russian Speech Synthesis voice. Reading remains available.
- **Artwork quality:** portraits preserve the supplied small-resolution character sheet; they cannot contain more detail than the original. No unrelated replacements or generated art were used.
- **Offline:** private progress requires a connection. Manifest support does not provide an offline game or cache authenticated responses.
- **Hosting:** Vercel deployment credentials/domain are still required. No deployed URL or search-indexing claim is made without verification.
