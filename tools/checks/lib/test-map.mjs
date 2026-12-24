// Changed-file test selection (config.testMap). For each stack, maps changed source files to test files.
// Returns { full: true } when the full suite must run, or { full: false, tests: [...] }.
import { matchesAny, globToRegex, isShellSafePath } from './common.mjs';

function fill(pattern, file) {
  const slash = file.lastIndexOf('/');
  const dir = slash === -1 ? '' : file.slice(0, slash);
  const name = file.slice(slash + 1);
  const dot = name.indexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  return pattern.replaceAll('{stem}', stem).replaceAll('{dir}', dir).replaceAll('{name}', name);
}

/**
 * @param {string} stack       "node" | "python" | any key of testMap
 * @param {string[]} changed   changed files relevant to this gate step (already filtered by its paths)
 * @param {string[]} repoFiles existing tracked + untracked files (deleted files excluded)
 * @param {object} testMap     config.testMap
 * @param {string[]} [allChanged] every changed file, for the shared-path check (shared paths such as package.json
 *                               force the full suite even when they are outside this step's `paths`)
 */
export function selectTests(stack, changed, repoFiles, testMap, allChanged = changed) {
  const cfg = testMap?.[stack];
  if (!cfg?.rules?.length) return { full: true, reason: `no testMap rules for ${stack}` };
  const shared = [...(testMap.shared || []), ...(cfg.shared || [])];
  const sharedHit = [...new Set([...changed, ...allChanged])].find((f) => matchesAny(f, shared));
  if (sharedHit) return { full: true, reason: `shared path changed (${sharedHit})` };
  const testGlobs = cfg.testFiles || [];
  const tests = new Set();
  for (const f of changed) {
    if (testGlobs.length && matchesAny(f, testGlobs)) {
      if (repoFiles.includes(f)) tests.add(f); // a deleted test file has nothing to run
      continue;
    }
    const rule = cfg.rules.find((r) => matchesAny(f, [].concat(r.source)));
    if (!rule) return { full: true, reason: `no test mapping for ${f}` };
    const rx = [].concat(rule.tests).map((t) => globToRegex(fill(t, f)));
    const found = repoFiles.filter((rf) => rx.some((r) => r.test(rf)));
    if (!found.length) return { full: true, reason: `no tests found for ${f}` };
    found.forEach((t) => tests.add(t));
  }
  return tests.size ? { full: false, tests: [...tests].sort() } : { full: true, reason: 'nothing mapped' };
}

/**
 * File arguments for a shell command line. Returns null when any name has characters outside [A-Za-z0-9._/@+-]
 * (R7), so the caller falls back to the full command instead of risking shell injection through a file name.
 */
export const quoteArgs = (files) => (files.every(isShellSafePath) ? files.join(' ') : null);
