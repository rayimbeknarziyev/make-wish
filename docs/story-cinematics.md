# Story cinematics

The existing adventure now has a 36-second opening and a 54-second finale (the last frame waits for the child). Optional Russian browser narration can hold a subtitle briefly until the line finishes. No paid voice API is used.

## Local preview

Run `npm run dev`, then open:

- http://localhost:5173/scripts/story-preview.html — opening art review.
- http://localhost:5173/scripts/story-preview.html?kind=finale — finale art review.

These development-only harnesses do not ship in the Vite build. They show a clearly labelled preview with no achievement totals or certificate. Their sample profiles exist only in memory.

For real profiles, open the parent dashboard, choose a child, and use **Посмотреть вступление** or **Посмотреть финал**. Preview and replay never call progression, approval, reward, or viewing-state writes. A genuine child sees replay controls below the world; finale replay is offered only after the server confirms completion.

## Required migration before deployment

Apply **`supabase/migrations/202612100001_story_cinematics.sql`** after the existing eight migrations. Review the linked project and use the existing Supabase migration workflow (`supabase db push`), or run this exact migration in the Supabase SQL editor. Do not rerun `setup.sql` over an existing database. This implementation has not applied changes to the live project, pushed Git commits, or deployed Vercel.

The migration creates:

- `child_story_views`, protected by RLS and SELECT-only client grants.
- `story_state(uuid)`, an authorized read that counts approved deeds, restored catalog rooms, friends and stars. Completion requires all 31 distinct daily progress records, each with approved timestamp, parent identity and completion event. Neither the calendar nor client totals can grant completion.
- `mark_story_seen(uuid,text)`, an authorized, idempotent RPC that writes only viewing state and rejects premature finale acknowledgement.

Completion remains derived from existing approval records. Finale viewing stores the ordered completion-event signature separately from intro viewing. Resetting or reversing approvals cannot preserve a false completed state; a newly completed adventure receives a new signature. Existing progress and reward tables are unchanged. No service-role secret is needed in the browser.

Viewing state is read again on focus and every 30 seconds. Server failures leave adventure navigation available. If a viewing acknowledgement fails, a child-specific local fallback prevents repeated playback on that device and retries synchronization on subsequent successful story reads. It is not used to unlock the finale. Devices that have never synchronized may show the story again while offline. Simultaneously open devices can both start a story before either acknowledges finishing it.

## Visuals and audio

Seven original transparent WebP sprites live in `public/assets/cinematics/`:

- `baba-yaga.webp`: friendly flying Baba Yaga and carved mortar.
- `baba-yaga-kind.webp`: matching apologetic pose.
- `ded-moroz.webp`: traditional embroidered winter costume and luminous staff.
- `wishing-star.webp` and `wishing-star-sad.webp`: consistent companion with two expressions.
- `magic-house.webp`: miniature illuminated snowy cottage, instanced on the existing tree.
- `guardian-medal.webp`: original golden achievement medal.

Generated using the built-in imagegen tool and optimized with alpha preserved. Prompts are recorded in `story-art-prompts.json`. The seven files total approximately 1.14 MB; there is no movie download. Existing tree artwork and all 31 original friend illustrations are reused. The existing tree contains ornamental frames rather than separate cottage assets, so the new cottage sprite supplies the animated miniature houses. All 93 panorama files and their associations remain intact.

The compositions use independently moving tree, houses, characters, storm clouds, vortex rings, spell path, particles, camera, portal and fireworks. Procedural CSS/SVG effects supply clouds, portals, trails and celebration effects; these are not additional generated bitmap assets. Artwork is lazy-loaded with the cinema and as actors enter their scenes.

Music and cinematic sound default to ON for a fresh visitor. Playback is attempted immediately; if the browser blocks it, the UI remains ON and retries on pointer, touch or keyboard interaction. Explicit mute choices are retained for later visits. An original Web Audio instrumental motif, bells and filtered wind follow scene changes. Parent music/effects/voice settings and local effects/voice mute preferences are respected. A Russian device voice is used only when available; otherwise subtitles and optional synthesized sounds continue. Speech quality varies by browser and installed voices. Background tabs suspend story time and stop narration/audio; pause, skip, Escape and focus trapping remain available. Reduced motion replaces animated choreography with readable still compositions.

Character motion is layered illustration animation, not skeletal animation or lip sync. Desktop, portrait and landscape layouts are covered by Chromium automation; physical iPhone/Android playback and device-specific Russian voices still need a manual release check.

## Achievements and certificate

The victory screen uses server-verified deed, room, friend and star counts. Candy figures use the existing economy RPC: total earned is distinct from the current spendable balance. Missing economy data omits candy figures. Parent previews show no invented statistics and cannot issue a diploma.

The existing certificate route now requires the same server verification and includes the real child name and verified achievements. Its existing A4 print stylesheet supports the browser's **Save as PDF** flow through **Распечатать или сохранить PDF**. Export uses the system print dialog, rather than silently downloading a PDF. Previously unlocked houses and panoramas remain available; no reset occurs.

## Changed files

- `src/features/story/{story.ts,StoryGate.tsx,StoryCinema.tsx,audio.ts}` — scripts, persistence coordinator, scene renderer and sound.
- `src/styles/story.css` and `public/assets/cinematics/*.webp` — responsive cinematic presentation and original artwork.
- `src/components/layout/Shell.tsx` — child automatic playback/replay; pauses the existing background score during cinema.
- `src/pages/AdminPage.tsx` — isolated parent previews.
- `src/pages/HomePage.tsx` — removes the previous local-only end confetti trigger in favor of the verified finale.
- `src/pages/CertificatePage.tsx`, `src/types/rpc.types.ts`, `src/styles/global.css` — verified certificate data, RPC contracts and print exclusion for story controls.
- `supabase/migrations/202612100001_story_cinematics.sql` — secure viewing persistence and completion read.
- `scripts/story-preview.{html,tsx}`, `tests/unit/story.test.ts`, `tests/e2e/story.spec.ts`, `scripts/test-database.mjs` — art review and automated coverage.

## Validation

- `npm run typecheck`: passes.
- `npm run test`: 45 tests pass.
- `npm run test:db`: 43 PostgreSQL checks pass, including family isolation, independent viewing state, premature-finale rejection, completion signatures and unchanged reward ledgers after repeated viewing.
- `npm run build`: passes; the existing panorama chunk still produces Vite's large-chunk advisory.
- `npx playwright test`: 44 passed, 1 skipped in the full regression run. The skipped case is the existing opt-in live Supabase family test (`RUN_LIVE_E2E=1`), requiring disposable live accounts. The expanded cinematic suite also passes all 8 tests, including all 31 existing friends, reconciliation and the medal.
- `npm run lint`: reports an existing `prefer-const` issue at `src/components/panorama/PanoramaViewer.tsx:103`, outside this change.

Browser evidence is saved under `artifacts/story/`. The full suite includes all 93 panorama associations, touch/pinch behavior, WebGL fallback, room-entry loading, public routes and responsive layouts. Server verification was exercised in PGlite with a simulated Supabase auth schema; live cross-device Auth/Realtime was not exercised in this run.


## Tree and audio UX follow-up

The decorative progress ornament has been removed completely. A display-only coordinate map promotes day 29 to the upper-right position beside day 30, and spaces days 26?28 evenly across the next row. Original foliage covers the two retired baked-in frames, and a CSS crop reuses an original frame at the new center position. All 31 hero ornaments and the separate progress card remain intact. Source artwork and cinematic coordinates are unchanged; decorative layers never intercept pointer events. Routing, lock state and progression are unchanged.

`src/lib/audio-autoplay.ts` separates the ON preference from browser playback permission, attempts playback immediately, retries inside desktop/mobile gestures and removes listeners when the player stops. The shell and cinematics use it; a blocked or unavailable AudioContext does not turn the UI OFF or block navigation. Cinematic score playback keeps one context through scene changes, while narration follows subtitle changes separately. Existing music, effects and cinematic mute controls remain available.

The four added browser tests in `tests/e2e/audio.spec.ts` simulate allowed and blocked autoplay, first-interaction recovery, retained mute, touch recovery, and missing Web Audio. The public tree tests also assert that the empty badge is absent at every covered viewport. Browser autoplay behavior on physical iOS/Android devices still depends on device policies.


Follow-up validation: typecheck, all 45 unit tests, production build, and lint on the changed files pass. The full browser run passed 48 tests and skipped the opt-in live Supabase case; its one failing fixed-time finale test was corrected to explicitly mute narration. All eight cinematic tests then passed on rerun. The full run also passed all four new autoplay tests and all 93 panorama association checks. No database migration was added for these two UX fixes.
