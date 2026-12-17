#!/usr/bin/env node
// G233 to G238: rejects any flag, argument, env variable or branch that skips a render assert. Scans render/, tools/ and the shell and json files of the lane.
// A render assert has exactly one outcome: exit code 3 and 0 frames written. There is no switch for it.
import { run, eachMatch, walkJson } from './lint-lib.mjs';

const WORDS = /(?<![\w-])--?(skip|no|disable|bypass|ignore|force|override|relax)[-_]?asserts?\b|(?<![\w-])--force\b|\b(skip|no|disable|bypass|ignore|override|relax)Assert\w*|\bassert(Off|Skip|Disabled|Bypass)\b|LOOK_(SKIP|NO|BYPASS|FORCE)_\w*|(^|[^\w-])(skip|bypass|disable)[-_]assert/i;

run({
  gate: 'G233', name: 'no-assert-bypass', exts: ['.mjs', '.js', '.sh', '.json'],
  about: 'Rejects names and flags that skip a render assert (--skip-assert, --force, bypass, LOOK_SKIP_*, an assert that only warns).',
  skipFile: (rel) => rel.startsWith('sop/') || rel.startsWith('acceptance-criteria/'),
  code(rel, { code, strs, lines, lineAt }, push) {
    eachMatch(code, WORDS, lineAt, (m, ln) => push(ln, `assert bypass in code: ${m[0]}`));
    for (const s of strs) if (WORDS.test(s.text) && s.text.length < 80 && !/\s{2,}|usage|refuse|never|no argument|has no/i.test(s.text)) push(s.line, `assert bypass in a string: ${s.text}`);
    lines.forEach((l, i) => {
      if (/\.sh$/.test(rel) === false) return;
      if (WORDS.test(l.replace(/#.*$/, ''))) push(i + 1, `assert bypass in shell: ${l.trim().slice(0, 60)}`);
    });
  },
  json(rel, obj, push) {
    walkJson(obj, (k, v, kp) => { if (WORDS.test(k) && v && typeof v !== 'number') push(0, `${kp.join('.')} switches an assert off`); });
  },
});
