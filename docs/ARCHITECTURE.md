# Architecture

React + Vite static SPA; Supabase is the only backend. Features are split into auth, adventure, parent, pairing, and certificate routes. React Router lazily loads screens, TanStack Query fetches server state, and Motion animates transitions and restoration.

`src/data/characters.ts` contains only public appearance metadata. Mission defaults are in `scripts/story-defaults.json` and seeded into the unreadable `character_templates` table; they are excluded from the browser bundle. The browser receives only authorized missions through `adventure_state`. Parent previews receive all missions but cannot submit as a child.

The browser clock never grants access. PostgreSQL computes calendar dates with `now() at time zone children.timezone`. `server_now` anchors the visual countdown to `performance.now()`. Offline progress is never authoritative. Realtime invalidates Query state; reconnect, focus, and a 30-second fallback fetch recover missed events.

Stars are a count of completed progress records. All three room states derive from that record; no independent room or star counters can drift. A new UUID identifies every approval event. Device-local celebration history contains event IDs only.

Source assets stay outside `public`; Vite emits only runtime artwork. Explicit crop and assignment manifests link every output to its original image and printed label. The tree uses a single 3:4 coordinate system matching the 960 × 1280 original, with portraits clipped inside measured ornament interiors.

No service worker caches private data. The web manifest provides a lightweight standalone launch experience; full offline installation is intentionally not implemented.
