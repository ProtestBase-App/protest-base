#!/usr/bin/env node

const { execFileSync } = require('child_process');

const HOOKS_PATH = '.githooks';

function git(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

try {
  if (git(['rev-parse', '--is-inside-work-tree']) === 'true') {
    const current = git(['config', '--local', '--default', '', '--get', 'core.hooksPath']);

    if (current === HOOKS_PATH) {
    } else if (current) {
      console.log(
        `Git hooks: core.hooksPath is "${current}", left as is; the secret scan in ${HOOKS_PATH}/ is not enabled.`
      );
    } else {
      git(['config', '--local', 'core.hooksPath', HOOKS_PATH]);
      console.log(`Git hooks: enabled ${HOOKS_PATH}/ (secret scan before each commit).`);
    }
  }
} catch (error) {
  console.log(
    `Git hooks: skipped (${error instanceof Error ? error.message.split('\n')[0] : String(error)}).`
  );
}
