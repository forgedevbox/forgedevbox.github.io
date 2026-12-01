// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import wasm from 'vite-plugin-wasm';

const siteUrl = process.env.SITE_URL || 'https://forgedevbox.github.io';
const rawBase = process.env.BASE_PATH || '/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

export default defineConfig({
  site: siteUrl,
  base,
  output: 'static',
  trailingSlash: 'always',
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },
  integrations: [
    react(),
    sitemap({
      changefreq: 'weekly',
      priority: 0.8,
      lastmod: new Date(),
      serialize(item) {
        if (item.url === siteUrl || item.url === `${siteUrl}${base}`) {
          item.priority = 1.0;
          item.changefreq = 'daily';
        } else if (item.url.includes('/tools/')) {
          item.priority = 0.9;
        }
        return item;
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss(), wasm()],
    ssr: {
      external: ['@resvg/resvg-js'],
    },
    worker: {
      format: 'es',
      plugins: () => [wasm()],
    },
    build: {
      target: 'es2022',
    },
  },
});
