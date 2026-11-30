import { expect, test } from '@playwright/test';

const TOOL_SLUGS = [
  'json-formatter',
  'data-format-converter',
  'json-to-code',
  'jwt-decoder',
  'hash-generator',
  'uuid-timestamp-converter',
  'markdown-previewer',
  'text-diff-checker',
  'regex-tester',
  'case-string-utilities',
  'sql-formatter',
  'base64-encoder-decoder',
  'url-encoder-decoder',
  'gzip-brotli-compressor',
  'cron-parser',
  'color-contrast-converter',
];

const GUIDE_SLUGS = [
  'jwt-claims-and-security',
  'fix-json-parse-errors',
  'cron-syntax-cheatsheet',
  'regex-redos-and-cheatsheet',
];

test('home page renders SEO metadata, zero console errors, zero external requests, and smart paste', async ({
  page,
}) => {
  const externalRequests: string[] = [];
  const errors: string[] = [];
  const consoleErrors: string[] = [];

  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('request', (req) => {
    const url = req.url();
    if (
      !url.startsWith('http://127.0.0.1:4321') &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:')
    ) {
      externalRequests.push(url);
    }
  });

  await page.goto('/');
  await expect(page).toHaveTitle(/DevForge/);
  await expect(page.locator('h1')).toContainText('DevForge');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/$/);

  await page
    .locator('textarea')
    .fill(
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123'
    );
  await expect(page.getByText(/Open in JWT Decoder/i)).toBeVisible({ timeout: 10_000 });

  expect(externalRequests).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(errors).toEqual([]);
});

test('all 16 tools and 4 guides render static SEO content, JSON-LD, and OG images', async ({
  page,
  request,
}) => {
  for (const slug of TOOL_SLUGS) {
    await page.goto(`/tools/${slug}/`);
    await expect(page.locator('h1')).toBeVisible();
    const ldCount = await page.locator('script[type="application/ld+json"]').count();
    expect(ldCount).toBeGreaterThanOrEqual(2);

    const ogRes = await request.get(`/og/${slug}.png`);
    expect(ogRes.status()).toBe(200);
    expect(ogRes.headers()['content-type']).toContain('image/png');
  }

  await page.goto('/guides/');
  await expect(page.locator('h1')).toContainText('DevForge Developer Guides');

  for (const gSlug of GUIDE_SLUGS) {
    await page.goto(`/guides/${gSlug}/`);
    await expect(page.locator('h1')).toBeVisible();
    const ldCount = await page.locator('script[type="application/ld+json"]').count();
    expect(ldCount).toBeGreaterThanOrEqual(2);

    const ogRes = await request.get(`/og/guide-${gSlug}.png`);
    expect(ogRes.status()).toBe(200);
  }

  const robotsRes = await request.get('/robots.txt');
  expect(robotsRes.status()).toBe(200);
  expect(await robotsRes.text()).toContain('sitemap-index.xml');
});

test('Wave 1 & Wave 2 tools execute live via Rust WASM Web Workers', async ({ page }) => {
  // Wave 1 spot-checks
  await page.goto('/tools/json-formatter/');
  await expect(page.getByText('Valid JSON')).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/jwt-decoder/');
  await expect(page.getByText('alg: HS256')).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/markdown-previewer/');
  await expect(page.getByText('XSS Sanitized (Rust ammonia)')).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/base64-encoder-decoder/');
  await expect(page.getByText(/RGV2Rm9yZ2U/)).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/url-encoder-decoder/');
  await expect(page.getByText('auth.example.com', { exact: true })).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/text-diff-checker/');
  await expect(page.getByText(/\+\d+ added/)).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/hash-generator/');
  await expect(page.locator('span', { hasText: /^SHA-256$/ })).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/regex-tester/');
  await expect(page.getByText('3 matches')).toBeVisible({ timeout: 10_000 });

  // Wave 2 full verification
  await page.goto('/tools/data-format-converter/');
  await expect(page.getByText(/service: devforge/)).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/json-to-code/');
  await expect(page.getByText(/export interface UserResponse/)).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/uuid-timestamp-converter/');
  await expect(page.getByText('UUID v7', { exact: true })).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/sql-formatter/');
  await expect(page.getByText(/SELECT/).first()).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/cron-parser/');
  await expect(page.getByText(/Every 15 minutes/)).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/case-string-utilities/');
  await expect(page.getByText(/devForgeWasmWorker/)).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/gzip-brotli-compressor/');
  await expect(page.getByText(/Algorithm: GZIP/)).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/color-contrast-converter/');
  await expect(page.getByText(/WCAG 2\.1 Contrast Ratio/)).toBeVisible({ timeout: 10_000 });
});
