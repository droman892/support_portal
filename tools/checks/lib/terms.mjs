// Blocked-terms matching. Terms are stored only as SHA-256 digests of their normalized form,
// so the config does not reveal the list. Text is split into words, and every run of 1..maxWords
// words is hashed and compared. Short terms can be recovered from a digest by brute force, so this
// keeps the list from casual reading only.
// The built-in terms (local-layer.mjs) are always checked as well, as substrings, even with no digests configured.
import { createHash } from 'node:crypto';
import { builtinTermLines, redactBuiltin } from './local-layer.mjs';

const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');

/** Words of a text: NFKC, lowercase, split on anything that is not a letter or digit. */
export function words(text) {
  return String(text || '')
    .normalize('NFKC')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Same, but also splitting camelCase / PascalCase ("AcmeCorp" -> acme corp). */
function camelWords(text) {
  return words(
    String(text || '')
      .replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, '$1 $2')
      .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2'),
  );
}

/** Digest of a term as stored in config (blockedTerms.digests). */
export function termDigest(term) {
  return sha(words(term).join(' '));
}

/** Returns the 1-based line numbers of `text` that contain a blocked term (configured or built-in). */
export function findTermLines(text, cfg) {
  const builtin = builtinTermLines(text);
  const configured = configuredTermLines(text, cfg);
  return [...new Set([...builtin, ...configured])].sort((a, b) => a - b);
}

function configuredTermLines(text, cfg) {
  const digests = new Set((cfg?.digests || []).map((d) => String(d).toLowerCase()));
  if (!digests.size) return [];
  const maxWords = Math.max(1, cfg?.maxWords || 3);
  const hits = [];
  String(text || '')
    .split('\n')
    .forEach((line, idx) => {
      for (const ws of [words(line), camelWords(line)]) {
        let found = false;
        for (let i = 0; i < ws.length && !found; i++) {
          for (let n = 1; n <= maxWords && i + n <= ws.length; n++) {
            if (digests.has(sha(ws.slice(i, i + n).join(' ')))) {
              found = true;
              break;
            }
          }
        }
        if (found) {
          hits.push(idx + 1);
          break;
        }
      }
    });
  return hits;
}

/** Always true: the built-in terms are checked even when no digests are configured. */
export const termsEnabled = () => true;

/** Word tokens with offsets. camel=true also splits inside words at case changes. */
function spans(text, camel) {
  const out = [];
  const s = String(text || '').normalize('NFKC');
  for (const m of s.matchAll(/[\p{L}\p{N}]+/gu)) {
    if (!camel) {
      out.push({ w: m[0].toLowerCase(), a: m.index, b: m.index + m[0].length });
      continue;
    }
    const parts = m[0].match(/\p{Lu}+(?=\p{Lu}\p{Ll})|\p{Lu}?\p{Ll}+|\p{Lu}+|\p{N}+|[\p{L}\p{N}]/gu) || [m[0]];
    let off = m.index;
    for (const p of parts) {
      const at = s.indexOf(p, off);
      out.push({ w: p.toLowerCase(), a: at, b: at + p.length });
      off = at + p.length;
    }
  }
  return { s, out };
}

/** Replace every blocked term in the text with *** so a location (file path, ref name) can be shown safely. */
export function redactTerms(text, cfg) {
  text = redactBuiltin(text);
  const digests = new Set((cfg?.digests || []).map((d) => String(d).toLowerCase()));
  if (!digests.size) return String(text);
  const maxWords = Math.max(1, cfg?.maxWords || 3);
  let s = String(text || '').normalize('NFKC');
  const ranges = [];
  for (const camel of [false, true]) {
    const { out } = spans(s, camel);
    for (let i = 0; i < out.length; i++)
      for (let n = 1; n <= maxWords && i + n <= out.length; n++)
        if (digests.has(sha(out.slice(i, i + n).map((t) => t.w).join(' '))))
          ranges.push([out[i].a, out[i + n - 1].b]);
  }
  ranges.sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  for (const [a, b] of merged.reverse()) s = s.slice(0, a) + '***' + s.slice(b);
  return s;
}
