import fs from 'fs';
const [json, out, ...extra] = process.argv.slice(2);
const rows = JSON.parse(fs.readFileSync(json, 'utf8'));
const n = rows.filter(r => r.caught).length;
const head = `# Character gate: mutation proof

Every check was run on a clean input and on a copy with one seeded fault (a mutant). A check counts only if it passes on the clean input and fails on its mutant. Mutation score: **${n}/${rows.length} mutants caught**.

Run it again: \`node my-styles/why-toon/characters/tools/proof.mjs [layer or check name]\` from the library root (about 12 minutes; the browser layers take most of it).

"clean (bar override)" marks a check that fails on the approved Dutch shot for a real reason (listed in the report); its clean input is the Dutch shot with the bar loosened to Dutch's own measured value, and its mutant must still fail that loosened bar.

| shot | layer | check | bar | seeded fault (mutant) | clean | mutant | caught |
|---|---|---|---|---|---|---|---|
`;
const body = rows.map(r => `| ${r.shot || 'die-bitch'} | ${r.layer} | ${r.check} | ${r.bar} | ${r.what} | ${r.clean}${r.cleanOverride ? ' (bar override)' : ''} | ${r.mutant} | ${r.caught ? 'yes' : '**NO**'} |`).join('\n');
fs.writeFileSync(out, head + body + '\n' + (extra.length ? '\n' + fs.readFileSync(extra[0], 'utf8') : ''));
