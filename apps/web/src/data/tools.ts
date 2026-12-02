export type ToolCategory =
  | 'Data & JSON'
  | 'Auth & Crypto'
  | 'Docs & Text'
  | 'Encoders & Web';

export interface ToolFaq {
  question: string;
  answer: string;
}

export interface ToolCommonError {
  symptom: string;
  cause: string;
  fix: string;
}

export interface ToolDefinition {
  slug: string;
  name: string;
  shortName: string;
  category: ToolCategory;
  badge: string;
  wave: 1 | 2;
  tagline: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  h1: string;
  privacySensitive: boolean;
  engineBadge: string;
  sampleLabel: string;
  sampleInput: string;
  howItWorks: string[];
  commonErrors: ToolCommonError[];
  securityNote: string;
  faqs: ToolFaq[];
  relatedSlugs: string[];
}

export const ALL_TOOLS: ToolDefinition[] = [
  // ================= WAVE 1 (8 CORE TOOLS) =================
  {
    slug: 'json-formatter',
    name: 'JSON Formatter, Validator & Tree Explorer',
    shortName: 'JSON Formatter',
    category: 'Data & JSON',
    badge: 'Rust/WASM',
    wave: 1,
    tagline:
      'Format, validate, repair, minify, sort keys, and query JSON with JSONPath at near-native Rust speed.',
    seoTitle: 'JSON Formatter, Validator & Tree Explorer Online — ForgeDevBox',
    seoDescription:
      'Free offline-capable JSON formatter, validator, minifier, key sorter, and JSONPath explorer powered by Rust & WebAssembly. Zero server uploads.',
    keywords: [
      'json formatter',
      'json validator',
      'json beautifier',
      'json minifier',
      'json tree viewer',
      'jsonpath tester',
    ],
    h1: 'JSON Formatter & Validator',
    privacySensitive: false,
    engineBadge: 'serde_json (WASM Worker)',
    sampleLabel: 'Load Sample API Payload',
    sampleInput: `{
  "service": "devforge-api",
  "version": "2.4.0",
  "features": {
    "rustWasm": true,
    "zeroUploads": true
  },
  "endpoints": [
    { "path": "/v1/tokens", "methods": ["GET", "POST"], "latencyMs": 12 },
    { "path": "/v1/health", "methods": ["GET"], "latencyMs": 3 }
  ]
}`,
    howItWorks: [
      'Your input is sent to a dedicated Web Worker running Rust serde_json compiled to WebAssembly, keeping typing smooth even on multi-megabyte payloads.',
      'Enable Sort Keys to recursively alphabetize object keys for clean git diffs, or switch to Minify to strip unnecessary whitespace.',
      'Use Repair Comments & Trailing Commas to clean JSONC-style config files into strict RFC 8259 JSON, or filter nodes live using JSONPath queries like $.endpoints[*].path.',
    ],
    commonErrors: [
      {
        symptom: 'trailing comma at line X column Y',
        cause: 'RFC 8259 JSON forbids commas after the last property in an object or item in an array.',
        fix: 'Click "Repair JSON" to strip trailing commas and // comments automatically.',
      },
      {
        symptom: 'key must be a string',
        cause: 'Unquoted keys ({foo: 1}) or single-quoted keys ({\'foo\': 1}) are valid JavaScript objects, not strict JSON.',
        fix: 'Wrap property names and string literals in double quotes (").',
      },
    ],
    securityNote:
      'All JSON parsing and formatting happens inside an isolated browser Web Worker. Verify zero outbound network traffic anytime in DevTools.',
    faqs: [
      {
        question: 'Does ForgeDevBox upload my JSON to a server?',
        answer:
          'Never. ForgeDevBox runs Rust serde_json compiled to WebAssembly completely inside your browser and enforces connect-src self CSP headers.',
      },
      {
        question: 'Can I preserve original key order instead of sorting alphabetically?',
        answer:
          'Yes. ForgeDevBox uses serde_json with preserve_order enabled, so key order is preserved by default unless you enable Sort Keys.',
      },
      {
        question: 'What JSONPath syntax is supported?',
        answer:
          'You can filter payloads using root ($), dot properties (.items), bracket keys ([\'name\']), array indices ([0], [-1]), wildcards ([*]), and recursive descent (..id).',
      },
    ],
    relatedSlugs: ['data-format-converter', 'json-to-code', 'text-diff-checker'],
  },
  {
    slug: 'data-format-converter',
    name: 'Data Format Converter (JSON, YAML, TOML, XML, CSV, .env)',
    shortName: 'Format Converter',
    category: 'Data & JSON',
    badge: 'Wave 2 · Rust',
    wave: 2,
    tagline:
      'Convert seamlessly between JSON, YAML, TOML, XML, CSV, and .env files locally using Rust serde parsers.',
    seoTitle: 'JSON, YAML, TOML, XML, CSV & .env Converter Online — ForgeDevBox',
    seoDescription:
      'Bidirectional converter between JSON, YAML, TOML, XML, CSV, and .env configs powered by Rust & WebAssembly. 100% client-side with zero uploads.',
    keywords: [
      'json to yaml',
      'yaml to json',
      'json to toml',
      'xml to json',
      'json to csv',
      'env to json',
    ],
    h1: 'JSON ↔ YAML ↔ TOML ↔ XML ↔ CSV Converter',
    privacySensitive: false,
    engineBadge: 'serde_yaml_ng + toml + quick-xml + csv (WASM)',
    sampleLabel: 'Load Sample Config',
    sampleInput: `{
  "service": "devforge",
  "port": 4321,
  "features": {
    "wasm": true,
    "offlinePwa": true
  },
  "routes": ["json-formatter", "jwt-decoder", "cron-parser"]
}`,
    howItWorks: [
      'Parses your chosen input format in Rust into an ordered intermediate AST before serializing cleanly into the target format.',
      'Preserves XML attributes (@attr) and text nodes (#text) cleanly during roundtrip conversions.',
      'Flattens nested objects automatically when exporting to CSV columns or .env UPPER_SNAKE_CASE variables.',
    ],
    commonErrors: [
      {
        symptom: 'YAML indentation / tab error',
        cause: 'YAML forbids literal Tab characters for indentation.',
        fix: 'Replace leading tabs with 2 spaces before converting.',
      },
      {
        symptom: 'TOML cannot serialize top-level array',
        cause: 'TOML documents require a root key-value table.',
        fix: 'ForgeDevBox automatically wraps root arrays into an items = [...] table when targeting TOML.',
      },
    ],
    securityNote:
      'Convert sensitive Kubernetes manifests, .env files, and Docker Compose YAML safely without uploading secrets.',
    faqs: [
      {
        question: 'Which YAML specification is used?',
        answer:
          'ForgeDevBox uses serde_yaml_ng supporting YAML 1.2 parsing and clean serialization.',
      },
      {
        question: 'How are nested JSON keys converted to .env or CSV?',
        answer:
          'Nested objects are flattened using underscore-separated UPPER_SNAKE_CASE for .env and dot-notation column headers for CSV.',
      },
    ],
    relatedSlugs: ['json-formatter', 'json-to-code', 'gzip-brotli-compressor'],
  },
  {
    slug: 'json-to-code',
    name: 'JSON to Code Generator & JSON Schema Validator',
    shortName: 'JSON → Code & Schema',
    category: 'Data & JSON',
    badge: 'Wave 2 · Rust',
    wave: 2,
    tagline:
      'Generate TypeScript interfaces, Zod schemas, Rust serde structs, Go structs, Python Pydantic models, and validate JSON Schema locally.',
    seoTitle: 'JSON to TypeScript, Rust, Go, Zod & JSON Schema Generator — ForgeDevBox',
    seoDescription:
      'Convert sample JSON into TypeScript interfaces, Zod schemas, Rust serde structs, Go structs, Python Pydantic models, and validate JSON Schemas locally.',
    keywords: [
      'json to typescript',
      'json to rust struct',
      'json to go struct',
      'json to zod',
      'json schema validator',
      'json to pydantic',
    ],
    h1: 'JSON to Types & Schema Validator',
    privacySensitive: false,
    engineBadge: 'Rust AST Inference + Schema Validator',
    sampleLabel: 'Load Sample API Response',
    sampleInput: `{
  "userId": 42,
  "username": "ada_lovelace",
  "isAdmin": true,
  "tags": ["rust", "wasm"],
  "profile": {
    "role": "architect",
    "verifiedAt": null
  }
}`,
    howItWorks: [
      'Inspects JSON arrays and nested objects recursively in Rust, merging optional keys across object arrays into unified typed structs.',
      'Generates idiomatic naming and serde/json tags (camelCase for TypeScript, snake_case + #[serde(rename)] for Rust, PascalCase + json tags for Go).',
      'Switch to Schema Validator to validate any JSON document against Draft-07 / 2020-12 JSON Schema rules with exact JSONPath failure pointers.',
    ],
    commonErrors: [
      {
        symptom: 'Inferred field marked optional or unknown',
        cause: 'Sample JSON contained null or an empty array [], so element types could not be observed.',
        fix: 'Include at least one non-null example value inside sample arrays for tighter type inference.',
      },
    ],
    securityNote:
      'Generate strongly typed SDK models directly from sensitive production API responses without exposing internal schemas.',
    faqs: [
      {
        question: 'Does the TypeScript generator handle arrays of objects?',
        answer:
          'Yes. Heterogeneous objects inside an array are merged so missing or null fields automatically become optional properties (field?: T).',
      },
      {
        question: 'Can I validate against JSON Schema $ref definitions?',
        answer:
          'Yes. Internal JSON Pointer references such as #/$defs/User and #/definitions/User are resolved locally.',
      },
    ],
    relatedSlugs: ['json-formatter', 'data-format-converter', 'text-diff-checker'],
  },
  {
    slug: 'jwt-decoder',
    name: 'JWT Decoder, Inspector & Signature Verifier',
    shortName: 'JWT Decoder',
    category: 'Auth & Crypto',
    badge: 'Local SubtleCrypto',
    wave: 1,
    tagline:
      'Decode JSON Web Token headers and claims, inspect exp/iat/nbf timestamps, and verify HS256/RS256/ES256 signatures locally.',
    seoTitle: 'JWT Decoder & Local Signature Verifier Online — ForgeDevBox',
    seoDescription:
      'Decode and inspect JWT headers, payloads, expiration claims, and verify HS256/RS256/ES256 signatures 100% client-side with zero server requests.',
    keywords: [
      'jwt decoder',
      'json web token decoder',
      'jwt inspector',
      'verify jwt signature',
      'decode bearer token',
    ],
    h1: 'JWT Decoder & Verifier',
    privacySensitive: true,
    engineBadge: 'Rust Base64URL + WebCrypto SubtleCrypto',
    sampleLabel: 'Load Sample HS256 JWT',
    sampleInput:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfOWY0YTgyIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxODk5OTk5OTk5fQ.qV3oQx4zJ2sN4rW6X0sY4J3Z8u1eF2L0zX4n3T5Y7pQ',
    howItWorks: [
      'Strips optional "Bearer " prefixes, splits header.payload.signature, and decodes Base64URL segments cleanly in Rust/WASM.',
      'Converts numeric claims (exp, iat, nbf, auth_time) into UTC, local timezone strings, and live expiration countdowns.',
      'Optional verification checks HS256/HS384/HS512 secrets or RS256/ES256/PS256 PEM/JWK public keys locally using your browser SubtleCrypto API.',
    ],
    commonErrors: [
      {
        symptom: 'Expected 3 dot-separated JWT segments',
        cause: 'Encrypted JWE tokens have 5 segments, or the pasted token was truncated.',
        fix: 'Ensure you pasted all three Base64URL parts separated by dots (header.payload.signature).',
      },
      {
        symptom: 'Signature invalid even though payload matches',
        cause: 'Trailing newlines in secrets, Base64-encoded secrets not toggled, or wrong public key.',
        fix: 'Verify whether your HMAC secret is raw UTF-8 text or Base64-encoded, and confirm matching alg in the header.',
      },
    ],
    securityNote:
      'JWT Decoder runs in Sensitive Mode by default: tokens are never saved to localStorage or URL history (tab-scoped sessionStorage only), and signing secrets stay strictly in memory.',
    faqs: [
      {
        question: 'Is it safe to paste production JWTs here?',
        answer:
          'Yes. ForgeDevBox is a static site with zero backend servers. Decoding and SubtleCrypto signature checks execute exclusively on your device, and Sensitive Mode prevents saving tokens to browser storage.',
      },
      {
        question: 'Which signature verification algorithms are supported?',
        answer:
          'Local verification supports HS256, HS384, HS512 (shared secret) as well as RS256, RS384, RS512, PS256, ES256, and ES384 using SPKI PEM public keys or JWK JSON.',
      },
    ],
    relatedSlugs: ['base64-encoder-decoder', 'hash-generator', 'uuid-timestamp-converter'],
  },
  {
    slug: 'hash-generator',
    name: 'Hash, Checksum & HMAC Generator (Text & Files)',
    shortName: 'Hash Generator',
    category: 'Auth & Crypto',
    badge: 'Streaming WASM',
    wave: 1,
    tagline:
      'Compute MD5, SHA-1, SHA-256, SHA-384, SHA-512, SHA3-256, BLAKE3, CRC32, and HMAC digests for text or large local files.',
    seoTitle: 'SHA-256, MD5, BLAKE3 & HMAC Hash Generator Online — ForgeDevBox',
    seoDescription:
      'Generate MD5, SHA-1, SHA-256, SHA-512, SHA3, BLAKE3, CRC32, and HMAC hashes in the browser. Stream multi-GB local files without uploading.',
    keywords: [
      'sha256 generator',
      'md5 hash generator',
      'blake3 hash online',
      'file checksum verifier',
      'hmac sha256 generator',
    ],
    h1: 'Hash, Checksum & HMAC Generator',
    privacySensitive: true,
    engineBadge: 'Rust Crypto + Streaming FileHasher',
    sampleLabel: 'Load Sample Text',
    sampleInput: 'devforge-verified-payload-v1',
    howItWorks: [
      'Text inputs compute 8 standard cryptographic and checksum digests simultaneously in Rust/WASM.',
      'Enter an optional HMAC secret key to compute HMAC-SHA256 and HMAC-SHA512 webhook signatures.',
      'Drop any large local file (even gigabyte ISOs) to stream-hash it in 2MB chunks using StreamingHasher without crashing browser memory.',
    ],
    commonErrors: [
      {
        symptom: 'Checksum does not match downloaded release',
        cause: 'Trailing newline added when hashing text, or corrupted download file.',
        fix: 'Use the file dropzone for exact byte-for-byte file checksum verification.',
      },
    ],
    securityNote:
      'Local files are read via File.slice() directly in browser memory. Zero bytes are ever uploaded.',
    faqs: [
      {
        question: 'Can it verify checksums of large ISO or ZIP files?',
        answer:
          'Yes. ForgeDevBox reads dropped files sequentially in 2MB chunks through Rust StreamingHasher, keeping RAM usage tiny even on multi-gigabyte files.',
      },
    ],
    relatedSlugs: ['jwt-decoder', 'base64-encoder-decoder', 'uuid-timestamp-converter'],
  },
  {
    slug: 'uuid-timestamp-converter',
    name: 'UUID, ULID, NanoID Generator & Timestamp Converter',
    shortName: 'UUID & Timestamps',
    category: 'Auth & Crypto',
    badge: 'Wave 2 · Rust',
    wave: 2,
    tagline:
      'Generate CSPRNG UUID v4, time-ordered UUID v7, ULID, and NanoIDs; inspect embedded timestamps; convert Unix epochs across timezones.',
    seoTitle: 'UUID v4/v7, ULID, NanoID & Unix Timestamp Converter — ForgeDevBox',
    seoDescription:
      'Generate batch UUID v4, UUID v7, ULID, and NanoIDs using CSPRNG, inspect ID creation timestamps, and convert Unix epochs across timezones locally.',
    keywords: [
      'uuid generator',
      'uuid v7 generator',
      'ulid generator',
      'unix timestamp converter',
      'epoch to date',
    ],
    h1: 'UUID / ULID Generator & Timestamp Converter',
    privacySensitive: false,
    engineBadge: 'crypto.getRandomValues + Rust WASM',
    sampleLabel: 'Load Sample ID',
    sampleInput: '0195a8f2-1c40-7b22-9a14-6c2d3e4f5a6b',
    howItWorks: [
      'Uses your browser hardware CSPRNG (crypto.getRandomValues) passed into Rust WASM to mint RFC 9562 UUID v4/v7, ULIDs, and NanoIDs.',
      'Paste any existing UUID, ULID, or MongoDB ObjectId to decode its version, variant, and embedded creation timestamp.',
      'Convert Unix seconds, milliseconds, microseconds, or nanoseconds ↔ ISO 8601 ↔ UTC and global timezones instantly.',
    ],
    commonErrors: [
      {
        symptom: 'Timestamp converts to year 1970 or 58,000+',
        cause: 'Seconds vs milliseconds vs nanoseconds unit mismatch.',
        fix: 'Select the matching epoch precision (10 digits = seconds, 13 = ms, 16 = µs, 19 = ns) or click Auto-Detect.',
      },
    ],
    securityNote:
      'All identifiers are generated strictly client-side using Web Crypto CSPRNG entropy.',
    faqs: [
      {
        question: 'Why use UUID v7 or ULID instead of UUID v4?',
        answer:
          'UUID v7 and ULID embed a 48-bit millisecond timestamp in the leading bits, making them chronologically sortable for database B-tree primary keys.',
      },
    ],
    relatedSlugs: ['jwt-decoder', 'cron-parser', 'hash-generator'],
  },
  {
    slug: 'markdown-previewer',
    name: 'Markdown Live Previewer & GFM Exporter',
    shortName: 'Markdown Previewer',
    category: 'Docs & Text',
    badge: 'Rust pulldown-cmark',
    wave: 1,
    tagline:
      'Write GitHub Flavored Markdown with live split preview, Mermaid diagrams, KaTeX math, TOC extraction, and XSS-safe HTML export.',
    seoTitle: 'Markdown Previewer & Live GFM Editor Online — ForgeDevBox',
    seoDescription:
      'Instant GitHub Flavored Markdown editor and previewer with Mermaid diagrams, KaTeX math, table of contents, and ammonia XSS sanitization.',
    keywords: [
      'markdown previewer',
      'online markdown editor',
      'gfm preview',
      'markdown to html',
      'mermaid markdown editor',
    ],
    h1: 'Markdown Live Previewer',
    privacySensitive: false,
    engineBadge: 'pulldown-cmark + ammonia (WASM)',
    sampleLabel: 'Load README & Mermaid Sample',
    sampleInput: `# ForgeDevBox Engineering Notes

Write **GitHub Flavored Markdown** with zero latency and automatic XSS sanitization via Rust \`ammonia\`.

## Capabilities Checklist

- [x] GFM tables, strikethrough & task lists
- [x] Automatic Table of Contents extraction
- [x] Inline math like $E = mc^2$ and block equations
- [x] Lazy-loaded Mermaid diagrams

| Engine | Role | Memory Safety |
| :--- | :--- | :--- |
| \`pulldown-cmark\` | Pull-based GFM parser | Rust |
| \`ammonia\` | Strict HTML sanitizer | Rust |

\`\`\`mermaid
flowchart LR
  Markdown["Markdown Input"] --> Rust["Rust pulldown-cmark + ammonia"]
  Rust --> Preview["Safe HTML + Mermaid + KaTeX"]
\`\`\`

$$
\\text{Throughput} = \\frac{\\text{Bytes Processed}}{\\text{Worker Latency}}
$$
`,
    howItWorks: [
      'Markdown text passes to a dedicated Web Worker running pulldown-cmark, a streaming zero-AST pull parser in Rust.',
      'All generated HTML passes through ammonia in Rust to strip dangerous scripts or event handlers before reaching the DOM.',
      'Mermaid and KaTeX bundles lazy-load on demand only when your document includes mermaid code fences or LaTeX math.',
    ],
    commonErrors: [
      {
        symptom: 'GFM table does not render as a table',
        cause: 'Missing header separator row (| --- | --- |) or blank line before the table.',
        fix: 'Ensure a blank line precedes the table and every column includes a separator dash row.',
      },
    ],
    securityNote:
      'ForgeDevBox sanitizes HTML output inside Rust using ammonia before rendering, protecting you when previewing untrusted README files.',
    faqs: [
      {
        question: 'Does this support GitHub Flavored Markdown (GFM)?',
        answer:
          'Yes. Tables, task list checkboxes, strikethrough, footnotes, heading anchors, and fenced code blocks are enabled out of the box.',
      },
    ],
    relatedSlugs: ['text-diff-checker', 'case-string-utilities', 'json-formatter'],
  },
  {
    slug: 'text-diff-checker',
    name: 'Text & Code Diff Checker',
    shortName: 'Diff Checker',
    category: 'Docs & Text',
    badge: 'Rust similar',
    wave: 1,
    tagline:
      'Compare two texts, configs, or JSON snippets line-by-line, word-by-word, or char-by-char and export unified patches.',
    seoTitle: 'Online Text & Code Diff Checker — ForgeDevBox',
    seoDescription:
      'Compare two texts side-by-side or inline using Rust similar diff engine. Supports word/char diffing, whitespace ignore, and unified git patch export.',
    keywords: [
      'text diff checker',
      'code compare online',
      'diff tool',
      'compare two strings',
      'unified patch generator',
    ],
    h1: 'Text & Code Diff Checker',
    privacySensitive: false,
    engineBadge: 'Rust similar crate (WASM)',
    sampleLabel: 'Load Config Diff Sample',
    sampleInput: `{
  "app": "devforge",
  "cacheTtl": 300,
  "features": {
    "wasmWorker": false,
    "pwa": true
  }
}`,
    howItWorks: [
      'Computes fast Myers/Patience diffs in Rust via the similar crate inside a Web Worker.',
      'Toggle between Line, Word, and Character diff granularity, plus Ignore Whitespace and Ignore Case options.',
      'Copy a standard git-compatible unified diff patch with 1 click.',
    ],
    commonErrors: [
      {
        symptom: 'Every line shows changed due to formatting',
        cause: 'Indentation or line-ending differences between files.',
        fix: 'Enable "Ignore Whitespace" or format both JSON inputs first using the JSON Formatter.',
      },
    ],
    securityNote:
      'Compare .env files, production configs, and source code safely — nothing ever leaves your machine.',
    faqs: [
      {
        question: 'What is the difference between Line, Word, and Character diff?',
        answer:
          'Line diff highlights whole added/removed lines like git diff. Word and Character modes pinpoint inline edits within long prose or single-line JSON strings.',
      },
    ],
    relatedSlugs: ['json-formatter', 'markdown-previewer', 'case-string-utilities'],
  },
  {
    slug: 'regex-tester',
    name: 'Regex Tester, Debugger & Replace Workbench',
    shortName: 'Regex Tester',
    category: 'Docs & Text',
    badge: 'ReDoS-Safe Rust',
    wave: 1,
    tagline:
      'Test regular expressions with live Unicode-accurate match highlighting, named capture groups, replace preview, and ReDoS immunity.',
    seoTitle: 'Online Regex Tester & Debugger (ReDoS-Safe Rust Engine) — ForgeDevBox',
    seoDescription:
      'Test regular expressions live with capture groups, replace preview, cheat sheet presets, and linear-time ReDoS protection powered by Rust regex.',
    keywords: [
      'regex tester',
      'regular expression debugger',
      'online regex matcher',
      'rust regex tester',
      'regex replace preview',
    ],
    h1: 'Regex Tester & Debugger',
    privacySensitive: false,
    engineBadge: 'Rust regex (Linear-Time O(n))',
    sampleLabel: 'Load Log Parsing Sample',
    sampleInput: `2026-11-30T14:22:05Z [INFO] user=ada@forgedevbox.dev ip=192.168.1.42 status=200
2026-11-30T14:22:09Z [WARN] user=linus@forgedevbox.dev ip=10.0.0.18 status=429
2026-11-30T14:22:15Z [ERROR] user=grace@forgedevbox.dev ip=172.16.0.9 status=500`,
    howItWorks: [
      'Runs Rust finite-automata regex engine inside a Web Worker, guaranteeing linear-time matching with zero catastrophic backtracking freezes.',
      'Converts UTF-8 byte offsets to UTF-16 code units so emojis and Unicode characters highlight accurately.',
      'Inspect numbered and named capture groups ((?P<name>...)) and test replacement templates ($1, $name) live.',
    ],
    commonErrors: [
      {
        symptom: 'look-around, including look-ahead and look-behind, is not supported',
        cause: 'Rust regex guarantees O(n) linear time by disallowing backtracking features like lookaheads (?=...) and backreferences (\\1).',
        fix: 'Toggle "JS RegExp Engine" in the toolbar whenever you specifically need lookarounds or backreferences.',
      },
    ],
    securityNote:
      'Rust regex cannot hang your browser tab on evil patterns like (a+)+b, making it ideal for testing untrusted regex rules.',
    faqs: [
      {
        question: 'Why does ForgeDevBox default to Rust regex instead of JS RegExp?',
        answer:
          'JavaScript RegExp uses backtracking and can freeze browser tabs on complex patterns (ReDoS). Rust regex executes in guaranteed linear time.',
      },
    ],
    relatedSlugs: ['text-diff-checker', 'case-string-utilities', 'url-encoder-decoder'],
  },
  {
    slug: 'case-string-utilities',
    name: 'Case Converter, Line Tools & Invisible Unicode Inspector',
    shortName: 'Case & String Utils',
    category: 'Docs & Text',
    badge: 'Wave 2 · Rust',
    wave: 2,
    tagline:
      'Convert camelCase/snake_case/kebab-case, sort & deduplicate lines, and detect invisible zero-width or Trojan Source Unicode characters.',
    seoTitle: 'Case Converter, Line Sorter & Invisible Unicode Inspector — ForgeDevBox',
    seoDescription:
      'Convert between camelCase, PascalCase, snake_case, kebab-case, sort/dedupe lines, and detect hidden zero-width Unicode characters locally in Rust.',
    keywords: [
      'camelCase to snake_case',
      'case converter online',
      'remove duplicate lines',
      'zero width space detector',
      'unicode inspector',
    ],
    h1: 'Case, Line & Unicode String Utilities',
    privacySensitive: false,
    engineBadge: 'Rust heck + Unicode Inspector (WASM)',
    sampleLabel: 'Load Mixed Identifiers',
    sampleInput: `userAccountId\u200B
api_gateway_endpoint
DevForge-Wasm-Worker
api_gateway_endpoint
MAX_RETRY_COUNT`,
    howItWorks: [
      'Converts identifier lists into camelCase, PascalCase, snake_case, SCREAMING_SNAKE_CASE, kebab-case, Title Case, and Train-Case simultaneously.',
      'Provides 1-click line transforms (Sort A→Z, Z→A, by length, Deduplicate, Reverse, Trim, Remove Empty, Number Lines).',
      'Scans strings for invisible zero-width spaces (U+200B), BOM markers (U+FEFF), NBSPs, and Trojan Source bidi override characters (U+202E).',
    ],
    commonErrors: [
      {
        symptom: 'Code fails to compile or match despite looking identical',
        cause: 'Copy-pasted snippets often contain hidden U+200B zero-width spaces or U+00A0 non-breaking spaces.',
        fix: 'Open the Unicode Inspector tab and click "Strip Invisible Characters".',
      },
    ],
    securityNote:
      'Detecting hidden bidi override characters (Trojan Source) protects code reviews without sending source code to external tools.',
    faqs: [
      {
        question: 'What invisible characters does the Unicode Inspector catch?',
        answer:
          'It flags U+200B/200C/200D zero-width characters, U+FEFF BOM, U+00A0 non-breaking spaces, smart curly quotes, and U+202A–U+202E / U+2066–U+2069 bidi overrides.',
      },
    ],
    relatedSlugs: ['regex-tester', 'text-diff-checker', 'markdown-previewer'],
  },
  {
    slug: 'sql-formatter',
    name: 'SQL Formatter & Query Beautifier',
    shortName: 'SQL Formatter',
    category: 'Docs & Text',
    badge: 'Wave 2 · Rust',
    wave: 2,
    tagline:
      'Format, indent, and standardize SQL queries (PostgreSQL, MySQL, SQLite, Snowflake, BigQuery) cleanly in Rust/WASM.',
    seoTitle: 'Online SQL Formatter & Query Beautifier (Rust WASM) — ForgeDevBox',
    seoDescription:
      'Format and beautify SQL queries cleanly with configurable indentation and uppercase keywords using Rust sqlformat inside your browser.',
    keywords: [
      'sql formatter',
      'sql beautifier online',
      'format postgres query',
      'pretty print sql',
    ],
    h1: 'SQL Formatter & Query Beautifier',
    privacySensitive: false,
    engineBadge: 'Rust sqlformat (WASM Worker)',
    sampleLabel: 'Load Sample CTE Query',
    sampleInput: `with active_orgs as (select id, name, plan_tier from organizations where deleted_at is null and status = 'active') select u.id, u.email, o.name as org_name, count(t.id) as token_count from users u inner join active_orgs o on o.id = u.org_id left join api_tokens t on t.user_id = u.id where u.created_at >= '2026-01-01' group by u.id, u.email, o.name order by token_count desc limit 50;`,
    howItWorks: [
      'Tokenizes and formats SQL statements cleanly in a dedicated Web Worker using pure-Rust sqlformat.',
      'Toggle between 2 spaces, 4 spaces, or tabs, and standardize SQL keywords to UPPERCASE or lowercase.',
      'Preserves string literals, parameters, and nested CTE/subquery structure.',
    ],
    commonErrors: [
      {
        symptom: 'Semicolon-separated batch queries run together',
        cause: 'Multiple statements pasted in one buffer without visual separation.',
        fix: 'sqlformat inserts clean blank lines between separate SQL statements automatically.',
      },
    ],
    securityNote:
      'Never paste proprietary database schemas or customer query filters into server-backed SQL formatters. ForgeDevBox runs 100% locally.',
    faqs: [
      {
        question: 'Does this support PostgreSQL, MySQL, and SQLite syntax?',
        answer:
          'Yes. Standard ANSI SQL, CTEs (WITH), JOINs, window functions, and dialect quotes format cleanly.',
      },
    ],
    relatedSlugs: ['json-formatter', 'text-diff-checker', 'regex-tester'],
  },
  {
    slug: 'base64-encoder-decoder',
    name: 'Base64, Base32, Base58 & Hex Encoder/Decoder',
    shortName: 'Base64 / Hex',
    category: 'Encoders & Web',
    badge: 'Rust/WASM',
    wave: 1,
    tagline:
      'Encode or decode Base64, Base64URL, Base32, Base58, Hex, and image Data URIs locally with binary file drag-and-drop.',
    seoTitle: 'Base64, Base64URL, Base32, Base58 & Hex Encoder/Decoder — ForgeDevBox',
    seoDescription:
      'Fast client-side Base64, Base64URL, Base32, Base58, and Hex converter. Supports binary files, Data URI image preview, and 76-char wrapping.',
    keywords: [
      'base64 decode',
      'base64 encode',
      'base64url decoder',
      'hex to text',
      'image to base64',
    ],
    h1: 'Base64, Base32, Base58 & Hex Converter',
    privacySensitive: false,
    engineBadge: 'base64 + data-encoding + bs58 (WASM)',
    sampleLabel: 'Load Sample Payload',
    sampleInput: 'ForgeDevBox runs Rust/WASM locally with zero server uploads!',
    howItWorks: [
      'Supports Standard Base64, URL-safe Base64URL (- and _), RFC 4648 Base32, Bitcoin-style Base58, and Hexadecimal.',
      'Drag and drop any binary file (PNG, SVG, PDF, certificate) to convert it into Base64 or a ready-to-paste Data URI.',
      'Automatically renders an inline preview when decoding Base64 image Data URIs.',
    ],
    commonErrors: [
      {
        symptom: 'Invalid Base64 input / padding error',
        cause: 'Truncated string or invalid characters outside the Base64 alphabet.',
        fix: 'ForgeDevBox automatically handles both padded and unpadded Base64/Base64URL; ensure no extra prose was copied.',
      },
    ],
    securityNote:
      'Base64 is encoding, not encryption. Everything converts locally in browser memory without ever touching a remote server.',
    faqs: [
      {
        question: 'What is the difference between Base64 and Base64URL?',
        answer:
          'Standard Base64 uses + and / with = padding, which must be escaped in URLs. Base64URL replaces them with - and _ and typically omits padding (used in JWTs).',
      },
    ],
    relatedSlugs: ['jwt-decoder', 'gzip-brotli-compressor', 'url-encoder-decoder'],
  },
  {
    slug: 'url-encoder-decoder',
    name: 'URL Encoder, Decoder & Query Parameter Inspector',
    shortName: 'URL Parser',
    category: 'Encoders & Web',
    badge: 'Rust url crate',
    wave: 1,
    tagline:
      'Percent-encode/decode strings and interactively inspect or edit URL schemes, hosts, paths, and query parameters.',
    seoTitle: 'URL Encoder, Decoder & Query String Parser Online — ForgeDevBox',
    seoDescription:
      'Decode and encode URLs cleanly with RFC 3986 percent-encoding and an interactive query parameter editor powered by Rust.',
    keywords: [
      'url encoder',
      'url decoder',
      'query string parser',
      'urlencode online',
      'percent encoding tool',
    ],
    h1: 'URL Encoder, Decoder & Query Parser',
    privacySensitive: false,
    engineBadge: 'Rust url crate (WASM)',
    sampleLabel: 'Load Complex OAuth URL',
    sampleInput:
      'https://auth.example.com:8443/oauth2/authorize?client_id=forgedevbox_web&redirect_uri=https%3A%2F%2Fforgedevbox.github.io%2Fcallback&scope=openid%20profile%20email&state=xyz%2B123#login',
    howItWorks: [
      'Uses Rust url crate (WHATWG URL standard compliant) to break any URL into scheme, host, port, path, query pairs, and hash fragment.',
      'Edit query parameter keys and values in an interactive table and rebuild a cleanly encoded URL automatically.',
      'Switch to Component Encode/Decode mode for raw string escaping with optional + to space handling.',
    ],
    commonErrors: [
      {
        symptom: 'Double-encoded %2520 sequences',
        cause: 'Calling encodeURIComponent twice on an already encoded query parameter.',
        fix: 'Decode once to inspect the intermediate value, then rebuild cleanly from raw parameter values.',
      },
    ],
    securityNote:
      'OAuth callback URLs often carry authorization codes or tokens. ForgeDevBox parses everything locally with zero network requests.',
    faqs: [
      {
        question: 'When should + decode as a space?',
        answer:
          'In application/x-www-form-urlencoded query strings, + represents a space. In URL paths, + is a literal plus sign. Toggle "+ as space" to match your context.',
      },
    ],
    relatedSlugs: ['base64-encoder-decoder', 'jwt-decoder', 'gzip-brotli-compressor'],
  },
  {
    slug: 'gzip-brotli-compressor',
    name: 'Gzip, Zlib, Deflate & Brotli Compressor / Decompressor',
    shortName: 'Gzip / Brotli',
    category: 'Encoders & Web',
    badge: 'Wave 2 · Rust',
    wave: 2,
    tagline:
      'Compress text or decompress Base64/Hex Gzip, Zlib, Deflate, and Brotli payloads (SAML, HTTP logs, cookies) in Rust/WASM.',
    seoTitle: 'Online Gzip, Deflate, Zlib & Brotli Compressor/Decompressor — ForgeDevBox',
    seoDescription:
      'Compress and decompress Base64 or Hex Gzip, Zlib, Deflate, and Brotli strings locally using pure Rust flate2 and brotli in WebAssembly.',
    keywords: [
      'gzip decompress online',
      'base64 gunzip',
      'brotli decompress',
      'deflate decoder',
      'saml deflate decode',
    ],
    h1: 'Gzip, Deflate & Brotli Compressor',
    privacySensitive: false,
    engineBadge: 'Rust flate2 + brotli (WASM)',
    sampleLabel: 'Load Sample Payload',
    sampleInput: JSON.stringify(
      {
        service: 'devforge',
        repeated: Array.from({ length: 6 }, () => 'rust-wasm-compression-benchmark'),
      },
      null,
      2
    ),
    howItWorks: [
      'Compresses UTF-8 payloads using pure-Rust flate2 (miniz_oxide) or brotli and outputs Base64 or Hex with byte savings metrics.',
      'Decompresses Base64 or Hex compressed payloads automatically by inspecting Gzip (1F 8B) and Zlib (78) headers.',
      'Pipe decompressed JSON or XML straight to the JSON Formatter or Data Format Converter in 1 click.',
    ],
    commonErrors: [
      {
        symptom: 'DECOMPRESS_ERR: corrupt deflate stream',
        cause: 'Raw Deflate (RFC 1951) lacks headers and cannot be distinguished from Brotli automatically.',
        fix: 'Select explicit "brotli" or "deflate" in the algorithm dropdown when decompressing headerless streams.',
      },
    ],
    securityNote:
      'Debug compressed SAML assertions, session cookies, and API response logs completely offline.',
    faqs: [
      {
        question: 'Does this support SAML HTTP-Redirect Base64 + Deflate payloads?',
        answer:
          'Yes. URL-decode the SAMLRequest parameter first if needed, then decompress with algorithm set to Deflate.',
      },
    ],
    relatedSlugs: ['base64-encoder-decoder', 'url-encoder-decoder', 'json-formatter'],
  },
  {
    slug: 'cron-parser',
    name: 'Cron Expression Parser & Next-Run Simulator',
    shortName: 'Cron Parser',
    category: 'Encoders & Web',
    badge: 'Wave 2 · Rust',
    wave: 2,
    tagline:
      'Translate 5-field Unix and 6-field cron expressions into plain English and preview the next 15 scheduled UTC & local runs.',
    seoTitle: 'Cron Expression Parser & Next-Run Schedule Simulator — ForgeDevBox',
    seoDescription:
      'Parse 5-field and 6-field cron expressions into human-readable schedules and simulate upcoming execution times in UTC and local time locally.',
    keywords: [
      'cron expression parser',
      'crontab guru alternative',
      'cron schedule simulator',
      'cron next run times',
    ],
    h1: 'Cron Expression Parser & Simulator',
    privacySensitive: false,
    engineBadge: 'Rust cron + chrono (WASM)',
    sampleLabel: 'Load Weekday Schedule',
    sampleInput: '*/15 9-17 * * 1-5',
    howItWorks: [
      'Supports standard 5-field Unix crontabs (minute hour day-of-month month day-of-week) as well as 6-field and 7-field schedules with seconds/years.',
      'Computes exact future trigger instants in Rust and displays both ISO-8601 UTC and your local timezone.',
      'Includes quick presets for common CI/CD, backup, and Kubernetes CronJob intervals.',
    ],
    commonErrors: [
      {
        symptom: 'Invalid cron expression: day-of-week out of range',
        cause: 'Some dialects use 0-6 (Sun-Sat) while others use 1-7 or MON-FRI.',
        fix: 'Use standard numeric ranges (0-6) or 3-letter weekday abbreviations (MON-FRI).',
      },
    ],
    securityNote:
      'Evaluates schedules locally in WebAssembly using your system clock.',
    faqs: [
      {
        question: 'Can I test 6-field cron expressions with seconds?',
        answer:
          'Yes. Enter either 5 fields (Unix/GitHub Actions) or 6 fields starting with seconds (Quartz/Spring/AWS).',
      },
    ],
    relatedSlugs: ['uuid-timestamp-converter', 'regex-tester', 'json-formatter'],
  },
  {
    slug: 'color-contrast-converter',
    name: 'Color Converter (HEX/RGB/HSL/OKLCH) & WCAG Contrast Checker',
    shortName: 'Color & WCAG',
    category: 'Encoders & Web',
    badge: 'Wave 2 · Rust',
    wave: 2,
    tagline:
      'Convert HEX, RGB, HSL, OKLCH, and CMYK colors, match nearest Tailwind tokens, and verify WCAG 2.1 AA/AAA text contrast ratios.',
    seoTitle: 'HEX, RGB, HSL, OKLCH Color Converter & WCAG Contrast Checker — ForgeDevBox',
    seoDescription:
      'Convert CSS colors across HEX, RGB, HSL, OKLCH, and CMYK, find nearest Tailwind CSS tokens, and verify WCAG 2.1 AA/AAA contrast ratios locally.',
    keywords: [
      'hex to oklch',
      'rgb to hsl',
      'wcag contrast checker',
      'color contrast ratio',
      'oklch color converter',
    ],
    h1: 'Color & WCAG Contrast Converter',
    privacySensitive: false,
    engineBadge: 'Rust OKLab/WCAG Math (WASM)',
    sampleLabel: 'Load Brand Indigo',
    sampleInput: '#818cf8',
    howItWorks: [
      'Accepts #HEX, rgb(...), hsl(...), or oklch(...) strings and computes exact sRGB ↔ OKLab/OKLCH perceptual conversions in Rust.',
      'Calculates WCAG 2.1 relative luminance and contrast ratios between any foreground and background color pair.',
      'Displays live Normal Text (4.5:1 AA / 7:1 AAA) and Large Text (3:1 AA / 4.5:1 AAA) compliance badges.',
    ],
    commonErrors: [
      {
        symptom: 'Text passes AA Large but fails AA Normal',
        cause: 'Contrast ratio sits between 3.0:1 and 4.49:1.',
        fix: 'Darken the background or lighten the foreground until ratio reaches at least 4.5:1.',
      },
    ],
    securityNote:
      'Instant client-side color space conversions with zero network dependencies.',
    faqs: [
      {
        question: 'Why does OKLCH matter for modern CSS?',
        answer:
          'Unlike HSL, OKLCH is perceptually uniform — changing hue at constant lightness and chroma keeps perceived brightness consistent across colors.',
      },
    ],
    relatedSlugs: ['base64-encoder-decoder', 'markdown-previewer', 'json-formatter'],
  },
  {
    slug: 'image-compressor',
    name: 'Image Compressor, Resizer & Format Converter (WebP / JPEG / PNG)',
    shortName: 'Image Compressor',
    category: 'Encoders & Web',
    badge: 'Local Canvas',
    wave: 2,
    tagline:
      'Compress, resize, strip EXIF metadata, and convert PNG, JPEG, WebP, SVG, and AVIF images locally with zero uploads.',
    seoTitle: 'Offline Image Compressor & PNG/WebP/JPEG Converter — ForgeDevBox',
    seoDescription:
      'Compress and resize images or convert PNG, JPEG, WebP, SVG, and AVIF locally in your browser. Automatically strips EXIF/GPS metadata with zero server uploads.',
    keywords: [
      'image compressor online',
      'png to webp converter',
      'compress jpeg offline',
      'strip exif metadata',
      'resize image client side',
      'svg to png converter',
    ],
    h1: 'Image Compressor & Format Converter',
    privacySensitive: false,
    engineBadge: 'Browser OffscreenCanvas / Native Codecs',
    sampleLabel: 'Load Sample Graphic',
    sampleInput: 'forgedevbox-sample.png',
    howItWorks: [
      'Decodes PNG, JPEG, WebP, SVG, GIF, or AVIF images in browser memory using createImageBitmap and OffscreenCanvas without uploading a single byte.',
      'Re-encodes directly into WebP, JPEG, or PNG at your chosen quality and dimensions, automatically stripping hidden EXIF camera and GPS metadata.',
      'Supports batch drag-and-drop, side-by-side visual comparison, 1-click Data URI copy, and handoff into the Base64 converter.',
    ],
    commonErrors: [
      {
        symptom: 'Converted PNG is larger than original PNG or WebP',
        cause: 'Browser Canvas PNG encoding is lossless and ignores the lossy quality slider.',
        fix: 'Switch output format to WebP for the smallest file sizes with transparency support, or scale down dimensions.',
      },
      {
        symptom: 'Transparent background turned white in JPEG output',
        cause: 'JPEG does not support alpha transparency.',
        fix: 'Pick your preferred Alpha BG fill color when targeting JPEG, or switch output format to WebP or PNG.',
      },
    ],
    securityNote:
      'Images never leave your device. Re-encoding via Canvas also strips EXIF location, camera serials, and timestamps automatically.',
    faqs: [
      {
        question: 'Does this upload my photos or screenshots to a server?',
        answer:
          'Never. All decoding, resizing, and compression run locally inside your browser using native Canvas codecs.',
      },
      {
        question: 'Does converting an image remove EXIF and GPS metadata?',
        answer:
          'Yes. Drawing the pixels onto a fresh Canvas and exporting a new WebP, JPEG, or PNG strips all embedded EXIF, IPTC, and GPS tags.',
      },
    ],
    relatedSlugs: ['base64-encoder-decoder', 'color-contrast-converter', 'gzip-brotli-compressor'],
  },
  {
    slug: 'qr-code-generator',
    name: 'Offline QR Code Generator (SVG & PNG, Wi-Fi, vCard)',
    shortName: 'QR Code Generator',
    category: 'Encoders & Web',
    badge: 'Rust WASM',
    wave: 2,
    tagline:
      'Generate crisp vector SVG and high-DPI PNG QR codes for URLs, Wi-Fi credentials, vCards, and emails completely offline in Rust WASM.',
    seoTitle: 'Offline QR Code Generator (SVG & PNG, Wi-Fi, vCard) — ForgeDevBox',
    seoDescription:
      'Create vector SVG and crisp PNG QR codes locally using Rust WebAssembly. Supports URLs, Wi-Fi network credentials, vCards, custom colors, margins, and L/M/Q/H error correction with zero tracking.',
    keywords: [
      'offline qr code generator',
      'qr code svg generator',
      'wifi qr code generator offline',
      'vcard qr code generator',
      'private qr code generator',
      'rust wasm qr code',
    ],
    h1: 'QR Code Generator (SVG / PNG)',
    privacySensitive: false,
    engineBadge: 'Rust qrcode Crate / Web Worker',
    sampleLabel: 'Load Sample URL',
    sampleInput: 'https://forgedevbox.github.io/',
    howItWorks: [
      'Encodes URLs, arbitrary text, Wi-Fi configs, vCards, and mailto links locally inside a Web Worker using the Rust qrcode crate.',
      'Outputs standalone crisp-edge SVG vector graphics directly from Rust alongside a module grid for exact-dimension PNG rasterization via Canvas.',
      'Supports L/M/Q/H Reed-Solomon error correction, adjustable quiet-zone margins, custom foreground/background colors, transparent backgrounds, and Base64 Data URI handoff.',
    ],
    commonErrors: [
      {
        symptom: 'QR code looks too dense or fails with DataTooLong',
        cause: 'Binary/UTF-8 payloads above ~2.9 KB exceed QR Code Version 40 capacity, especially at High (H) error correction.',
        fix: 'Shorten the payload or lower error correction from H (30%) to M (15%) or L (7%).',
      },
      {
        symptom: 'Phone camera struggles to scan dark-on-dark or transparent QR code',
        cause: 'QR scanners require strong foreground-to-background contrast and at least a 2–4 module quiet zone.',
        fix: 'Keep dark modules high-contrast against a light background and restore the quiet-zone margin slider to 4.',
      },
    ],
    securityNote:
      'All Wi-Fi passwords, staging URLs, tokens, and contact details are encoded locally in your browser without analytics pixels or server requests.',
    faqs: [
      {
        question: 'Does this QR code generator track scans or send my links to a server?',
        answer:
          'No. Every QR code is encoded directly from your payload into static SVG/PNG pixels in browser memory — there are no redirect shortlinks, tracking pixels, or network calls.',
      },
      {
        question: 'Should I download SVG or PNG?',
        answer:
          'Download SVG for infinite resolution in print, posters, and web CSS. Download PNG (256px to 2048px) for sharing in chat apps, slide decks, or docs.',
      },
    ],
    relatedSlugs: ['url-encoder-decoder', 'base64-encoder-decoder', 'image-compressor'],
  },
];

export const TOOL_CATEGORIES: ToolCategory[] = [
  'Data & JSON',
  'Auth & Crypto',
  'Docs & Text',
  'Encoders & Web',
];

export function getToolBySlug(slug: string): ToolDefinition | undefined {
  return ALL_TOOLS.find((t) => t.slug === slug);
}

// Keep alias for any external test imports
export const WAVE1_TOOLS = ALL_TOOLS;
