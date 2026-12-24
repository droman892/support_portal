#!/usr/bin/env node
// Single entry point for every gate defined in config.json "gates".
// lefthook, CI and people all call gates by name, so each command is defined once.
//
//   node tools/checks/gate.mjs <gate...> [--stack node|python] [--ci] [--services] [--list]
//
// Exit codes: 0 all passed, 1 a gate failed or a required service is down, 2 usage error.
import { loadConfig } from './lib/common.mjs';
import { gateSteps, runGate } from './lib/gates.mjs';
import { downServices } from './lib/services.mjs';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const value = (n) => {
  const i = args.indexOf(n);
  return i === -1 ? null : args[i + 1];
};
const stack = value('--stack');
const ci = flag('--ci');
const names = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--stack');
const config = loadConfig();

if (flag('--list')) {
  for (const [name, steps] of Object.entries(config.gates || {})) {
    if (name.startsWith('$')) continue;
    for (const s of [].concat(steps)) {
      const what = s.builtin ? `(built-in ${s.builtin})` : ci ? s.ciCommand || s.command : s.command;
      console.log(`${name.padEnd(10)} ${(s.stack || '-').padEnd(7)} ${s.enabled === false ? '(disabled) ' : ''}${what}`);
    }
  }
  process.exit(0);
}

if (!names.length) {
  console.error('Usage: node tools/checks/gate.mjs <gate...> [--stack node|python] [--ci] [--services] [--list]');
  process.exit(2);
}

for (const n of names) {
  const steps = gateSteps(config, n, stack);
  if (!steps) {
    const known = Object.keys(config.gates || {}).filter((k) => !k.startsWith('$'));
    console.error(`✖ Unknown gate "${n}". Defined gates: ${known.join(', ') || '(none)'}`);
    process.exit(2);
  }
  if (!steps.length && stack) {
    console.error(`✖ Gate "${n}" has no steps for stack "${stack}".`);
    process.exit(2);
  }
}

// CI provides its own service containers, so the reachability check is skipped there unless --services is given (R8).
const down = ci && !flag('--services') ? [] : await downServices(config.services || [], { gates: names });
if (down.length) {
  console.error('✖ Required services are down, so the gates were not run:');
  for (const s of down) console.error(`  - ${s.name} (${s.host}:${s.port})${s.start ? `  start it with: ${s.start}` : ''}`);
  process.exit(1);
}

let failed = 0;
for (const n of names) {
  const g = runGate(n, { stack, mode: ci ? 'ci' : 'full' });
  for (const r of g.results) {
    if (r.skipped) {
      console.log(`- ${r.label}: skipped (${r.note})`);
      continue;
    }
    console.log(`${r.ok ? '✔' : '✖'} ${r.label}: ${r.command}${r.timedOut ? ' (timed out)' : ''}`);
    if (!r.ok) {
      failed++;
      console.log((r.output || '(no output)').replace(/^/gm, '  | '));
    }
  }
}
console.log(failed ? `\n${failed} gate step(s) failed.` : '\nAll gates passed.');
process.exit(failed ? 1 : 0);
