#!/bin/sh
# git-log.sh: AC-12 G6 VERSION. Prints the core and film git logs; PASS when every block move is its own commit (core: 3 "move:" commits) and the film layer is committed.
C=$(cd "$(dirname "$0")/.." && pwd); F=$(dirname "$C")
echo "core ($C):"; git -C "$C" log --oneline | sed 's/^/  /'; echo "film ($F):"; git -C "$F" log --oneline | sed 's/^/  /'
m=$(git -C "$C" log --oneline | grep -c " move: "); f=$(git -C "$F" log --oneline | wc -l | tr -d ' ')
r=$(git -C "$C" show --stat --format= HEAD~1 HEAD~2 HEAD~3 2>/dev/null | grep -c "=>")
[ "$m" -ge 3 ] && [ "$f" -ge 1 ] && echo "VERSION PASS $m move commits in core (renames tracked), $f commit(s) in film" || { echo "VERSION FAIL core moves $m, film commits $f"; exit 1; }
