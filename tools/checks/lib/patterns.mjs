// Detection patterns shared by the pre-commit secret scan and the local session checks.
// Lines containing an allow marker are skipped: `allow-secret`, `gitleaks:allow`, `allow-debug`.

export const SECRET_PATTERNS = [
  {
    name: 'Private key',
    rx: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----/,
  },
  { name: 'AWS access key ID', rx: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'GitHub token', rx: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/ },
  { name: 'Slack token', rx: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { name: 'Stripe live key', rx: /\b(?:sk|rk)_live_[A-Za-z0-9]{20,}/ },
  { name: 'Google API key', rx: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'AI provider API key', rx: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: 'OpenAI API key', rx: /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}/ },
  { name: 'Azure storage key', rx: /AccountKey=[A-Za-z0-9+/=]{60,}/ },
  {
    name: 'Connection string with password',
    rx: /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqps?):\/\/[^:\s/@]+:[^@\s]{3,}@[^\s'"]+/i,
  },
  {
    name: 'Hardcoded credential',
    rx: /\b(?:api[_-]?key|apikey|secret(?:[_-]?key)?|access[_-]?token|auth[_-]?token|client[_-]?secret|passw(?:or)?d|pwd)\b["']?\s*[:=]\s*["'][^"'\s]{12,}["']/i,
  },
];

// Values that are obviously placeholders, not real secrets.
const PLACEHOLDER =
  /(example|placeholder|changeme|change-me|dummy|sample|fake|your[_-]|<[^>]+>|\$\{|xxxx|\*\*\*\*|localhost|127\.0\.0\.1|process\.env|os\.environ|getenv|test[_-]?key|sk_test_)/i;

const ALLOW_SECRET = /(allow-secret|gitleaks:allow)/;

export const DEFAULT_SECRET_SCAN_IGNORE = [
  '**/*.example',
  '**/*.sample',
  '**/*.template',
  '**/.env.example',
  '**/package-lock.json',
  '**/yarn.lock',
  '**/pnpm-lock.yaml',
  '**/poetry.lock',
  '**/uv.lock',
  'tools/checks/**',
];

export function findSecrets(addedLines, isIgnored) {
  const hits = [];
  for (const l of addedLines) {
    if (isIgnored(l.file) || ALLOW_SECRET.test(l.text)) continue;
    for (const p of SECRET_PATTERNS) {
      const m = p.rx.exec(l.text);
      if (m && !PLACEHOLDER.test(m[0])) {
        hits.push({ ...l, kind: p.name });
        break;
      }
    }
  }
  return hits;
}

const JS_EXT = /\.(?:[cm]?[jt]sx?|vue|svelte)$/i;
const PY_EXT = /\.py$/i;
const ALLOW_DEBUG = /allow-debug/;

const JS_DEBUG = [
  { name: 'console.log/debug/trace', rx: /\bconsole\.(?:log|debug|trace)\s*\(/ },
  { name: 'debugger statement', rx: /^\s*debugger\s*;?\s*$/ },
  { name: 'focused test (.only)', rx: /\b(?:it|test|describe|context)\.only\s*\(/ },
  { name: 'focused test (fit/fdescribe)', rx: /^\s*f(?:it|describe)\s*\(/ },
];
const PY_DEBUG = [
  { name: 'breakpoint()', rx: /^\s*breakpoint\(\)/ },
  { name: 'pdb/ipdb', rx: /\b(?:import\s+i?pdb|i?pdb\.set_trace\s*\()/ },
  { name: 'focused test (pytest -k in code)', rx: /@pytest\.mark\.only\b/ },
];

export const DEFAULT_DEBUG_SCAN_IGNORE = [
  '**/scripts/**',
  '**/bin/**',
  '**/cli/**',
  '**/*.config.{js,cjs,mjs,ts}',
  'tools/checks/**',
];

export function findDebugLeftovers(addedLines, isIgnored) {
  const hits = [];
  for (const l of addedLines) {
    if (isIgnored(l.file) || ALLOW_DEBUG.test(l.text)) continue;
    const rules = JS_EXT.test(l.file) ? JS_DEBUG : PY_EXT.test(l.file) ? PY_DEBUG : null;
    if (!rules) continue;
    for (const r of rules) {
      if (r.rx.test(l.text)) {
        hits.push({ ...l, kind: r.name });
        break;
      }
    }
  }
  return hits;
}

/** Redact the middle of a line so secrets aren't echoed back in output. */
export function redact(text) {
  const t = text.trim();
  if (t.length <= 12) return '[redacted]';
  return `${t.slice(0, 6)}…[redacted]…${t.slice(-4)}`;
}
