# Database

The linked production project is `qdisekipeetudbojdqsk`. Never reset it.

Tables: profiles (trusted parent registry), children, characters (public catalog), character_templates (private defaults), character_rooms (public art with provenance), daily_missions, mission_progress, child_sessions, pairing_codes, pairing_attempts, child_settings, room_customizations. All have RLS enabled. Direct client writes are denied; mutations use PostgreSQL RPCs.

RPCs: `list_children`, `create_child`, `update_child`, `adventure_state`, `generate_pairing_code`, `redeem_pairing_code`, `list_devices`, `revoke_device`, `submit_mission`, `approve_mission`, `reverse_approval`, `unlock_day`, `reset_progress`, `edit_mission`, `save_settings`. All validate their callers. Internal trigger and ownership assertion functions are not client executable.

The initial migration creates the schema and a safe parent-registration trigger. The second adds and verifies provenance for all 93 rooms. The third marks a read-only ownership helper STABLE. Seed upserts only catalog metadata and default templates, never family customizations.

```powershell
npx supabase login
npx supabase link --project-ref qdisekipeetudbojdqsk
npx supabase migration list --remote
npx supabase db query --remote --read-only "select tablename,rowsecurity from pg_tables where schemaname='public'"
npx supabase db push --remote --include-seed --dry-run
npx supabase db push --remote --include-seed --yes
npx supabase db lint --remote
npx supabase gen types typescript --remote --schema public --output-format text
```

CLI 3 uses `--remote`; old CLI examples using implicit linking can target the local stack instead. Enter passwords only in the CLI prompt. Generate types after all migrations. `supabase/setup.sql` is a first-install SQL Editor alternative, not a script to rerun against an existing schema. Inspect migration history before using it.

Realtime publication includes mission_progress, daily_missions, children, child_sessions and child_settings. SELECT policies enforce family isolation for change delivery. Revocation also has a 30-second authoritative refresh fallback.

Pairing attempt failures return NULL to preserve their rate-limit insert. Codes contain 80 bits of randomness, expire in ten minutes, and are SHA-256 hashed at rest. Consumption locks the code row. One active child binding is permitted per Auth identity. Per-user retries are capped at six in ten minutes; generation is capped at twenty per child per hour. A global redemption traffic ceiling supplements Auth's IP limits. Periodically remove expired codes and old attempts using a reviewed maintenance policy.

## V2 economy and storage

Migrations 004–008 are applied to the same linked project. Eight additional RLS tables store reward settings, future mission overrides, gifts, redemptions, private fulfillment, immutable candy transactions, favorites and notifications (20 application tables total). `shop_state` exposes only authorized catalog/wallet/receipt data; fulfillment notes are parent-only. `save_reward_settings`, `save_gift`, `favorite_gift`, `redeem_gift`, `cancel_gift_redemption`, `set_gift_fulfillment` and `read_parent_notifications` validate callers. Approval/reversal/reset were extended atomically with historical ledger compensation. Internal backfill credits each completion event once.

Child row locks serialize reward changes and spending. Redemption request UUIDs and completion/refund uniqueness prevent duplicate effects. Price snapshots, expected-price checks, stock and nonnegative balances are enforced server-side. A delivered gift blocks ordinary cancellation/reset. The private `gift-images` bucket uses parent/child/UUID paths, authenticated reads, MIME/size restrictions and referenced-object delete protection. Realtime includes the eight new tables, with private fulfillment restricted to its owner.

See [V2 report](V2_REPORT.md) for migration details, live verification and calculator semantics.
