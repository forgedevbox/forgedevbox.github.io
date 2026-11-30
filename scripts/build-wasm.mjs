import { existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

const rootDir = process.cwd();
const isDev = process.argv.includes('--dev');
const crates = [
  { name: 'devforge-core', out: 'apps/web/src/wasm/pkg-core' },
  { name: 'devforge-formats', out: 'apps/web/src/wasm/pkg-formats' },
  { name: 'devforge-markdown', out: 'apps/web/src/wasm/pkg-markdown' },
  { name: 'devforge-regex', out: 'apps/web/src/wasm/pkg-regex' },
  { name: 'devforge-utils', out: 'apps/web/src/wasm/pkg-utils' },
];

const cargoBin = join(homedir(), '.cargo', 'bin');
const env = {
  ...process.env,
  PATH: existsSync(cargoBin) ? `${cargoBin}${delimiter}${process.env.PATH ?? ''}` : process.env.PATH,
};

function resolveWasmPack() {
  const candidates = [
    'wasm-pack',
    join(cargoBin, process.platform === 'win32' ? 'wasm-pack.exe' : 'wasm-pack'),
  ];
  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore', env });
      return candidate;
    } catch {
      // try next
    }
  }
  return null;
}

const wasmPack = resolveWasmPack();
if (!wasmPack) {
  console.error(
    '[devforge] Error: `wasm-pack` was not found in PATH or ~/.cargo/bin.\n' +
      'Install Rust + wasm32-unknown-unknown + wasm-pack, then rerun `pnpm wasm:build`.'
  );
  process.exit(1);
}

for (const crate of crates) {
  const crateDir = resolve(rootDir, 'crates', crate.name);
  const outDir = resolve(rootDir, crate.out);
  if (!existsSync(outDir)) {
    mkdirSync(outDir, { recursive: true });
  }

  const args = [
    'build',
    crateDir,
    '--target',
    'web',
    '--out-dir',
    outDir,
    isDev ? '--dev' : '--release',
  ];

  console.log(`[devforge] Building WASM crate ${crate.name} -> ${crate.out}`);
  execFileSync(wasmPack, args, { stdio: 'inherit', env });
}

console.log('[devforge] All WASM crates built successfully.');
