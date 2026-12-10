import { readFileSync, writeFileSync } from 'node:fs'
const origin = process.env.SITE_URL
if (!origin || !/^https:\/\/[^/]+$/.test(origin))
  throw new Error(
    'Set SITE_URL to the verified HTTPS production origin (no trailing slash).',
  )
const html = readFileSync('index.html', 'utf8')
  .replace(/<link rel="canonical"[^>]*>/g, '')
  .replace('</head>', `<link rel="canonical" href="${origin}/" /></head>`)
writeFileSync('index.html', html)
writeFileSync(
  'public/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/</loc></url></urlset>`,
)
const robots = readFileSync('public/robots.txt', 'utf8').replace(
  /\nSitemap:.*/g,
  '',
)
writeFileSync(
  'public/robots.txt',
  robots + `\nSitemap: ${origin}/sitemap.xml\n`,
)
