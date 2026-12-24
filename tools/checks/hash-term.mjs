#!/usr/bin/env node
// Hash a term for config.json blockedTerms.digests.
//   node tools/checks/hash-term.mjs            (prompts, keeps the term out of shell history)
//   node tools/checks/hash-term.mjs "term"     (term on the command line)
//   add --add to write the digest into tools/checks/config.json
// Run it yourself in a terminal. A term typed into a chat or a logged session ends up in that log.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { CONFIG_FILE } from './lib/common.mjs';
import { termDigest, words } from './lib/terms.mjs';

const args = process.argv.slice(2);
const add = args.includes('--add');
let term = args.filter((a) => a !== '--add').join(' ');

if (!term) {
  if (process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stderr });
    term = await new Promise((res) => rl.question('Term to block: ', (a) => (rl.close(), res(a))));
  } else term = readFileSync(0, 'utf8');
}
if (!words(term).length) {
  console.error('✖ No letters or digits in the term.');
  process.exit(2);
}
const digest = termDigest(term);
const n = words(term).length;
console.log(digest);

const file = CONFIG_FILE;
let maxWords = 3;
if (add) {
  if (!existsSync(file)) {
    console.error(`✖ ${file} not found.`);
    process.exit(1);
  }
  const cfg = JSON.parse(readFileSync(file, 'utf8'));
  cfg.blockedTerms ||= {};
  const list = (cfg.blockedTerms.digests ||= []);
  maxWords = cfg.blockedTerms.maxWords || 3;
  if (list.includes(digest)) console.error('Already in blockedTerms.digests.');
  else {
    list.push(digest);
    writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
    console.error('Added to blockedTerms.digests in tools/checks/config.json.');
  }
} else console.error(`Add it to blockedTerms.digests in tools/checks/config.json:\n  "${digest}"`);
if (n > maxWords) console.error(`⚠ The term has ${n} words but blockedTerms.maxWords is ${maxWords}. Raise maxWords or it never matches.`);
