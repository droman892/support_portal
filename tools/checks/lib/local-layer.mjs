// Built-in blocked terms. Always on, whatever config.json says.
// Some tooling lives only in each developer's clone (a local-only layer, hidden through .git/info/exclude) and must
// never reach this repository: not as a path, file content, commit message, branch name or PR text. This module
// matches the words that layer is named after as substrings, in any case, without spelling them out: each entry is
// the SHA-256 of the lowercase word, plus its length and the sum of its character codes as a cheap pre-filter.
// A short word can be recovered from its digest by brute force. This keeps the list out of plain sight only.
import { createHash } from 'node:crypto';

const BUILTIN = [
  { len: 6, sum: 622, sha256: 'c857d09db23e6822e3600bc06ad8d58f92ed62bc8efd81c753f77048662cb97d' },
  { len: 9, sum: 968, sha256: 'c70eca6b0f88f44d81a41311647e50fda1ac454ec04ffd442b0eb4743a993131' },
];

const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const norm = (text) => String(text ?? '').normalize('NFKC').toLowerCase();

/** [start, end) ranges of built-in terms in norm(text). */
function ranges(s) {
  const out = [];
  for (const t of BUILTIN) {
    if (s.length < t.len) continue;
    let sum = 0;
    for (let i = 0; i < t.len; i++) sum += s.charCodeAt(i);
    for (let i = 0; ; i++) {
      if (sum === t.sum && sha(s.slice(i, i + t.len)) === t.sha256) out.push([i, i + t.len]);
      if (i + t.len >= s.length) break;
      sum += s.charCodeAt(i + t.len) - s.charCodeAt(i);
    }
  }
  return out;
}

/** True when the text contains a built-in term (substring, any case). */
export const hasBuiltinTerm = (text) => ranges(norm(text)).length > 0;

/** 1-based line numbers of `text` that contain a built-in term. */
export function builtinTermLines(text) {
  const hits = [];
  String(text ?? '')
    .split('\n')
    .forEach((line, i) => {
      if (hasBuiltinTerm(line)) hits.push(i + 1);
    });
  return hits;
}

/** Replace each built-in term with *** so a location (path, ref name) can be shown safely. */
export function redactBuiltin(text) {
  const original = String(text ?? '').normalize('NFKC');
  const s = original.toLowerCase();
  const found = ranges(s);
  if (!found.length) return original;
  if (s.length !== original.length) return '***'; // case mapping changed the length, so offsets would not line up
  found.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of found) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  let out = original;
  for (const [a, b] of merged.reverse()) out = out.slice(0, a) + '***' + out.slice(b);
  return out;
}

/** True when a top-level folder name (with or without a leading dot) is exactly the local-only layer's folder. */
export function isLocalLayerDir(name) {
  const n = norm(name).replace(/^\./, '');
  return n.length === BUILTIN[0].len && sha(n) === BUILTIN[0].sha256;
}
