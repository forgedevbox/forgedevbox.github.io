import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const distDir = resolve(process.cwd(), 'dist');
const siteUrl = (process.env.SITE_URL || 'https://forgedevbox.github.io').replace(/\/$/, '');
const rawBase = process.env.BASE_PATH || '/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
const normalizedBase = base.startsWith('/') ? base : `/${base}`;

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, acc);
    } else {
      acc.push(full);
    }
  }
  return acc;
}

const files = walk(distDir).map((f) => relative(distDir, f).replace(/\\/g, '/'));

// 1. Emit robots.txt pointing to exact sitemap URL
const sitemapUrl = `${siteUrl}${normalizedBase}sitemap-index.xml`;
const robotsTxt = `User-agent: *\nAllow: /\n\nSitemap: ${sitemapUrl}\n`;
writeFileSync(join(distDir, 'robots.txt'), robotsTxt, 'utf8');

// 2. Emit offline-ready PWA Service Worker
const precacheUrls = files
  .filter((f) => !f.endsWith('.map') && f !== 'sw.js')
  .map((f) => {
    if (f === 'index.html') return normalizedBase;
    if (f.endsWith('/index.html')) return `${normalizedBase}${f.slice(0, -'index.html'.length)}`;
    return `${normalizedBase}${f}`;
  });

const cacheVersion = `forgedevbox-v1-${Date.now()}`;
const swContent = `const CACHE_NAME = ${JSON.stringify(cacheVersion)};
const PRECACHE_URLS = ${JSON.stringify([...new Set(precacheUrls)])};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      });
    })
  );
});
`;
writeFileSync(join(distDir, 'sw.js'), swContent, 'utf8');

console.log(`[forgedevbox] Generated robots.txt (${sitemapUrl}) and sw.js (${precacheUrls.length} cached URLs).`);
