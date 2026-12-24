#!/usr/bin/env node
// Blocked-terms gate: config.blockedTerms plus the built-in terms (lib/local-layer.mjs). Terms are stored only as
// SHA-256 digests (see hash-term.mjs). The built-in terms also refuse any path of the local-only layer, which is
// never committed, and any path under the top-level internal/ folder (private notes). Reports where a term was found, never the term itself. Exit 1 on a hit.
//
//   --staged             staged added lines, staged file paths, author/committer identity, branch (pre-commit)
//   --message-file F     a commit message file (commit-msg)
//   --identity           author and committer name/email
//   --branch             current branch name
//   --refs               pre-push: reads "local_ref local_sha remote_ref remote_sha" lines on stdin,
//                        checks ref names (branches, tags) and the messages and identities of pushed commits
//   --range A..B         CI: commit messages, identities, added lines and paths in the range
//   --tree REV           CI: every path in that commit (catches a local-only path added by an earlier commit)
//   --env NAME           the value of an environment variable (repeatable, e.g. PR_TITLE, PR_BODY)
//   --text S | --stdin   arbitrary text
import { readFileSync } from 'node:fs';
import { loadGateConfig, git, parseAddedLines } from './lib/common.mjs';
import { findTermLines, redactTerms } from './lib/terms.mjs';

// The term list comes from the committed config (loadGateConfig) so a working-tree edit cannot empty it.
const config = loadGateConfig();
const cfg = config.blockedTerms;

const args = process.argv.slice(2);
const hits = [];
const check = (where, text) => {
  for (const line of findTermLines(text, cfg)) hits.push(`${where}${line > 1 || String(text).includes('\n') ? `:${line}` : ''}`);
};
const ZERO = /^0+$/;

function identity() {
  for (const v of ['GIT_AUTHOR_IDENT', 'GIT_COMMITTER_IDENT']) {
    const id = (git(['var', v]) || '').replace(/\s+\d+\s+[+-]\d{4}\s*$/, '').trim();
    if (id) check(v === 'GIT_AUTHOR_IDENT' ? 'author identity' : 'committer identity', id);
  }
}
function branch() {
  const b = (git(['rev-parse', '--abbrev-ref', 'HEAD']) || git(['symbolic-ref', '--short', 'HEAD']) || '').trim();
  if (b && b !== 'HEAD') check('branch name', b);
}
function addedLinesBy(diffText, where) {
  for (const l of parseAddedLines(diffText))
    if (findTermLines(l.text, cfg).length) hits.push(`${where} ${redactTerms(l.file, cfg)}:${l.line}`);
}
const isPrivate = (p) => /^internal\//i.test(p);
function paths(list, where) {
  for (const p of list.split('\0').filter(Boolean))
    if (isPrivate(p) || findTermLines(p, cfg).length) hits.push(`${where} ${redactTerms(p, cfg)}`);
}
function commits(revArgs) {
  const out = git(['log', '--format=%H%x00%an <%ae>%x00%cn <%ce>%x00%B%x1e', ...revArgs]) || '';
  for (const rec of out.split('\x1e')) {
    const [sha, author, committer, ...body] = rec.replace(/^\n/, '').split('\0');
    if (!sha) continue;
    const short = sha.slice(0, 8);
    check(`commit ${short} message`, body.join('\0').trimEnd());
    check(`commit ${short} author`, author);
    check(`commit ${short} committer`, committer);
  }
}
const readStdin = () => {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
};

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--staged') {
    addedLinesBy(git(['diff', '--cached', '-U0', '--no-color', '--no-ext-diff']) || '', 'staged');
    paths(git(['diff', '--cached', '--name-only', '--diff-filter=d', '-z']) || '', 'staged path');
    identity();
    branch();
  } else if (a === '--message-file') {
    const f = args[++i];
    let text = '';
    try {
      text = readFileSync(f, 'utf8');
    } catch {
      console.error(`✖ check-terms: cannot read ${f}`);
      process.exit(1);
    }
    check('commit message', text);
  } else if (a === '--identity') identity();
  else if (a === '--branch') branch();
  else if (a === '--refs') {
    for (const line of readStdin().split('\n')) {
      const [localRef, localSha, remoteRef, remoteSha] = line.trim().split(/\s+/);
      if (!localRef) continue;
      check('ref name', localRef.replace(/^refs\/(heads|tags)\//, ''));
      if (remoteRef) check('remote ref name', remoteRef.replace(/^refs\/(heads|tags)\//, ''));
      if (!localSha || ZERO.test(localSha)) continue; // deletion
      const base = remoteSha && !ZERO.test(remoteSha) ? [`^${remoteSha}`] : ['--not', '--remotes'];
      commits([localSha, ...base]);
    }
  } else if (a === '--range') {
    const r = args[++i] || '';
    let [from, to] = r.includes('..') ? r.split(/\.\.\.?/) : ['', r];
    to ||= 'HEAD';
    const validFrom = from && !ZERO.test(from) && git(['rev-parse', '--verify', '-q', `${from}^{commit}`]) !== null;
    const rev = validFrom ? [`${from}..${to}`] : ['-1', to];
    commits(rev);
    const diffBase = validFrom ? from : git(['rev-parse', '-q', '--verify', `${to}^`])?.trim();
    const diffArgs = diffBase ? [diffBase, to] : ['4b825dc642cb6eb9a060e54bf8d69288fbee4904', to];
    addedLinesBy(git(['diff', '-U0', '--no-color', '--no-ext-diff', ...diffArgs]) || '', 'diff');
    paths(git(['diff', '--name-only', '--diff-filter=d', '-z', ...diffArgs]) || '', 'path');
  } else if (a === '--tree') {
    const rev = args[++i] || 'HEAD';
    const list = git(['ls-tree', '-r', '-z', '--name-only', '--full-tree', rev]);
    if (list === null) {
      console.error(`✖ check-terms: cannot list the tree of ${rev}`);
      process.exit(1);
    }
    paths(list, 'committed path');
  } else if (a === '--env') {
    const n = args[++i];
    check(`$${n}`, process.env[n] || '');
  } else if (a === '--text') check('text', args[++i] || '');
  else if (a === '--stdin') check('stdin', readStdin());
  else {
    console.error(`✖ check-terms: unknown option ${a}`);
    process.exit(2);
  }
}

if (hits.length) {
  console.error('\n✖ Blocked term or local-only path found (see blockedTerms in tools/checks/config.json):');
  for (const h of [...new Set(hits)]) console.error(`  - ${h}`);
  console.error(
    '\nRemove or reword it. Files of the local-only layer stay out of git (they are listed in .git/info/exclude), and so does the internal/ folder.\n' +
      'The terms are stored as digests, so they are not shown here.\n',
  );
  process.exit(1);
}
process.exit(0);
