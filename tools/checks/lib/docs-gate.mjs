// Docs gate (config.docsSync). Generic content checks:
//   1. Every relative link and backticked repo path in the docs exists
//   2. Every referenced ADR number exists in docs/adr/
//   3. The variable names in .env.example match the variables the code reads
//   4. Optional stack-specific route check (docsSync.routeCheck.command)
// In "mine" mode (changed-files check) only problems in, or caused by, the given files are reported.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { PROJECT_DIR, matchesAny, listRepoFiles, runCommand, tail } from './common.mjs';

const read = (rel) => {
  try {
    return readFileSync(join(PROJECT_DIR, rel), 'utf8');
  } catch {
    return null;
  }
};
const exists = (rel) => existsSync(join(PROJECT_DIR, rel));
const posix = (p) => normalize(p).split('\\').join('/');

const DEFAULT_ENV_SOURCES = {
  node: {
    include: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts,vue,svelte}'],
    exclude: ['**/node_modules/**', '**/*.{test,spec}.*', '**/tests/**', '**/__tests__/**', '**/dist/**', 'tools/checks/**'],
    patterns: [
      'process\\.env\\.([A-Z_][A-Z0-9_]*)',
      'process\\.env\\[[\'"]([A-Z_][A-Z0-9_]*)[\'"]\\]',
      'import\\.meta\\.env\\.([A-Z_][A-Z0-9_]*)',
    ],
  },
  python: {
    include: ['**/*.py'],
    exclude: ['**/tests/**', '**/test_*.py', '**/*_test.py', '**/conftest.py', '**/.venv/**'],
    patterns: [
      'os\\.environ\\[[\'"]([A-Z_][A-Z0-9_]*)[\'"]\\]',
      'os\\.environ\\.get\\(\\s*[\'"]([A-Z_][A-Z0-9_]*)[\'"]',
      'os\\.getenv\\(\\s*[\'"]([A-Z_][A-Z0-9_]*)[\'"]',
    ],
  },
};

/** Lines of a markdown file outside fenced code blocks: [{ n, text }]. */
function proseLines(text) {
  const out = [];
  let fence = null;
  text.split('\n').forEach((line, i) => {
    const m = /^\s*(```|~~~)/.exec(line);
    if (m) {
      if (!fence) fence = m[1];
      else if (m[1] === fence) fence = null;
      return;
    }
    if (!fence) out.push({ n: i + 1, text: line });
  });
  return out;
}

function checkLinksAndPaths(docFiles, cfg) {
  const problems = [];
  const rootEntries = new Set(readdirSync(PROJECT_DIR));
  for (const doc of docFiles) {
    const text = read(doc);
    if (text == null) continue;
    const base = dirname(doc);
    for (const { n, text: line } of proseLines(text)) {
      if (line.includes('docs-gate:ignore')) continue;
      const noCode = line.replace(/`[^`]*`/g, '');
      const targets = [
        ...[...noCode.matchAll(/!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => m[1]),
        ...[...noCode.matchAll(/^\s*\[[^\]]+\]:\s*(\S+)/g)].map((m) => m[1]),
      ];
      for (let t of targets) {
        if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/|\{)/i.test(t)) continue;
        try {
          t = decodeURI(t.replace(/[#?].*$/, ''));
        } catch {
          problems.push({ doc, line: n, msg: `malformed link "${t}"` });
          continue;
        }
        if (!t) continue;
        const rel = posix(t.startsWith('/') ? t.slice(1) : join(base, t));
        if (matchesAny(rel, cfg.pathIgnore)) continue;
        if (!exists(rel)) problems.push({ doc, line: n, target: rel, msg: `broken link "${t}"` });
      }
      for (const m of line.matchAll(/`([^`\n]+)`/g)) {
        let p = m[1].trim();
        if (/[\s*?<>{}$|=@,;'"()[\]]/.test(p) || /^[a-z][a-z0-9+.-]*:\/\//i.test(p)) continue;
        p = p.replace(/^\.\//, '').replace(/:\d+(?:-\d+)?(?::\d+)?$/, '');
        if (!p.includes('/') || p.startsWith('/') || p.startsWith('~') || p.startsWith('../')) continue;
        const first = p.split('/')[0];
        if (!rootEntries.has(first)) continue; // not a repo path (e.g. npm/pnpm)
        if (matchesAny(p.replace(/\/$/, ''), cfg.pathIgnore)) continue;
        if (!exists(p)) problems.push({ doc, line: n, target: p.replace(/\/$/, ''), msg: `missing path \`${m[1]}\`` });
      }
    }
  }
  return problems;
}

function checkAdrs(docFiles, cfg) {
  const problems = [];
  const dir = cfg.adrDir;
  let adrFiles = [];
  try {
    adrFiles = readdirSync(join(PROJECT_DIR, dir));
  } catch {
    /* no ADR dir */
  }
  for (const doc of docFiles) {
    const text = read(doc);
    if (text == null) continue;
    for (const { n, text: line } of proseLines(text)) {
      if (line.includes('docs-gate:ignore')) continue;
      for (const m of line.matchAll(/\bADR[- ]?(\d{1,4})\b/gi)) {
        const num = parseInt(m[1], 10);
        const ok = adrFiles.some((f) => new RegExp(`^0*${num}(?:\\D|$)`).test(f));
        if (!ok) problems.push({ doc, line: n, msg: `${m[0]} referenced but no matching file in ${dir}/` });
      }
    }
  }
  return problems;
}

/** Variables read by code: Map name -> [files]. */
export function envVarsInCode(cfg, repoFiles) {
  const found = new Map();
  const sources = { ...DEFAULT_ENV_SOURCES };
  for (const [stack, over] of Object.entries(cfg.envSources || {})) {
    if (over === false) delete sources[stack];
    else sources[stack] = { ...(DEFAULT_ENV_SOURCES[stack] || {}), ...over };
  }
  for (const src of Object.values(sources)) {
    const rxs = (src.patterns || []).map((p) => new RegExp(p, 'g'));
    for (const f of repoFiles) {
      if (!matchesAny(f, src.include || []) || matchesAny(f, src.exclude || [])) continue;
      const text = read(f);
      if (text == null) continue;
      for (const rx of rxs)
        for (const m of text.matchAll(rx)) {
          if (!found.has(m[1])) found.set(m[1], []);
          if (!found.get(m[1]).includes(f)) found.get(m[1]).push(f);
        }
    }
  }
  return found;
}

/** Variables declared in .env.example: Map name -> { line, external } */
export function envVarsInExample(text) {
  const out = new Map();
  let prevExternal = false;
  (text || '').split('\n').forEach((line, i) => {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (m) out.set(m[1], { line: i + 1, external: prevExternal || line.includes('docs-gate:external') });
    prevExternal = /^\s*#.*docs-gate:external/.test(line);
  });
  return out;
}

function checkEnv(cfg, repoFiles, mine) {
  const problems = [];
  const exampleText = read(cfg.envExample);
  const code = envVarsInCode(cfg, repoFiles);
  const ignore = new Set(cfg.envIgnore || []);
  if (exampleText == null) {
    const names = [...code.keys()].filter((k) => !ignore.has(k));
    if (names.length && (!mine || names.some((k) => code.get(k).some((f) => mine.has(f)))))
      problems.push({ doc: cfg.envExample, msg: `${cfg.envExample} is missing but code reads ${names.join(', ')}` });
    return problems;
  }
  const example = envVarsInExample(exampleText);
  for (const [name, files] of code) {
    if (ignore.has(name) || example.has(name)) continue;
    if (mine && !files.some((f) => mine.has(f)) && !mine.has(cfg.envExample)) continue;
    problems.push({ doc: cfg.envExample, msg: `${name} is read in ${files[0]} but missing from ${cfg.envExample}` });
  }
  for (const [name, info] of example) {
    if (ignore.has(name) || info.external || code.has(name)) continue;
    if (mine && !mine.has(cfg.envExample)) continue;
    problems.push({
      doc: cfg.envExample,
      line: info.line,
      msg: `${name} is in ${cfg.envExample} but no code reads it (mark it "# docs-gate:external" if a framework reads it)`,
    });
  }
  return problems;
}

/**
 * @param {object} cfg  config.docsSync
 * @param {{ mine?: string[] }} opts  mine = only report problems related to these files
 * @returns {string[]} problem lines
 */
export function checkDocs(cfg, opts = {}) {
  const repoFiles = listRepoFiles();
  const mine = opts.mine ? new Set(opts.mine) : null;
  const docFiles = repoFiles.filter((f) => matchesAny(f, cfg.linkFiles || []) && /\.md$/i.test(f));
  const relevant = (p) => !mine || mine.has(p.doc) || (p.target && mine.has(p.target));
  const problems = [];
  if (cfg.checkLinks !== false) problems.push(...checkLinksAndPaths(docFiles, cfg).filter(relevant));
  problems.push(...checkAdrs(docFiles, cfg).filter(relevant));
  if (cfg.envCheck !== false) problems.push(...checkEnv(cfg, repoFiles, mine));
  const out = problems.map((p) => `  - ${p.doc}${p.line ? `:${p.line}` : ''}  ${p.msg}`);
  if (cfg.routeCheck?.command && (!mine || [...mine].some((f) => matchesAny(f, cfg.watch || [])))) {
    const r = runCommand(cfg.routeCheck.command, cfg.routeCheck.timeoutSec || 120);
    if (!r.ok) out.push(`  - route check failed (\`${cfg.routeCheck.command}\`)\n${tail(r.output, 30).replace(/^/gm, '    | ')}`);
  }
  return out;
}
