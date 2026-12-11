Winter theme and manual mission unlocks
======================================

Deployment
----------

Apply `supabase/migrations/202612110001_manual_mission_unlocks.sql` with the
normal Supabase migration workflow, then redeploy the Vercel app. `setup.sql`
includes the same migration for new installations. No environment or route
changes are needed.

The existing `daily_missions.manual_unlock` boolean is the dedicated per-child,
per-mission override. No duplicate persistence table is introduced. The updated
`unlock_day` RPC checks ownership, rejects invalid days, and avoids writes for
duplicate requests. It also repairs a missing `daily_missions` Realtime
publication entry. Existing availability checks, RLS, candy forecasts and reset
behavior continue to use this override alongside the normal calendar.

Parents can open the next locked hero repeatedly from the overview or missions
page, or open a specific mission in its card. Opened cards show «Открыто
родителем». Unlocks do not approve missions or award stars/candies. Connected
child devices refresh through the existing Realtime subscription; reconnection,
window focus and the existing 30-second polling provide fallback refreshes.

Artwork
-------

Hero 3's old raster export omitted the top of the original drawing. Its new
self-contained SVG viewport restores the original source pixels from y=76,
preserves aspect ratio, and excludes adjacent sheet decorations. Portraits use
containment with inset space around rounded edges. The adventure uses its
existing feathered portrait fallback for this restored artwork. Other heroes
retain their existing transparent sprites.

Run `node scripts/restore-hero-framing.mjs` to reproduce the SVG from the original
local source sheet. Source assets are not needed by the deployed app.

Verification
------------

`npm run typecheck`, `npm test`, `npm run test:db`, `npm run test:economy`,
`npm run test:e2e`, and `npm run build`.

Database regression checks cover several same-day unlocks, immediate child RPC
visibility, approvals, duplicate requests, invalid days and reset. The new
browser fixture covers parent controls, child refresh/access, reload persistence,
mobile/desktop layout and full hero-3 artwork. It mocks network state; real
Supabase Realtime delivery remains covered by the separate opt-in live-family
suite, which is not run against a remote project by default.
