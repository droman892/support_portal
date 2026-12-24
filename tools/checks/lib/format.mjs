// Formatter rule lookup shared by format-on-edit (PostToolUse) and format-staged (pre-commit).
import { extname } from 'node:path';
import { loadConfig, runCommand, matchesAny, isShellSafePath, toRel } from './common.mjs';

/** The config.format rule for a file, or null. */
export function formatRuleFor(file, config = loadConfig()) {
  const ext = extname(file).toLowerCase();
  const rule = (config.format || []).find((r) =>
    (r.extensions || []).map((e) => e.toLowerCase()).includes(ext),
  );
  if (!rule || matchesAny(file, rule.ignore || [])) return null;
  return rule;
}

/** Run every formatter command of the rule on the file. Returns the failed results. */
export function formatFile(file, rule) {
  const failed = [];
  // The file name goes on a shell command line, so only shell-safe names are formatted (R7).
  // Absolute paths are made project-relative first (Windows drive letters and backslashes are not shell-safe).
  const rel = toRel(file);
  if (!isShellSafePath(rel) || rel.startsWith('../')) return failed;
  for (const command of [].concat(rule.command)) {
    const r = runCommand(`${command} ${rel}`, rule.timeoutSec || 60);
    if (!r.ok) failed.push({ command, ...r });
  }
  return failed;
}
