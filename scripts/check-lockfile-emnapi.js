#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const REQUIRED = [
  'node_modules/@emnapi/core',
  'node_modules/@emnapi/runtime',
  'node_modules/@emnapi/wasi-threads',
];

const BINDING = 'node_modules/@unrs/resolver-binding-wasm32-wasi';

const lockPath = path.join(process.cwd(), 'package-lock.json');
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
const keys = Object.keys(lock.packages || {});

const missing = REQUIRED.filter((k) => !keys.includes(k));
const nested = keys.filter((k) => k.startsWith(`${BINDING}/node_modules/@emnapi/`));

if (missing.length === 0 && nested.length === 0) {
  console.log(`OK: ${REQUIRED.length} top-level @emnapi entries, no nested copies.`);
  process.exit(0);
}

if (missing.length > 0) {
  console.error('FAIL: @emnapi entries missing from package-lock.json:');
  missing.forEach((k) => console.error(`  - ${k}`));
  console.error('\nThe lockfile was written by an npm that prunes optional deps (npm 11+).');
  console.error('EAS `npm ci` will fail on this. Regenerate it, then re-run this check.');
}

if (nested.length > 0) {
  console.error('\nFAIL: nested @emnapi copies under the wasm32-wasi binding:');
  nested.forEach((k) => console.error(`  - ${k}`));
  const required = lock.packages[BINDING]?.dependencies?.['@emnapi/core'];
  console.error(
    `\nThe root devDependency pin has drifted from the version the binding requires${
      required ? ` (${required})` : ''
    }.`
  );
  console.error('Nested copies are optional again and will be pruned by the next npm 11 write.');
  console.error('Fix: set @emnapi/core and @emnapi/runtime in devDependencies to that version.');
}

process.exit(1);
