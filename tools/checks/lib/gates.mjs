// Gate runner. Each gate (lint, typecheck, test, ...) is defined once in config.json "gates"
// and run by lefthook (gate.mjs), CI (gate.mjs --ci) and any local tooling that imports this module.
//
// Step fields:
//   command          full-project command (lefthook, full runs, changed-files fallback)
//   ciCommand        used with --ci instead of command (e.g. tests with coverage)
//   changedCommand   changed-files mode only, {files} = changed files matching paths (e.g. eslint {files})
//   selectedCommand  changed-files mode only, {tests} = tests selected by testMap for the changed files
//   stack, paths, timeoutSec, tailLines, builtin ("docs")
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig, runCommand, tail, matchesAny, listRepoFiles, PROJECT_DIR } from './common.mjs';

const exists = (f) => existsSync(join(PROJECT_DIR, f));
import { selectTests, quoteArgs } from './test-map.mjs';
import { checkDocs } from './docs-gate.mjs';

export function gateSteps(config, name, stack) {
  const steps = config.gates?.[name];
  if (!steps) return null;
  return [].concat(steps).filter((s) => s && s.enabled !== false && (!stack || !s.stack || s.stack === stack));
}

/** Legacy config ("checks") as Stop-hook steps. */
export function legacySteps(config) {
  return (config.checks || []).filter((c) => c.enabled !== false).map((c) => ({ ...c, gate: c.name }));
}

/**
 * Run one gate.
 * @param {string} name
 * @param {object} opts { stack, mode: 'full' | 'ci' | 'changed', changed: string[], config? (defaults to loadConfig()) }
 * @returns {{ name, results: Array<{ label, command, ok, skipped?, output, status, timedOut, note? }> } | null}
 */
export function runGate(name, opts = {}) {
  const config = opts.config || loadConfig();
  const steps = opts.steps || gateSteps(config, name, opts.stack);
  if (!steps) return null;
  const results = [];
  let repoFiles = null;
  for (const step of steps) {
    const label = `${name}${step.stack ? ` (${step.stack})` : ''}`;
    let relevant = opts.changed;
    if (opts.mode === 'changed') {
      relevant = (opts.changed || []).filter((f) => !step.paths?.length || matchesAny(f, step.paths));
      if (step.paths?.length && !relevant.length) {
        results.push({ label, skipped: true, ok: true, output: '', note: 'no matching changes' });
        continue;
      }
    }
    if (step.builtin === 'docs') {
      if (!config.docsSync.enabled) {
        results.push({ label, skipped: true, ok: true, output: '', note: 'docsSync disabled' });
        continue;
      }
      const lines = checkDocs(config.docsSync, opts.mode === 'changed' ? { mine: opts.changed } : {});
      results.push({ label, command: '(built-in docs gate)', ok: !lines.length, output: lines.join('\n') });
      continue;
    }
    let command = opts.mode === 'ci' ? step.ciCommand || step.command : step.command;
    let note;
    let scoped = false;
    if (opts.mode === 'changed') {
      // Deleted files still trigger the step, but are never passed as arguments (R4).
      const present = relevant.filter(exists);
      if (step.selectedCommand) {
        repoFiles ??= listRepoFiles().filter(exists);
        const sel = selectTests(step.stack || 'default', relevant, repoFiles, config.testMap, opts.changed || []);
        const args = sel.full ? null : quoteArgs(sel.tests);
        if (!sel.full && args) {
          command = step.selectedCommand.replaceAll('{tests}', args);
          note = `selected ${sel.tests.length} test file(s)`;
          scoped = true;
        } else note = sel.full ? `full suite: ${sel.reason}` : 'full suite: a test file name is not shell-safe';
      } else if (step.changedCommand && present.length) {
        const args = quoteArgs(present);
        if (args) {
          command = step.changedCommand.replaceAll('{files}', args);
          scoped = true;
        } else note = 'whole project: a file name is not shell-safe';
      }
    }
    if (!command) continue;
    const r = runCommand(command, step.timeoutSec || 300);
    results.push({
      label,
      command,
      note,
      scoped,
      ...r,
      output: opts.mode === 'ci' ? r.output : tail(r.output, step.tailLines || 40),
    });
  }
  return { name, results };
}

export function formatFailures(gateResults) {
  const out = [];
  for (const g of gateResults)
    for (const r of g.results)
      if (!r.ok)
        out.push(
          `CHECK FAILED: ${r.label}  (\`${r.command}\`${r.timedOut ? ', timed out' : r.status != null ? `, exit ${r.status}` : ''})\n` +
            (r.output || '(no output)').replace(/^/gm, '  | '),
        );
  return out;
}
