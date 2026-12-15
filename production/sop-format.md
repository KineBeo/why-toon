# SOP step file format, shared by every lane (English only)

A lane's SOP folder is production/<lane>/sop/. Its README.md lists the steps, why the lane is cut this way, and a section "## Reframe terms" with one term per line (the /pstack:reframe output). Check: `node production/tools/sop-check.mjs --lane <lane>` (add --fetch to open every source and match its quote).

File: <NN>-<step>.md. Sections in this order:

# <NN> <step name>
Goal: one sentence. Input: files or state. Output: files or state. Done when: one line.

## Keywords (top-10% practice), 10 or more, ranked by impact
### K<n> <term>
- Meaning: one plain sentence.
- Why experts do it / what novices do instead: one sentence each.
- Sub-techniques (one more level, only when the term is big): bullet list, each with one line.
- Reframe term: the exact term(s) from the lane's reframe list (README) this keyword covers; every keyword has at least one.
- Project note: a fixed line pointing to the film's own AC; film-specific detail never lives in the core.
- Check: `measurable` with a proposed gate id or params.json key and threshold idea, OR `eye` (taste, the director judges).
- Source: [title](url), plus a quote of 15 words or fewer from the page that shows the term used this way.

## Anti-patterns, 5 or more
### A<n> <name>
- What novices do, what it causes, how to detect it (gate or eye), source or "house rule (project experience)".

## Open questions
EOF

Hard rules: no keyword without a url you opened and a quote of 15 words or fewer from that page, or the label "house rule" with one-line reason; no film names, place names or dates in the step file (those go to film-notes); English only; ceilings (max) as well as floors (min) for every budget.
