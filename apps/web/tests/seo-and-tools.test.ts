import { describe, expect, it } from 'vitest';
import { ALL_TOOLS, getToolBySlug } from '@/data/tools';
import { DEVELOPER_GUIDES, getGuideBySlug } from '@/data/guides';
import { verifyJwtSignatureLocal } from '@/lib/jwtVerify';
import { toolUrl, withBase } from '@/lib/url';

describe('Wave 1 & Wave 2 SEO & Tool Registry', () => {
  it('defines 18 unique tools with complete SEO metadata and FAQs', () => {
    expect(ALL_TOOLS).toHaveLength(18);
    const slugs = new Set(ALL_TOOLS.map((t) => t.slug));
    expect(slugs.size).toBe(18);

    for (const tool of ALL_TOOLS) {
      expect(tool.seoTitle.length).toBeGreaterThan(20);
      expect(tool.seoDescription.length).toBeGreaterThan(60);
      expect(tool.faqs.length).toBeGreaterThanOrEqual(1);
      expect(tool.relatedSlugs.length).toBeGreaterThanOrEqual(2);
      for (const rel of tool.relatedSlugs) {
        expect(getToolBySlug(rel)).toBeDefined();
      }
    }
  });

  it('defines 4 unique technical guides linked to valid tools', () => {
    expect(DEVELOPER_GUIDES).toHaveLength(4);
    for (const g of DEVELOPER_GUIDES) {
      expect(getGuideBySlug(g.slug)).toBeDefined();
      for (const slug of g.relatedToolSlugs) {
        expect(getToolBySlug(slug)).toBeDefined();
      }
    }
  });

  it('builds subpath-safe trailing-slash URLs for GitHub Pages', () => {
    expect(withBase('privacy/', '/devforge/')).toBe('/devforge/privacy/');
    expect(withBase('', '/devforge')).toBe('/devforge/');
    expect(toolUrl('jwt-decoder', '/devforge')).toBe('/devforge/tools/jwt-decoder/');
    expect(toolUrl('json-formatter', '/')).toBe('/tools/json-formatter/');
  });
});

describe('Local SubtleCrypto JWT Verification', () => {
  it('verifies HS256 token locally with WebCrypto', async () => {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const payload = btoa(JSON.stringify({ sub: '42', name: 'Ada' }))
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const signingInput = `${header}.${payload}`;
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode('devforge-test-secret'),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput));
    const sigB64Url = btoa(String.fromCharCode(...new Uint8Array(sigBuf)))
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

    const ok = await verifyJwtSignatureLocal({
      algorithm: 'HS256',
      signingInput,
      signatureB64url: sigB64Url,
      keyInput: 'devforge-test-secret',
    });
    expect(ok.verified).toBe(true);

    const bad = await verifyJwtSignatureLocal({
      algorithm: 'HS256',
      signingInput,
      signatureB64url: sigB64Url,
      keyInput: 'wrong-secret',
    });
    expect(bad.verified).toBe(false);
  });
});
