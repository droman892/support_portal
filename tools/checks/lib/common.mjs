// Shared helpers for the project checks (git hooks, CI, gate runner). Node.js >= 18, no dependencies.
// Works on Windows, macOS, Linux and CI.
import { readFileSync, existsSync } from 'node:fs';
import { join, relative, isAbsolute, resolve, sep, basename, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

export const PROJECT_DIR = resolve(process.env.CHECKS_PROJECT_DIR || process.cwd());
/** The folder holding the checks and their config.json (tools/checks). */
export const CHECKS_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
export const CONFIG_FILE = join(CHECKS_DIR, 'config.json');

const DEFAULT_CONFIG = {
  project: { team: 'solo', toolAttribution: false },
  gates: {},
  format: [],
  secretScanIgnore: [],
  debugScanIgnore: [],
  debugScan: true,
  secretScan: true,
  commitMsg: {
    conventional: false,
    blockedTrailers: [
      'co-authored-by',
      'generated-by',
      'generated-with',
      'assisted-by',
      'created-with',
      'made-with',
      'written-by',
    ],
  },
  blockedTerms: { digests: [], maxWords: 3 },
  services: [],
  docsSync: {
    enabled: false,
    watch: [],
    docs: [],
    checkLinks: true,
    linkFiles: ['README.md', 'docs/**/*.md'],
    pathIgnore: [],
    adrDir: 'docs/adr',
    envExample: '.env.example',
    envCheck: true,
    envSources: {},
    envIgnore: ['NODE_ENV', 'CI', 'PATH', 'HOME', 'PWD', 'TZ'],
    routeCheck: null,
  },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
export function merge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = isObj(v) && isObj(base[k]) ? merge(base[k], v) : v;
  return out;
}

let _config;
let _gateConfig;
let extraDefaults = {};
/** Defaults for settings that only an optional local layer uses. Called by that layer before any config is read. */
export function addDefaults(defaults) {
  extraDefaults = merge(extraDefaults, defaults);
  _config = _gateConfig = undefined;
}
const defaults = () => merge(DEFAULT_CONFIG, extraDefaults);

function readJson(file) {
  if (!file || !existsSync(file)) return {};
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    process.stderr.write(`[checks] Could not parse ${file}: ${e.message}\n`);
    return {};
  }
}

/**
 * Defaults, then the committed config.json, then an optional local overlay (CHECKS_LOCAL_CONFIG, a file that is
 * never committed). CI and a fresh clone have no overlay.
 */
export function loadConfig() {
  if (_config) return _config;
  _config = merge(merge(defaults(), readJson(CONFIG_FILE)), readJson(process.env.CHECKS_LOCAL_CONFIG));
  return _config;
}

/**
 * Keys that decide whether a commit may happen. loadGateConfig() takes them from the committed config.json at HEAD,
 * so a working-tree edit cannot weaken the checks. Such an edit takes effect only after it is committed.
 */
export const GATE_KEYS = [
  'project',
  'commitMsg',
  'blockedTerms',
  'gates',
  'secretScan',
  'debugScan',
  'secretScanIgnore',
  'debugScanIgnore',
];

/** Config for gate decisions: GATE_KEYS from HEAD's config.json when it exists and parses, the rest from loadConfig(). */
export function loadGateConfig() {
  if (_gateConfig) return _gateConfig;
  const working = loadConfig();
  const rel = toRel(CONFIG_FILE);
  const raw = git(['show', `HEAD:./${rel}`]);
  let head = null;
  if (raw !== null) {
    try {
      head = JSON.parse(raw);
    } catch {
      process.stderr.write(`[checks] HEAD:${rel} does not parse, using defaults for gate settings.\n`);
      head = {};
    }
  }
  if (!head) {
    _gateConfig = { ...working, gateConfigSource: 'working-tree' };
    return _gateConfig;
  }
  const fromHead = merge(defaults(), head);
  _gateConfig = { ...working, gateConfigSource: 'HEAD' };
  for (const k of GATE_KEYS) _gateConfig[k] = fromHead[k];
  return _gateConfig;
}

/** Convert a glob (supports **, *, ?, {a,b}) to a RegExp. Case-insensitive (Windows-friendly). */
export function globToRegex(glob) {
  let re = '';
  let braceDepth = 0;
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') {
          i++;
          re += '(?:.*/)?';
        } else re += '.*';
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if (c === '{') {
      braceDepth++;
      re += '(?:';
    } else if (c === '}' && braceDepth > 0) {
      braceDepth--;
      re += ')';
    } else if (c === ',' && braceDepth > 0) re += '|';
    else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$', 'i');
}

const slash = (p) => p.split(sep).join('/').replace(/\\/g, '/');

/** Path relative to the project, forward slashes. Paths outside the project start with "../". */
export function toRel(p) {
  const abs = isAbsolute(p) ? p : resolve(PROJECT_DIR, p);
  return slash(relative(PROJECT_DIR, abs));
}

function expandHome(p) {
  return p.startsWith('~/') ? slash(join(homedir(), p.slice(2))) : p;
}

/** True if path matches any glob. Globs without "/" also match the basename anywhere. */
export function matchesAny(p, globs) {
  if (!p || !globs?.length) return false;
  const abs = slash(isAbsolute(p) ? p : resolve(PROJECT_DIR, p));
  const rel = toRel(p);
  const base = basename(abs);
  return globs.some((g) => {
    const gg = expandHome(g);
    const rx = globToRegex(gg);
    if (rx.test(rel) || rx.test(abs)) return true;
    if (!gg.includes('/')) return rx.test(base);
    return false;
  });
}

export function git(args, opts = {}) {
  const r = spawnSync('git', args, {
    cwd: opts.cwd || PROJECT_DIR,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: opts.env ? { ...process.env, ...opts.env } : process.env,
    input: opts.input,
  });
  return r.status === 0 ? r.stdout : null;
}

export function untrackedFiles() {
  const out = git(['ls-files', '--others', '--exclude-standard', '-z']) || '';
  return out.split('\0').filter(Boolean);
}

/** Parse unified diff (-U0) text into added lines. */
export function parseAddedLines(diffText) {
  const added = [];
  let file = null;
  let lineNo = 0;
  for (const line of diffText.split('\n')) {
    if (line.startsWith('+++ ')) {
      const p = line.slice(4).trim();
      file = p === '/dev/null' ? null : p.replace(/^b\//, '');
    } else if (line.startsWith('@@')) {
      const m = /\+(\d+)/.exec(line);
      lineNo = m ? parseInt(m[1], 10) : 0;
    } else if (line.startsWith('+') && file) {
      added.push({ file, line: lineNo, text: line.slice(1) });
      lineNo++;
    }
  }
  return added;
}

/** True when a file name is safe to pass on a shell command line. */
export const isShellSafePath = (f) => /^[A-Za-z0-9._/@+-]+$/.test(f) && !f.startsWith('-');

/** Tracked plus untracked (not ignored) files. Relative, forward slashes. */
export function listRepoFiles() {
  const tracked = (git(['ls-files', '-z']) || '').split('\0').filter(Boolean);
  return [...new Set([...tracked, ...untrackedFiles()])];
}

export function runCommand(command, timeoutSec = 300) {
  const r = spawnSync(command, {
    cwd: PROJECT_DIR,
    shell: true,
    encoding: 'utf8',
    timeout: timeoutSec * 1000,
    maxBuffer: 64 * 1024 * 1024,
    input: '',
    env: {
      ...process.env,
      CI: process.env.CI || 'true',
      NO_COLOR: '1',
      FORCE_COLOR: undefined,
      PY_COLORS: '0',
    },
  });
  // Strip ANSI colour codes so the output is clean text.
  const output = `${r.stdout || ''}${r.stderr || ''}`.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');
  return { ok: r.status === 0, status: r.status, timedOut: r.error?.code === 'ETIMEDOUT', output };
}

export function tail(text, n = 40) {
  const lines = text.trimEnd().split('\n');
  return lines.slice(-n).join('\n');
}
