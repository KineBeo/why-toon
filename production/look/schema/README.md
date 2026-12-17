# Look schemas

Core ships only `tree.template.json`; each film builds its own `production/look/tree.json` from it, and other lanes (Layout) resolve every Look path (toon, grade, materials, `assignment_map`) through that film tree, never through the template.
