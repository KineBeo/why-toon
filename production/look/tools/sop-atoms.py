#!/usr/bin/env python3
"""G240: rebuild acceptance-criteria/checks/atoms.json from the sop/ tree and diff it against the committed one.
usage: sop-atoms.py --sop <sop dir> --atoms <committed atoms.json> [--notes <film notes md>] [--weak <weak.html>] [--expected 1210]
                    [--readme <lane README.md> --files <AC-look.files.json>] [--write <out.json>]
Atom kinds built from sop/: title, header, kw-name, kw-meaning, kw-why, kw-reframe, kw-check, kw-source, kw-sub, anti, open-q.
Kinds that come from the film notes (kw-ourfilm, project-fault) and from the weak section of the page (weak) are rebuilt only when --notes and --weak are given;
without them they are taken from the committed file unchanged and counted. Exit 0 and "PASS G240 ..." when the rebuilt list equals the committed one;
exit 1 and "FAIL G240 <reason>" when an atom is missing, changed or added, the atom count differs from --expected, or the README names a tool path the file tree does not list."""
import re, sys, glob, os, json, html, argparse

def exact_tokens(s):
    toks = set()
    for m in re.finditer(r'https?://[^\s)\]]+(?:\([^\s)]*\))?[^\s)\]"]*', s): toks.add(m.group(0).rstrip('.,;'))
    for m in re.finditer(r'`([^`]+)`', s):
        v = m.group(1).strip()
        if v not in ('measurable', 'eye'): toks.add(v)
    for m in re.finditer(r'["\u201c]([^"\u201d]{3,})["\u201d]', s): toks.add(m.group(1).strip())
    for m in re.finditer(r'(?<![\w.])(\d+(?:\.\d+)?)\s*(%|\u00b0|degrees?|deg|m\b|cm\b|mm\b|px\b|s\b|fps\b|K\b|EV\b|bits?\b)?', s):
        n = m.group(1)
        if re.fullmatch(r'\d', n) and not m.group(2): continue
        toks.add(m.group(0).strip())
    return sorted(toks)

def build(sop, notes_path=None, weak_path=None):
    atoms = []
    def add(aid, kind, text):
        text = text.strip()
        if text: atoms.append({'id': aid, 'kind': kind, 'text': text, 'exact': exact_tokens(text)})
    for f in sorted(glob.glob(os.path.join(sop, '[0-9][0-9]-*.md'))):
        nn = os.path.basename(f)[:2]; S = f'S{nn}'
        t = open(f, encoding='utf8').read()
        add(f'{S}.title', 'title', re.search(r'^# (.+)$', t, re.M).group(1))
        head = t.split('## Keywords')[0]
        for key, lab in (('goal', 'Goal'), ('input', 'Input'), ('output', 'Output'), ('done', 'Done when')):
            m = re.search(lab + r':\s*(.+?)(?=\s+(?:Input|Output|Done when):|\n|$)', head)
            if m: add(f'{S}.{key}', 'header', m.group(1))
        kpart = re.search(r'## Keywords.*?\n(.*?)(?=^## Anti-patterns)', t, re.S | re.M).group(1)
        for blk in re.split(r'^### ', kpart, flags=re.M)[1:]:
            lines = blk.split('\n'); name = lines[0].strip(); k = re.match(r'K(\d+)', name).group(1); K = f'{S}.K{k}'
            add(f'{K}.name', 'kw-name', re.sub(r'^K\d+\s*', '', name))
            sub = 0; insub = False
            for l in lines[1:]:
                if not l.strip(): continue
                ind = len(l) - len(l.lstrip()); s = l.strip().lstrip('-').strip()
                if ind >= 2 and insub:
                    sub += 1; add(f'{K}.sub{sub}', 'kw-sub', s); continue
                insub = False
                lab, _, val = s.partition(':')
                low = lab.lower()
                if low.startswith('meaning'): add(f'{K}.meaning', 'kw-meaning', val)
                elif low.startswith('why'): add(f'{K}.why', 'kw-why', val)
                elif low.startswith('sub-techniques'):
                    insub = True
                    if val.strip(): sub += 1; add(f'{K}.sub{sub}', 'kw-sub', val)
                elif low.startswith('reframe term'): add(f'{K}.reframe', 'kw-reframe', val)
                elif low.startswith('project note'): pass
                elif low.startswith('check'): add(f'{K}.check', 'kw-check', val)
                elif low.startswith('source'): add(f'{K}.source', 'kw-source', val)
                else: add(f'{K}.extra{len(atoms)}', 'kw-extra', s)
        apart = re.search(r'## Anti-patterns.*?\n(.*?)(?=^## Open questions|\Z)', t, re.S | re.M).group(1)
        for blk in re.split(r'^### ', apart, flags=re.M)[1:]:
            lines = blk.split('\n'); a = re.match(r'A(\d+)', lines[0].strip()).group(1)
            add(f'{S}.A{a}', 'anti', lines[0].strip() + ' \u2014 ' + ' '.join(l.strip().lstrip('-').strip() for l in lines[1:] if l.strip()))
        opart = (re.search(r'## Open questions\s*\n(.*)', t, re.S) or [None, ''])[1]
        for i, l in enumerate([l for l in opart.splitlines() if l.strip().startswith('-')], 1): add(f'{S}.Q{i}', 'open-q', l.strip().lstrip('-').strip())
    if notes_path:
        cur = None; pcount = {}
        for line in open(notes_path, encoding='utf8').read().splitlines():
            if line.startswith('#'):
                m = re.search(r'\b(\d\d)\b', line)
                if m and line.startswith('##'): cur = m.group(1)
                continue
            if not cur: continue
            s = line.strip().lstrip('-* ').strip()
            m = re.match(r'^\**K(\d+)\**[^:]*?Our film:\s*(.*)$', s)
            if m: add(f'S{cur}.K{m.group(1)}.ourfilm', 'kw-ourfilm', m.group(2)); continue
            if s and not s.lower().startswith(('anti-pattern lines', 'film:')) and re.search(r'\b\d{1,2}/12\b|FLAT|BLOWN|SAME-BROWN|DARK-HERO|STALE|SHAPE-IN|ORANGE|FULL-FRAME|PLAIN-WALL|FLAT-CITY|NO-STYLE', s):
                pcount[cur] = pcount.get(cur, 0) + 1; add(f'S{cur}.P{pcount[cur]}', 'project-fault', s)
    if weak_path:
        w = open(weak_path, encoding='utf8').read()
        for i, li in enumerate(re.findall(r'<li>(.*?)</li>', w, re.S), 1):
            add(f'W{i}', 'weak', html.unescape(re.sub(r'<[^>]+>', '', li)))
    return atoms

def die(why):
    print(f'FAIL G240 {why}'); sys.exit(1)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--sop', required=True); ap.add_argument('--atoms', required=True)
    ap.add_argument('--notes'); ap.add_argument('--weak'); ap.add_argument('--expected', type=int)
    ap.add_argument('--readme'); ap.add_argument('--files'); ap.add_argument('--write')
    a = ap.parse_args()
    if not os.path.isdir(a.sop): die(f'sop dir {a.sop} does not exist')
    if not os.path.isfile(a.atoms): die(f'committed atoms file {a.atoms} does not exist')
    committed = json.load(open(a.atoms, encoding='utf8'))
    built = build(a.sop, a.notes, a.weak)
    if a.write: json.dump(built, open(a.write, 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    external = {'kw-ourfilm', 'project-fault', 'weak'}
    have_ext = bool(a.notes and a.weak)
    base = {x['id']: x for x in committed if have_ext or x['kind'] not in external}
    new = {x['id']: x for x in built}
    missing = sorted(set(base) - set(new)); extra = sorted(set(new) - set(base))
    changed = sorted(i for i in set(base) & set(new) if base[i] != new[i])
    if missing or extra or changed:
        die(f'rebuilt atoms differ from {os.path.basename(a.atoms)}: {len(missing)} missing from sop/ (first {missing[:2]}), {len(extra)} new (first {extra[:2]}), {len(changed)} changed (first {changed[:2]})')
    if a.expected is not None and len(committed) != a.expected:
        die(f'committed list has {len(committed)} atoms, expected {a.expected}; the list cannot shrink')
    if a.expected is not None and len(built) + (0 if have_ext else sum(1 for x in committed if x['kind'] in external)) != a.expected:
        die(f'rebuilt list has {len(built)} atoms, expected {a.expected}')
    if a.readme:
        if not a.files: die('--readme needs --files')
        fj = json.load(open(a.files, encoding='utf8'))
        listed = {f['path'] for f in (fj['files'] if isinstance(fj, dict) else fj)}
        named = set(re.findall(r'`((?:tools|lint|schema|render|formal|test|sop)/[\w./-]+\.(?:mjs|js|py|json|sh|md))`', open(a.readme, encoding='utf8').read()))
        stray = sorted(n for n in named if n not in listed)
        if stray: die(f'README names {len(stray)} tool paths that the file tree does not list (first {stray[:3]})')
    print(f'PASS G240 {len(built)} atoms rebuilt from sop/ equal the committed list' + ('' if have_ext else f' (kinds {sorted(external)} taken from the committed file: pass --notes and --weak to rebuild them)'))

if __name__ == '__main__':
    main()
