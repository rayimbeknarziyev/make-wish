# Magic Wish Star V2 implementation report

Updated 9 December 2026. The existing React/Vite/Supabase application was extended in place; its original migrations, source artwork, family authentication, pairing, missions, certificate and verified room assignments were retained. A local pre-upgrade checkpoint is preserved in ignored `artifacts/pre-v2-checkpoint.zip`.

## Cinematic experience

All 31 characters have an editable theme, transparent WebP sprite, whole-sprite movement and nine supported moods. Ornament and room entry use an expanding camera ring, themed particles, moving foreground veils and a destination reveal; return controls provide a reverse transition. Dialogue has typewriter text, skip, optional Russian speech and speaking reactions. Browser speech is optional and reports missing Russian voices.

All 93 original rooms have dedicated fullscreen routes at `/adventure/:day/room/:roomNumber`, accurate source references, Russian titles, per-room character placement and entrance, original circular artwork, contact shadow, perspective, slow camera movement and atmospheric lighting. Escape, browser history and visible back controls work. Website chrome is removed inside rooms. Тилли's rooms are now «Гостиная чудес», «Комната звёздных снов» and «Звёздная обсерватория». Parent-specific title overrides remain untouched.

The implementation is **2.5D**, using a single undistorted original painting, an independent character sprite, procedural light and foreground effects. There are no reconstructed 3D interiors, depth maps, separately extracted furniture layers or skeletal rigs. The original painting is not duplicated into purported geometry. Fireplaces are limited to the 31 actual living-room images; their light positions were recalibrated against a contact sheet. Window snow is limited to selected appropriate winter scenes. Other themes include cloud, water, leaf, flower, crystal and warm ember effects. Before restoration there is dimness and mist; approval starts staggered restoration and three candy flights toward the wallet. Replay is explicitly visual only.

### Sprite preparation and limits

Original portraits remain intact. `scripts/prepare-character-sprites.py` uses the small u2netp segmentation model through rembg. Visual review rejected destructive segmentation on pale characters. `scripts/repair-reviewed-sprites.py` retains 13 acceptable segmentations and uses protected-subject, edge-connected background matting with feathering for the other 18. Every character remains complete. Pale residual areas, soft halos and some flat crop edges remain, particularly around white hair/clouds and Santa's hat; these are recorded honestly in [the sprite audit](character-sprite-audit.json). Native portraits are approximately 130–280 pixels, so large presentation cannot recover original detail. No substitute generated characters or fake facial blinking were introduced.

Editable manifests: [sprites](../scripts/character-sprites.json), [93 scene configurations](room-scene-audit.json), [original label assignments](room-assignments.json), [tree coordinates](tree-coordinates.json). The original mixed-character print-sheet mapping is unchanged. A separate image decode/alpha check confirms all 31 new transparent sprites preserve their source dimensions and contain both transparency and visible pixels. Asset validation confirms 93 unique assignments, no duplicates, all 125 original runtime assets present and verified ornament alignment. Grouped portrait/room contact sheets remain in `docs/asset-review/`.

## Candy economy

Default rewards are 50 per room, 150 per approved mission and 4,650 for the initial 31-day adventure. Stars remain an independent progress measure. Approval records the entire candy credit in the same database transaction; playing an animation is never required. Wallet balance is derived from immutable signed ledger entries, not a client-editable balance field.

Settings support a default room reward, individual future-day overrides including zero, shop opening date, holiday date, delivery occasion and celebration/audio options. Historical rewards retain their original amounts. Reversal adds a compensating entry and refuses to create negative balance after spending. Reset refuses outstanding or delivered redemptions; cancelled selections and their refunds remain historical records. Completed-mission backfill is idempotent by completion event. Before upgrade, the one existing completed test mission received exactly 150 candies once. The user subsequently authorized deletion of that exact old test child; its absence and preservation of the real administrator account were verified remotely.

## Shop and parent controls

Child routes provide wallet/history, «Моя мечта», Santa's workshop, gift details, saving progress, selected gifts and an optional family holiday scene. The holiday date does not deliver a physical gift automatically. Santa appears after a successful authoritative redemption and the selected gift animates toward his original gift sack. There is no letter-to-Santa feature.

Parent routes `/admin/gifts`, `/admin/gift-orders` and `/admin/rewards` provide draft/active/hidden/archived gifts, original private image uploads, price, stock, repeatability, availability dates, explicit commitment, notifications and private preparation notes/status. No real promises or catalog items were seeded. Shop opening and actual fulfillment remain the parent's choice.

The price calculator displays current balance, historical earnings/spending, completed and remaining missions, future earning potential, deadline-aware maximum, additional missions required, unattainable-price difference and dynamic price suggestions. Publication is blocked for individually unattainable prices. The catalog budget warns about combined cost without rejecting individually valid choices; repeatable unlimited stock is identified separately.

Redemption uses a UUID request key, expected-price reconfirmation, a child row lock, stock validation and immutable gift/price/image/occasion snapshots. Approval, settings, redemption, reversal, refund and reset share the same child lock. Retrying an identical request returns the existing receipt. Cancellation refunds and restores stock once. Ordinary cancellation of delivered gifts is refused. Private purchased/wrapped/ready statuses are translated into a child-safe workshop status; notes never enter child RPC results or child-readable Realtime rows.

## Applied database and security changes

All eight local migrations match the linked remote project `qdisekipeetudbojdqsk`. Original migrations 001–003 were preserved. Added:

| Migration | Purpose                                                                                                                                               |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 004       | Reward settings, per-mission overrides, ledger, gifts, redemptions, private fulfillment, favorites, notifications, atomic RPCs, backfill and Realtime |
| 005       | Corrected all 93 base room titles while preserving parent customizations                                                                              |
| 006       | Private `gift-images` bucket and ownership/read/delete policies                                                                                       |
| 007       | Owner access for safe cleanup of unreferenced uploads after child deletion                                                                            |
| 008       | Require an actual uploaded image object; reject expired active publication                                                                            |

All 20 public application tables enforce RLS. Mutations use caller-validated functions with empty search paths and qualified objects. Children cannot create rewards, modify prices, approve missions, read another family or access private fulfillment. Revocation removes database access even while the old JWT remains valid. Private storage accepts JPG/PNG/WebP up to 5 MB under parent/child/UUID paths. Uploads are resized without upscaling and stored as WebP. Images are fetched through authenticated Storage requests into temporary Blob URLs; referenced catalog/receipt images cannot be deleted by ordinary client cleanup. Anonymous outsiders cannot download them. CSP permits these local Blob images. No privileged keys were added to the frontend.

Realtime covers progress, settings, stock, ledger, redemptions, favorites and parent notifications; private fulfillment subscriptions are parent-only and RLS protected. Query invalidations coalesce events, with reconnect refresh and 30-second polling fallback. Duplicate initial Auth events and routine token refresh no longer clear the entire query cache. Anonymous child sessions skip the unnecessary parent-role RPC; server-side binding checks remain mandatory. Generated schema types were refreshed after the schema changes. `supabase/setup.sql` was regenerated for first-time installs only; it must not be rerun against this initialized project.

## Verification

| Check                                             | Executed result                                                                                           |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| ESLint and TypeScript                             | Passed                                                                                                    |
| Unit tests                                        | 40 passed                                                                                                 |
| Original PostgreSQL/PGlite tests                  | 39/39 passed                                                                                              |
| New economy/security PostgreSQL/PGlite tests      | 37/37 passed                                                                                              |
| Original asset validation                         | 125/125 assets; 93 assignments; zero duplicate assignments                                                |
| Remote migration history                          | 001–008 local/remote match                                                                                |
| Remote PostgreSQL lint                            | No schema errors                                                                                          |
| Live Supabase browser workflow, development build | Passed, including the new room/shop flows                                                                 |
| Production build                                  | Passed                                                                                                    |
| Final production browser suite                    | 14/14 passed (13 public checks and the full hosted Supabase workflow, including mobile editor/shop/Santa) |

PGlite executes PostgreSQL under simulated Supabase Auth/Storage roles. Its competing-request tests use one connection and do not represent a hosted load test. Correctness also relies on the shared database row locks and unique constraints. The live browser scenario uses real GoTrue login, anonymous pairing, two isolated browser devices, hosted Realtime, Storage upload/download policies and PostgreSQL RPCs. It verifies approval/restoration, all three Тилли rooms before/after, seven viewport widths, reduced motion, missing-image fallback, draft/publish/calculator, favorite, redemption, stock, parent notification, private-note denial, retry idempotency, spent-reward reversal rejection, cancellation/refund, all-31 completion/certificate, reset and device revocation. Disposable test identities and assets are cleaned up by exact generated IDs.

## Visual review and performance

27 browser screenshots and three sprite review contact sheets are collected in the [visual gallery](v2-screenshots/README.md). Browser review caught and fixed a retained entrance x-offset that pushed characters left, repeated entrance fading, undersized sprites, dialog centering and the mobile editor placing a long calculator before its fields. The room character now remains visible inside the painting on mobile and desktop. Screenshots include the actual candy flight, living/bed/observatory before and after, tree, portal, wallet, shop, gift details, Santa, editor, calculator and private orders. Modal screenshots use the visible viewport to avoid full-page fixed-position capture artifacts.

Automatic/lightweight/high settings control particle count and perspective. Reduced motion and parent animation settings suppress continuous effects; hidden documents pause them. Original synthesized sound cues are gated by user interaction and independent effects/music/voice preferences. Room and management routes are code split; only the selected scene's artwork loads, rather than all 93 paintings. No paid renderer, WebGL dependency or dedicated server was introduced.

## Remaining external configuration

Vercel configuration is ready, but this work does not assert a published production URL. Set the real domain, Supabase Auth redirect URLs and email delivery configuration, then verify confirmation/reset email delivery on that domain. Browser Russian voices vary by device. No claim is made of professional voice acting, true 3D reconstruction, flawless high-resolution cutouts, real-world gift delivery or Google indexing. The existing deployment guide covers these external steps. Final remote cleanup confirmed zero disposable QA parent accounts and zero test gift-image objects; the real administrator account remains present.

Final verification note: the 14-test production browser run passed after fixing duplicate Auth initialization/cache clearing. Earlier live runs exposed transient network/reconnection waits and the issues documented above; they were corrected and rerun. The final small room-view correction also honors existing parent title/restoration-message overrides and immediately closes a celebration when approval is reversed; lint, TypeScript and the production build passed after that correction. No hosting deployment was performed.
