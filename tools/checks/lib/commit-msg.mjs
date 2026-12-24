// Commit message rules shared by check-commit-msg.mjs (git hook, CI) and guard-commit.mjs (inline -m text).
import { loadGateConfig } from './common.mjs';
import { findTermLines, termsEnabled, redactTerms } from './terms.mjs';

const TYPES = 'feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert';
const CONVENTIONAL = new RegExp(`^(?:${TYPES})(?:\\([\\w./-]+\\))?!?: .{1,100}$`);

/** Drop comment lines and everything below a scissors line, like git does. */
export function cleanMessage(raw) {
  const out = [];
  for (const line of String(raw).replace(/\r\n/g, '\n').split('\n')) {
    if (/^# -+ >8 -+/.test(line)) break;
    if (line.startsWith('#')) continue;
    out.push(line);
  }
  return out.join('\n').trim();
}

// Rules come from the committed config (loadGateConfig) so a working-tree edit cannot switch them off.
export function problemsFor(msg, config = loadGateConfig()) {
  const problems = [];
  const subject = msg.split('\n')[0]?.trim() || '';
  if (!subject) problems.push('empty commit message');
  if (
    config.commitMsg.conventional &&
    subject &&
    !/^(Merge|Revert|fixup!|squash!|amend!)/.test(subject) &&
    !CONVENTIONAL.test(subject)
  ) {
    problems.push(
      `subject must follow Conventional Commits: <type>(optional-scope): <summary>\n` +
        `    types: ${TYPES.split('|').join(', ')}\n` +
        `    e.g.   feat(auth): add Google OAuth login\n` +
        `    got:   "${redactTerms(subject, config.blockedTerms)}"`,
    );
  }
  if (config.project.team === 'solo' && !config.project.toolAttribution) {
    const blocked = new Set((config.commitMsg.blockedTrailers || []).map((t) => t.toLowerCase()));
    msg.split('\n').forEach((line, i) => {
      const m = /^\s*([A-Za-z][A-Za-z0-9-]*)\s*:/.exec(line);
      if (m && blocked.has(m[1].toLowerCase()))
        problems.push(`line ${i + 1}: "${m[1]}:" trailer is not allowed (solo project, no attribution trailers)`);
    });
  }
  if (termsEnabled(config.blockedTerms))
    for (const n of findTermLines(msg, config.blockedTerms)) problems.push(`line ${n}: contains a blocked term`);
  return problems;
}
