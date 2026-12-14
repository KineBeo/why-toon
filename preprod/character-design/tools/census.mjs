import fs from 'fs';
import path from 'path';
import { scan } from './lib/literals.mjs';
import { OUT_DIR } from './paths.mjs';

const HERE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [rootArg, stamp, ruleFile = 'tools/literal-rules.json', extraFile] = process.argv.slice(2);
const CENSUS = path.join(OUT_DIR, 'census');
fs.mkdirSync(CENSUS, { recursive: true });
const root = path.resolve(rootArg), rules = JSON.parse(fs.readFileSync(path.join(HERE, ruleFile), 'utf8'));
const extra = extraFile ? JSON.parse(fs.readFileSync(path.join(HERE, extraFile), 'utf8')) : [];
const all = scan(root, rules, [...extra, ...rules.overrides]);
const classes = ['RULE', 'DATA', 'DERIVED', 'GEOMETRY', 'MATH'], byFile = {};
for (const l of all) (byFile[l.file] ||= Object.fromEntries(classes.map(c => [c, 0])))[l.cls]++;
fs.writeFileSync(path.join(CENSUS, `${stamp}.json`), JSON.stringify({ about: `numeric literals of ${rootArg}, parsed with acorn (JS) and the ast module (Python)`, total: all.length, byFile, literals: all.map(({ file, line, value, key, fn, context, cls, why, expr }) => ({ file, line, value, key, fn, context, class: cls, why, expr })) }, null, 1));
const tot = classes.map(k => all.filter(l => l.cls === k).length);
const rows = Object.entries(byFile).map(([f, c]) => `| ${f} | ${classes.map(k => c[k]).join(' | ')} | ${Object.values(c).reduce((a, b) => a + b, 0)} |`);
fs.writeFileSync(path.join(CENSUS, `${stamp}.md`), `# Literal census (${stamp})\n\nParsed with acorn (JS) and the ast module (Python). ${all.length} numeric literals in the files listed in tools/literal-rules.json scope.\n\n| file | ${classes.join(' | ')} | total |\n|---|${classes.map(() => '---').join('|')}|---|\n${rows.join('\n')}\n| **all** | ${tot.join(' | ')} | ${all.length} |\n`);
console.log(stamp, all.length, Object.fromEntries(classes.map((k, i) => [k, tot[i]])));
