export interface GuideSection {
  heading: string;
  paragraphs: string[];
  codeSnippet?: string;
}

export interface GuideDefinition {
  slug: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  category: string;
  readingMinutes: number;
  keywords: string[];
  summary: string;
  relatedToolSlugs: string[];
  sections: GuideSection[];
}

export const DEVELOPER_GUIDES: GuideDefinition[] = [
  {
    slug: 'jwt-claims-and-security',
    title: 'JWT Claims & Signature Security Guide (RFC 7519)',
    seoTitle: 'JWT Claims, Expiration & Signature Security Guide — ForgeDevBox',
    seoDescription:
      'Learn how JSON Web Token headers, exp/iat/nbf claims, and HS256 vs RS256/ES256 signatures work, plus how to avoid alg: none vulnerabilities.',
    category: 'Auth & Security',
    readingMinutes: 5,
    keywords: ['jwt claims', 'rfc 7519', 'jwt alg none', 'hs256 vs rs256', 'decode jwt safely'],
    summary:
      'A concise engineering reference covering JWT structure, standard registered claims, signature algorithms, and production pitfalls.',
    relatedToolSlugs: ['jwt-decoder', 'base64-encoder-decoder', 'hash-generator'],
    sections: [
      {
        heading: 'Anatomy of a JWS JSON Web Token',
        paragraphs: [
          'A standard signed JWT consists of three dot-separated Base64URL segments: Header.Payload.Signature. Because Base64URL is encoding rather than encryption, anyone holding the token can inspect the header and payload claims without knowing the secret.',
          'Always verify signatures server-side before trusting claims, and never send production access tokens to third-party online decoders backed by remote servers.',
        ],
        codeSnippet: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfNDIiLCJleHAiOjE4OTk5OTk5OTl9.<signature>',
      },
      {
        heading: 'Registered Claims (exp, iat, nbf, iss, sub, aud, jti)',
        paragraphs: [
          'NumericDate claims (exp, iat, nbf) use Unix epoch seconds in UTC. Short-lived access tokens typically expire in 5 to 15 minutes and pair with rotating refresh tokens.',
          'Always validate iss (issuer) and aud (audience) alongside exp so tokens minted for one microservice cannot be replayed against another.',
        ],
      },
      {
        heading: 'Critical Vulnerabilities: alg: none & Key Confusion',
        paragraphs: [
          'Never trust the unverified alg header field to choose your verification routine. Reject tokens declaring "alg": "none" unless explicitly required, and pin expected algorithms per key (e.g., allow only RS256 with RSA public keys so an attacker cannot trick an HMAC verifier using the public PEM string).',
        ],
      },
    ],
  },
  {
    slug: 'fix-json-parse-errors',
    title: 'How to Fix Common JSON Syntax & Parse Errors',
    seoTitle: 'Fix Unexpected Token & Common JSON Parse Errors — ForgeDevBox',
    seoDescription:
      'Troubleshoot trailing commas, single quotes, unescaped newlines, and UTF-8 BOM issues in JSON, or convert JSONC/YAML configs cleanly.',
    category: 'Data & Serialization',
    readingMinutes: 4,
    keywords: ['unexpected token in json', 'json trailing comma', 'fix invalid json', 'json parse error'],
    summary:
      'Understand why strict RFC 8259 JSON parsers reject JavaScript-style syntax and how to repair payloads quickly.',
    relatedToolSlugs: ['json-formatter', 'data-format-converter', 'json-to-code'],
    sections: [
      {
        heading: 'Trailing Commas & Comments (JSON vs JSONC)',
        paragraphs: [
          'Unlike JavaScript objects or TypeScript tsconfig.json (JSONC), strict RFC 8259 JSON forbids trailing commas after the final array item or object key as well as // and /* */ comments.',
          'Use the ForgeDevBox JSON Formatter "Repair JSON" action to strip comments and trailing commas cleanly outside string literals.',
        ],
        codeSnippet: '{\n  // Invalid in strict JSON:\n  "enabled": true,\n}',
      },
      {
        heading: 'Single Quotes, Unquoted Keys & Unescaped Control Characters',
        paragraphs: [
          'Every property key and string value in JSON must be wrapped in double quotes ("). Raw literal newlines or tabs inside string values must be escaped as \\n and \\t.',
        ],
      },
    ],
  },
  {
    slug: 'cron-syntax-cheatsheet',
    title: 'Cron Expression Syntax Cheat Sheet & Schedule Patterns',
    seoTitle: 'Cron Expression Syntax Cheat Sheet & Examples — ForgeDevBox',
    seoDescription:
      'Master 5-field Unix and 6-field cron expressions (*, /, -, ,) with practical CI/CD, GitHub Actions, and Kubernetes CronJob examples.',
    category: 'Scheduling & DevOps',
    readingMinutes: 4,
    keywords: ['cron syntax', 'cron cheatsheet', 'every 5 minutes cron', 'github actions schedule cron'],
    summary:
      'Quick reference for 5-field Unix crontabs, operators, UTC caveats, and ready-to-copy production schedules.',
    relatedToolSlugs: ['cron-parser', 'uuid-timestamp-converter'],
    sections: [
      {
        heading: '5-Field Unix Cron Layout',
        paragraphs: [
          'Standard Unix crontabs, Linux cron, GitHub Actions schedules, and Kubernetes CronJobs use five space-separated fields: minute (0–59), hour (0–23), day-of-month (1–31), month (1–12), and day-of-week (0–6, Sun–Sat).',
        ],
        codeSnippet: '┌───────────── minute (0 - 59)\n│ ┌───────────── hour (0 - 23)\n│ │ ┌───────────── day of month (1 - 31)\n│ │ │ ┌───────────── month (1 - 12)\n│ │ │ │ ┌───────────── day of week (0 - 6)\n* * * * *',
      },
      {
        heading: 'Most Common Production Schedules',
        paragraphs: [
          'Use */5 * * * * for every 5 minutes, 0 * * * * for top of every hour, */15 9-17 * * 1-5 for business hours every 15 minutes, and 0 2 * * 0 for weekly Sunday 02:00 UTC backups.',
        ],
      },
    ],
  },
  {
    slug: 'regex-redos-and-cheatsheet',
    title: 'Regex Cheat Sheet & Preventing ReDoS with Linear-Time Rust Regex',
    seoTitle: 'Regex Cheat Sheet & Linear-Time ReDoS Protection — ForgeDevBox',
    seoDescription:
      'Essential regex character classes, quantifiers, and named capture groups, plus how Rust finite-automata regex prevents catastrophic backtracking.',
    category: 'Text & Parsing',
    readingMinutes: 5,
    keywords: ['regex cheatsheet', 'redos protection', 'rust regex vs js regexp', 'named capture group'],
    summary:
      'Write safer, faster regular expressions and understand why backtracking engines hang on nested quantifiers.',
    relatedToolSlugs: ['regex-tester', 'case-string-utilities', 'text-diff-checker'],
    sections: [
      {
        heading: 'Why Backtracking Engines Freeze (ReDoS)',
        paragraphs: [
          'Traditional backtracking engines (like standard JavaScript RegExp or Python re) can take exponential O(2^n) time on nested quantifiers such as ^(a+)+$ when tested against non-matching inputs.',
          'Rust’s regex crate compiles patterns into finite automata that execute in guaranteed O(n) linear time with respect to input length.',
        ],
        codeSnippet: '(?P<level>[A-Z]+)\\s+user=(?P<email>[\\w.+-]+@[\\w.-]+)',
      },
      {
        heading: 'Quick Syntax Reference',
        paragraphs: [
          'Use \\d (digits), \\w (word chars), \\s (whitespace), + (1 or more), * (0 or more), ? (optional / lazy modifier), ^ and $ (start/end anchors), and (?P<name>...) for named capture groups in Rust.',
        ],
      },
    ],
  },
];

export function getGuideBySlug(slug: string): GuideDefinition | undefined {
  return DEVELOPER_GUIDES.find((g) => g.slug === slug);
}
