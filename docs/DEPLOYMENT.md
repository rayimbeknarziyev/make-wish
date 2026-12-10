# Vercel deployment

Use this existing directory as the repository root. Framework Vite; install `npm ci`; build `npm run build`; output `dist`. `vercel.json` includes SPA rewrites, security headers and immutable caching for bundled JS/CSS. Source ZIPs and scripts do not ship in the frontend output.

Set VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_APP_NAME, VITE_APP_LOCALE and VITE_DEFAULT_TIMEZONE from `.env.example`; use the supplied project URL and publishable key. Never configure a privileged key as a VITE variable.

In Supabase Authentication URL Configuration, set Site URL to the verified Vercel HTTPS origin. Add exact `/auth/callback` and `/reset-password` URLs for that origin and localhost port 5173. Keep email confirmation enabled. Enable anonymous sign-ins for paired child devices and check Auth IP rate limits. Test email confirmation/reset on the originating browser because PKCE stores its verifier on that device.

```powershell
npm ci
npm run lint
npm run typecheck
npm run test
npm run test:db
npm run test:economy
npx playwright install chromium
npm run test:e2e
npm run build
npm run dev
```

After the real domain exists:

```powershell
$env:SITE_URL = 'https://YOUR-VERIFIED-DOMAIN'
npm run seo:generate
npm run build
```

This writes the canonical link and sitemap using the actual origin. Add `/assets/decorations/social-sharing.webp` as the absolute og:image URL for that origin. The social image and app icons are derived from original artwork. Verify direct reloads at `/adventure/1`, `/admin/missions`, `/reset-password` and the 404 page. Do not add private routes to the sitemap.

Connect the intended GitHub repository or import this directory through Vercel. No deployment is assumed until the returned live URL is checked. In Google Search Console, verify domain ownership, submit `/sitemap.xml`, inspect only the public introduction, and request indexing. Do not claim indexing until Google reports it.

Lightweight manifest support provides standalone launch metadata. There is no offline service worker and no sensitive response caching. The synthesized optional chime melody needs no licensed audio file and starts only after a user gesture. Browser Russian voice support varies.

## Production-preview and live V2 checks

```powershell
$env:TEST_PRODUCTION = '1'
$env:RUN_LIVE_E2E = '1'
npm run build
npx playwright test
```

The opt-in live test creates disposable confirmed parent and paired child identities in the linked project, uploads a private test image, exercises rewards/shop/refunds and removes only its generated family IDs and files. Keep the CLI linked to the intended project. Omit RUN_LIVE_E2E for public-only checks. Do not run this opt-in test against an unrelated project. Screenshots and detailed V2 limitations are in [V2 report](V2_REPORT.md).
