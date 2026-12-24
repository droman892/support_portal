#!/usr/bin/env node
// Git pre-commit formatter (called by lefthook with {staged_files}). Applies the same config.format rules
// as format-on-edit, so formatting is defined once. lefthook re-stages fixed files (stage_fixed).
// Exit 1 if a formatter fails (for example a syntax error it cannot format).
import { existsSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { PROJECT_DIR, tail } from './lib/common.mjs';
import { formatRuleFor, formatFile } from './lib/format.mjs';

let failed = 0;
for (const f of process.argv.slice(2)) {
  const abs = isAbsolute(f) ? f : resolve(PROJECT_DIR, f);
  if (!existsSync(abs)) continue;
  const rule = formatRuleFor(abs);
  if (!rule) continue;
  for (const r of formatFile(abs, rule)) {
    failed++;
    console.error(`✖ ${f}: \`${r.command}\` failed (exit ${r.status})\n${tail(r.output, 20).replace(/^/gm, '  | ')}`);
  }
}
process.exit(failed ? 1 : 0);
