#!/usr/bin/env node
// commit-msg git hook (via lefthook) and CI commit check.
//   node tools/checks/check-commit-msg.mjs <file>      commit-msg hook
//   node tools/checks/check-commit-msg.mjs --stdin     a drafted message on stdin
//   node tools/checks/check-commit-msg.mjs --range A..B   every commit in a range (CI)
// Checks, each driven by tools/checks/config.json:
//   1. Conventional Commits subject                  commitMsg.conventional
//   2. No attribution trailers (Co-authored-by...)   project.team "solo" and project.toolAttribution false
//   3. No blocked terms                              blockedTerms.digests
import { readFileSync } from 'node:fs';
import { git } from './lib/common.mjs';
import { cleanMessage, problemsFor } from './lib/commit-msg.mjs';

function report(label, problems) {
  console.error(`\n✖ ${label}:`);
  for (const p of problems) console.error(`  - ${p}`);
}

const args = process.argv.slice(2);
let failed = false;
if (args[0] === '--range') {
  const r = args[1] || '';
  let [from, to] = r.includes('..') ? r.split(/\.\.\.?/) : ['', r];
  to ||= 'HEAD';
  const validFrom = from && !/^0+$/.test(from) && git(['rev-parse', '--verify', '-q', `${from}^{commit}`]) !== null;
  const out = git(['log', '--format=%H%x00%B%x1e', ...(validFrom ? [`${from}..${to}`] : ['-1', to])]) || '';
  for (const rec of out.split('\x1e')) {
    const [sha, body] = rec.replace(/^\n/, '').split('\0');
    if (!sha) continue;
    const p = problemsFor(cleanMessage(body || ''));
    if (p.length) {
      failed = true;
      report(`Commit ${sha.slice(0, 8)} message`, p);
    }
  }
} else {
  let raw;
  try {
    raw = args[0] === '--stdin' || !args[0] ? readFileSync(0, 'utf8') : readFileSync(args[0], 'utf8');
  } catch (e) {
    console.error(`✖ check-commit-msg: cannot read message (${e.message})`);
    process.exit(1);
  }
  const p = problemsFor(cleanMessage(raw));
  if (p.length) {
    failed = true;
    report('Commit message rejected', p);
  }
}
if (failed) console.error('');
process.exit(failed ? 1 : 0);
