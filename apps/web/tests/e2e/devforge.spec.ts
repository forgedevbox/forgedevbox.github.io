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
  'image-compressor',
  'qr-code-generator',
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
  await expect(page).toHaveTitle(/ForgeDevBox/);
  await expect(page.locator('h1')).toContainText('ForgeDevBox');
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

test('all 18 tools and 4 guides render static SEO content, JSON-LD, and OG images', async ({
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
  await expect(page.locator('h1')).toContainText('ForgeDevBox Developer Guides');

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
  await expect(page.getByText(/Rm9yZ2VEZXZCb3g/)).toBeVisible({ timeout: 10_000 });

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

  await page.goto('/tools/image-compressor/');
  await expect(page.getByText(/forgedevbox-sample\.png →/)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('960×540 → 960×540')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'JPEG', exact: true }).click();
  await expect(page.getByText('forgedevbox-sample.jpg')).toBeVisible({ timeout: 10_000 });
  await page.getByLabel('Resize mode').selectOption('percentage');
  await page.getByLabel('Scale percentage').fill('50');
  await expect(page.getByText('960×540 → 480×270')).toBeVisible({ timeout: 10_000 });

  await page.goto('/tools/qr-code-generator/');
  await expect(page.getByAltText('Generated QR code')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/EC M · 30 B/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'H (30%)' }).click();
  await expect(page.getByText(/EC H · 30 B/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole('tab', { name: 'Wi-Fi' }).click();
  await expect(page.getByText(/WIFI:T:WPA;S:ForgeDevBox-Lab;/)).toBeVisible({ timeout: 10_000 });
});

test('persists tool inputs and options across sidebar navigation and reload without storing secrets in localStorage', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto('/tools/json-formatter/');
  await expect(page.getByText('Valid JSON')).toBeVisible({ timeout: 10_000 });

  // Edit JSON input, Sort Keys, and Indentation
  const jsonEditor = page.getByLabel('Input JSON editor');
  await jsonEditor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('{"z":1,"a":2}');
  await page.getByLabel('Sort Keys').check();
  await page.getByLabel('Indentation').selectOption('4');

  // Navigate to Cron Parser via sidebar
  await page.locator('aside a[href="/tools/cron-parser/"]').click();
  await expect(page.getByText(/Every 15 minutes/)).toBeVisible({ timeout: 10_000 });

  const cronInput = page.getByLabel('Cron expression');
  await cronInput.fill('0 12 * * 1-5');
  await expect(page.getByText('At 12:00, on weekday(s) 1-5')).toBeVisible({ timeout: 10_000 });

  // Navigate back to JSON Formatter via sidebar and verify persistence
  await page.locator('aside a[href="/tools/json-formatter/"]').click();
  await expect(page.getByText('Valid JSON')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByLabel('Input JSON editor')).toContainText('"z":1');
  await expect(page.getByLabel('Sort Keys')).toBeChecked();
  await expect(page.getByLabel('Indentation')).toHaveValue('4');

  // Reload page and confirm persistence survives full reload
  await page.reload();
  await expect(page.getByText('Valid JSON')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByLabel('Input JSON editor')).toContainText('"z":1');
  await expect(page.getByLabel('Sort Keys')).toBeChecked();

  // Clear input and confirm empty state persists instead of reverting to sampleInput
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.locator('aside a[href="/tools/cron-parser/"]').click();
  await expect(page).toHaveURL(/\/tools\/cron-parser\//);
  await expect(page.getByLabel('Cron expression')).toHaveValue('0 12 * * 1-5');
  await page.locator('aside a[href="/tools/json-formatter/"]').click();
  await expect(page).toHaveURL(/\/tools\/json-formatter\//);
  await expect(page.getByLabel('Input JSON editor')).not.toContainText('devforge-api');

  // Verify Sensitive Mode (JWT Decoder) persists token in sessionStorage only, and never stores secrets
  await page.locator('aside a[href="/tools/jwt-decoder/"]').click();
  await expect(page.getByText('alg: HS256')).toBeVisible({ timeout: 10_000 });
  const customJwt =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJwZXJzaXN0X3Rlc3QifQ.sig123';
  await page.locator('textarea').first().fill(customJwt);
  await page.locator('textarea').nth(1).fill('super-secret-hmac-key');

  await page.locator('aside a[href="/tools/json-formatter/"]').click();
  await expect(page).toHaveURL(/\/tools\/json-formatter\//);
  await page.locator('aside a[href="/tools/jwt-decoder/"]').click();
  await expect(page).toHaveURL(/\/tools\/jwt-decoder\//);
  await expect(page.getByText('alg: HS256')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('textarea').first()).toHaveValue(customJwt);
  await expect(page.locator('textarea').nth(1)).toHaveValue('');

  const hasJwtInLocalStorage = await page.evaluate(() =>
    Object.keys(localStorage).some((k) => k.includes('jwt-decoder'))
  );
  expect(hasJwtInLocalStorage).toBe(false);

  // Clear saved inputs from sidebar button
  await page.locator('aside').getByRole('button', { name: /Clear saved inputs/i }).click();
  await expect(page.locator('textarea').first()).not.toHaveValue(customJwt);
  await expect(page.locator('textarea').first()).toHaveValue(/qV3oQx4zJ2sN4rW6X0sY4J3Z8u1eF2L0zX4n3T5Y7pQ/);

  const remainingSavedKeys = await page.evaluate(() => ({
    local: Object.keys(localStorage).filter((k) => k.startsWith('devforge:tool:')),
    session: Object.keys(sessionStorage).filter((k) => k.startsWith('devforge:tool:')),
  }));
  expect(remainingSavedKeys).toEqual({ local: [], session: [] });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('navigates between sidebar tools via ClientRouter without full page reload while updating SEO tags and preserving theme', async ({
  page,
}) => {
  await page.goto('/tools/json-formatter/');
  await expect(page.getByText('Valid JSON')).toBeVisible({ timeout: 10_000 });

  // Toggle to light theme and mark window with a sentinel to prove no hard reload happens
  await page.getByLabel('Toggle dark or light theme').click();
  const isDarkBefore = await page.evaluate(() => {
    (window as unknown as { __dfSpaSentinel?: boolean }).__dfSpaSentinel = true;
    return document.documentElement.classList.contains('dark');
  });
  expect(isDarkBefore).toBe(false);

  // Navigate to Cron Parser via sidebar
  await page.locator('aside a[href="/tools/cron-parser/"]').click();
  await expect(page).toHaveURL(/\/tools\/cron-parser\//);
  await expect(page.getByText(/Every 15 minutes/)).toBeVisible({ timeout: 10_000 });

  // Confirm no full page reload occurred, SEO head tags updated, and light theme persisted across swap
  const afterNav = await page.evaluate(() => ({
    sentinel: (window as unknown as { __dfSpaSentinel?: boolean }).__dfSpaSentinel === true,
    isDark: document.documentElement.classList.contains('dark'),
    title: document.title,
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '',
  }));
  expect(afterNav.sentinel).toBe(true);
  expect(afterNav.isDark).toBe(false);
  expect(afterNav.title).toContain('Cron Expression Parser');
  expect(afterNav.canonical).toMatch(/\/tools\/cron-parser\/$/);
});
