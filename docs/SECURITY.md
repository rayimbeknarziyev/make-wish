# Security model and verification limits

The frontend uses a public publishable key, never service-role credentials. `.env.local`, CLI temporary state, test artifacts and original source archives are ignored by Git. User text is rendered as React text; no HTML injection API is used.

Parent access requires a server-created profile AND a permanent, email-confirmed `auth.users` identity. The profile trigger runs only when a permanent user is initially created. A paired anonymous identity upgraded to email does not gain parent membership. Client metadata is never consulted for roles.

Each read checks ownership or an active binding in child_sessions. Future mission content is excluded by both RPC checks and table SELECT policies; public character records contain no mission or dialogue defaults. Children cannot edit text, approve, unlock, reset, or write progress directly. Revoked bindings lose permission even with a still-valid Auth token. Parent preview cannot submit a child's mission.

SECURITY DEFINER functions have an empty search_path, qualified objects, explicit caller validation, and restricted EXECUTE grants. Pairing and approval are atomic; duplicate approvals retain one star and one event. Reversing approval clears all reward metadata. Reapproval generates a new event UUID.

`npm run test:db` executes actual PostgreSQL statements in PGlite with simulated Supabase auth identities and client roles. It covers RLS, ownership, direct mutation denial, future reads and submissions, pairing expiration/reuse/throttling, approvals/reversal/reset, device revocation, and privilege grants. It does not by itself verify GoTrue email delivery, real JWT issuance, network behavior, or hosted Realtime. Public browser tests verify route gates and responsiveness; full family E2E requires isolated Auth identities.

Deployment headers enforce CSP, frame denial, content-type handling and no-store/noindex on sensitive routes. Robots tags supplement authorization; they do not replace it. No authenticated data is cached by a service worker. Browser print eligibility is fetched from authoritative completed progress.

Before release, verify confirmation and password-reset emails on the actual production domain, mobile Russian speech availability, and Realtime approval/revocation with two devices. Supabase security advisors and all final test results are recorded in `docs/IMPLEMENTATION_REPORT.md` when available.

Auth tokens and PKCE verifiers persist in IndexedDB through a custom Supabase storage adapter. localStorage contains only sound preferences and displayed celebration event IDs. IndexedDB is still readable by application JavaScript; this is not an HttpOnly cookie architecture. Restricted browsers fall back to an in-memory session.

## V2 verification

The original 39 database checks and 37 additional economy/security checks pass. Actual hosted two-device browser QA verified mission approval via Realtime, wallet credit, private image upload and outsider denial, gift redemption, parent notification, child denial of fulfillment notes and arbitrary ledger writes, idempotent retry, stock, cancellation/refund and revocation. These checks do not verify production-domain email delivery or replace a load/security audit.

All 20 public tables enforce RLS. Every wallet mutation shares a child row lock; rewards, purchases and refunds use unique idempotency constraints. Images are private and downloaded using the current user's Storage authorization, then displayed through temporary Blob URLs. Referenced catalog/history images cannot be deleted through ordinary client policies. No client-controlled balance or trusted role flag was introduced. See [V2 report](V2_REPORT.md).
