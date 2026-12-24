#!/usr/bin/env node
// Git pre-commit secret scan (called by lefthook). Uses gitleaks if installed, otherwise a built-in scanner.
// It protects every commit, whoever makes it.
import { spawnSync } from 'node:child_process';
import { git, parseAddedLines, matchesAny } from './lib/common.mjs';
import { findSecrets, redact, DEFAULT_SECRET_SCAN_IGNORE } from './lib/patterns.mjs';

const hasGitleaks =
  spawnSync('gitleaks', ['version'], { stdio: 'ignore', shell: process.platform === 'win32' })
    .status === 0;

if (hasGitleaks) {
  // `protect --staged` scans only what is about to be committed (gitleaks v8).
  const r = spawnSync('gitleaks', ['protect', '--staged', '--redact', '--no-banner', '-v'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  process.exit(r.status ?? 1);
}

const diff = git(['diff', '--cached', '-U0', '--no-color', '--no-ext-diff']) || '';
const hits = findSecrets(parseAddedLines(diff), (f) => matchesAny(f, DEFAULT_SECRET_SCAN_IGNORE));
if (hits.length) {
  console.error('\n✖ Possible secrets in staged changes (commit blocked):');
  for (const h of hits) console.error(`  ${h.file}:${h.line}  [${h.kind}]  ${redact(h.text)}`);
  console.error(
    '\nMove secrets to environment variables. False positive? Add `gitleaks:allow` as a comment on that line.',
  );
  console.error(
    'Tip: install gitleaks for stronger scanning (Windows: winget install gitleaks).\n',
  );
  process.exit(1);
}
process.exit(0);
