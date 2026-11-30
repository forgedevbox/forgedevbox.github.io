import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const astroBin = resolve(process.cwd(), 'node_modules/astro/astro.js');

execFileSync(process.execPath, [astroBin, ...args], {
  stdio: 'inherit',
  env: {
    ...process.env,
    ASTRO_TELEMETRY_DISABLED: '1',
  },
});
