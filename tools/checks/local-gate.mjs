#!/usr/bin/env node
// git pre-commit, commit-msg and pre-merge-commit hook (run by lefthook first in each).
// Runs the optional local commit gate of this clone, if one is installed. The local gate is part of a developer's
// local-only tooling, which is never committed (see lib/local-layer.mjs), so a fresh clone and CI have none and this
// exits 0. When it exists it decides: its exit code is this hook's exit code.
//
//   node tools/checks/local-gate.mjs [--stage pre-commit|commit-msg|pre-merge-commit]
//
// The local gate is <top-level local-only folder>/hooks/gate-precommit.mjs. The folder is found by digest, so this
// committed file does not name it. If the gate exists but cannot be run, the commit is refused (fail closed).
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, basename, dirname } from 'node:path';
import { isLocalLayerDir } from './lib/local-layer.mjs';

const fail = (msg) => {
  process.stderr.write(`\n✖ local gate (tools/checks/local-gate.mjs): ${msg}\n\n`);
  process.exit(1);
};

const out = (args) => {
  const r = spawnSync('git', args, { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : '';
};
const top = out(['rev-parse', '--show-toplevel']);
// A linked worktree (git worktree add) starts without the local-only files, so the main worktree's gate is used
// there. The gate itself always judges the worktree being committed.
const common = out(['rev-parse', '--path-format=absolute', '--git-common-dir']);
const roots = [top ? resolve(top) : process.cwd()];
if (common && basename(common) === '.git') roots.push(dirname(common));

let gate = null;
try {
  for (const root of roots) {
    for (const name of readdirSync(root)) {
      if (!name.startsWith('.') || !isLocalLayerDir(name)) continue;
      const candidate = join(root, name, 'hooks', 'gate-precommit.mjs');
      if (existsSync(candidate) && statSync(candidate).isFile()) {
        gate = candidate;
        break;
      }
    }
    if (gate) break;
  }
} catch (e) {
  fail(`cannot look for the local gate (${e.message}), so the commit is refused.`);
}
if (!gate) process.exit(0);

const r = spawnSync(process.execPath, [gate, ...process.argv.slice(2)], { stdio: 'inherit', env: process.env });
if (r.error || r.status === null) fail(`the local gate could not run (${r.error?.message || r.signal}), so the commit is refused.`);
process.exit(r.status);
