# ForgeDevBox

**100% client-side, privacy-first developer workbench powered by Rust, WebAssembly, Astro 5 SSG, React 19, and CodeMirror 6 — deployed free on GitHub Pages.**

## Why ForgeDevBox?

- **Zero Server Uploads**: Enforces `connect-src 'self'` CSP across all pages. Tokens, keys, payloads, and local files never leave your browser.
- **Rust + WASM in Web Workers**: Heavy JSON formatting, diffing, Markdown sanitization (`ammonia`), linear-time regex matching (`regex`), and multi-GB streaming file hashing (`StreamingHasher`) run off the main thread.
- **SEO-First Static Architecture**: Every tool page builds to pure static HTML via Astro 5 (`trailingSlash: 'always'`), featuring `SoftwareApplication`, `FAQPage`, and `BreadcrumbList` JSON-LD schemas, build-time OpenGraph PNG cards, `sitemap-index.xml`, and a `robots.txt`.
- **Offline PWA Ready**: Service Worker precaches static HTML routes, fonts, JS chunks, and `.wasm` modules.

## Wave 1 Tools Included

1. **JSON Formatter, Validator & Tree Explorer** (`serde_json` + JSONPath + comment/comma repair + click-to-copy tree)
2. **JWT Decoder, Claim Inspector & Local Verifier** (`Rust base64url` + browser `SubtleCrypto` HS/RS/PS/ES verification)
3. **Markdown Live Previewer & Exporter** (`pulldown-cmark` + `ammonia` XSS sanitizer + lazy Mermaid & KaTeX + TOC)
4. **Base64 / Base32 / Base58 / Hex Converter** (binary drag-and-drop & Data URI image preview)
5. **URL Encoder, Decoder & Query Parameter Editor** (Rust `url` crate)
6. **Text & Code Diff Checker** (Rust `similar` line/word/char diff & `.patch` export)
7. **Hash, Checksum & HMAC Generator** (`MD5`, `SHA-1`, `SHA-256`, `SHA-384`, `SHA-512`, `SHA3-256`, `BLAKE3`, `CRC32`, `HMAC`, streaming local files)
8. **Regex Tester & Debugger** (ReDoS-safe linear-time Rust `regex` + optional JS `RegExp` lookaround mode)

## Prerequisites

- **Node.js** >= 20 and **pnpm** >= 9
- **Rust** (`rustup`) with `wasm32-unknown-unknown` target + `wasm-pack`

On Windows without Visual Studio C++ Build Tools, you can use the lightweight GNU host toolchain:

```powershell
rustup-init.exe -y --default-host x86_64-pc-windows-gnu --profile minimal
rustup target add wasm32-unknown-unknown
cargo install wasm-pack
```

## Local Development

```bash
pnpm install
pnpm wasm:build
pnpm dev
```

## Testing & Production Build

```bash
pnpm test:rust
pnpm check
pnpm test:web
pnpm build
```
