import type { APIRoute } from 'astro';
import type { ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { ALL_TOOLS } from '@/data/tools';
import { DEVELOPER_GUIDES } from '@/data/guides';

interface OgCardData {
  slug: string;
  title: string;
  subtitle: string;
  badge: string;
  category: string;
}

const cards: OgCardData[] = [
  {
    slug: 'home',
    title: 'ForgeDevBox',
    subtitle: '100% Client-Side, Rust & WebAssembly Developer Workbench',
    badge: '17 Tools · Zero Uploads',
    category: 'All-in-One Developer Platform',
  },
  ...ALL_TOOLS.map((t) => ({
    slug: t.slug,
    title: t.h1,
    subtitle: t.tagline,
    badge: t.engineBadge,
    category: t.category,
  })),
  ...DEVELOPER_GUIDES.map((g) => ({
    slug: `guide-${g.slug}`,
    title: g.title,
    subtitle: g.summary,
    badge: `${g.readingMinutes} min read`,
    category: `Guide · ${g.category}`,
  })),
];

export function getStaticPaths() {
  return cards.map((card) => ({
    params: { slug: card.slug },
    props: { card },
  }));
}

let fontRegular: Buffer | null = null;
let fontBold: Buffer | null = null;

function loadFont(relPath: string): Buffer {
  const candidates = [
    resolve(process.cwd(), 'node_modules', relPath),
    resolve(process.cwd(), '../../node_modules', relPath),
  ];
  for (const candidate of candidates) {
    try {
      return readFileSync(candidate);
    } catch {
      // try next workspace root
    }
  }
  throw new Error(`Could not locate font file ${relPath}`);
}

export const GET: APIRoute = async ({ props }) => {
  const card = props.card as OgCardData;
  fontRegular ??= loadFont('@fontsource/inter/files/inter-latin-400-normal.woff');
  fontBold ??= loadFont('@fontsource/inter/files/inter-latin-700-normal.woff');

  const svg = await satori(
    {
      type: 'div',
      props: {
        style: {
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px',
          background: 'linear-gradient(135deg, #09090b 0%, #111827 60%, #1e1b4b 100%)',
          color: '#f4f4f5',
          fontFamily: 'Inter',
        },
        children: [
          {
            type: 'div',
            props: {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
              },
              children: [
                {
                  type: 'div',
                  props: {
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      fontSize: '28px',
                      fontWeight: 700,
                      color: '#818cf8',
                    },
                    children: '</> ForgeDevBox',
                  },
                },
                {
                  type: 'div',
                  props: {
                    style: {
                      display: 'flex',
                      padding: '10px 20px',
                      borderRadius: '999px',
                      backgroundColor: 'rgba(16, 185, 129, 0.14)',
                      border: '1px solid rgba(52, 211, 153, 0.45)',
                      color: '#34d399',
                      fontSize: '20px',
                      fontWeight: 600,
                    },
                    children: card.badge,
                  },
                },
              ],
            },
          },
          {
            type: 'div',
            props: {
              style: {
                display: 'flex',
                flexDirection: 'column',
                gap: '20px',
                width: '100%',
              },
              children: [
                {
                  type: 'div',
                  props: {
                    style: {
                      display: 'flex',
                      fontSize: '22px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.12em',
                      color: '#a5b4fc',
                      fontWeight: 600,
                    },
                    children: card.category,
                  },
                },
                {
                  type: 'div',
                  props: {
                    style: {
                      display: 'flex',
                      fontSize: '56px',
                      fontWeight: 700,
                      lineHeight: 1.12,
                      color: '#ffffff',
                    },
                    children: card.title,
                  },
                },
                {
                  type: 'div',
                  props: {
                    style: {
                      display: 'flex',
                      fontSize: '26px',
                      lineHeight: 1.4,
                      color: '#cbd5e1',
                      maxWidth: '980px',
                    },
                    children: card.subtitle,
                  },
                },
              ],
            },
          },
          {
            type: 'div',
            props: {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                borderTop: '1px solid rgba(148, 163, 184, 0.2)',
                paddingTop: '24px',
                fontSize: '20px',
                color: '#94a3b8',
              },
              children: [
                {
                  type: 'div',
                  props: {
                    style: { display: 'flex' },
                    children: 'Runs 100% locally in your browser · Zero telemetry · Free forever',
                  },
                },
                {
                  type: 'div',
                  props: {
                    style: { display: 'flex' },
                    children: 'Rust + WebAssembly',
                  },
                },
              ],
            },
          },
        ],
      },
    } as unknown as ReactNode,
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: 'Inter', data: fontRegular, weight: 400, style: 'normal' },
        { name: 'Inter', data: fontBold, weight: 700, style: 'normal' },
      ],
    }
  );

  const resvg = new Resvg(svg);
  const pngBuffer = new Uint8Array(resvg.render().asPng());

  return new Response(pngBuffer, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};
