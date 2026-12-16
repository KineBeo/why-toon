#!/bin/bash
# Starts the Creator server on a scratch library: status writes land in a copy-on-write clone, never in the real film.
set -e
. "$(dirname "$0")/env.sh"
[ "$PORT" = 5179 ] && { echo "port 5179 is Kai's"; exit 1; }
if [ -f "$SCRATCH/serve.pid" ] && kill -0 "$(cat "$SCRATCH/serve.pid")" 2>/dev/null; then echo "already up (pid $(cat "$SCRATCH/serve.pid"))"; exit 0; fi
lsof -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1 && { echo "port $PORT is taken by a process we did not start"; exit 1; }
if [ ! -d "$SCRATCH/lib/films/$FILM_ID/production" ]; then
  mkdir -p "$SCRATCH/lib/films/$FILM_ID"
  ln -sfn "$LIB_REAL/core" "$SCRATCH/lib/core"; ln -sfn "$LIB_REAL/node_modules" "$SCRATCH/lib/node_modules"
  for x in "$FILM_ROOT"/*; do n=$(basename "$x"); case $n in _work|e2e-out) ;; *) cp -cR "$x" "$SCRATCH/lib/films/$FILM_ID/$n";; esac; done   # cp -c = APFS clone: instant, writes never reach the original
  ln -sfn "$FILM_ROOT/_work" "$SCRATCH/lib/films/$FILM_ID/_work"                                                                          # the page and its code are served from the worktree
fi
cd "$CREATOR"
nohup node serve.mjs --port "$PORT" --lib "$SCRATCH/lib" --films "$SCRATCH/lib/films" > "$SCRATCH/serve.log" 2>&1 &
echo $! > "$SCRATCH/serve.pid"
for i in $(seq 1 40); do curl -sf "http://127.0.0.1:$PORT/creator-api/films" >/dev/null && { echo "up on $PORT (pid $(cat "$SCRATCH/serve.pid")), scratch $SCRATCH"; exit 0; }; sleep 0.5; done
echo "server did not start"; cat "$SCRATCH/serve.log"; exit 1
