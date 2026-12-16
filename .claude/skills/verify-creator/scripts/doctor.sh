#!/bin/bash
# Read-only: is this instance worth driving? Prints OK or the first problem.
. "$(dirname "$0")/env.sh"
[ -f "$SCRATCH/serve.pid" ] && kill -0 "$(cat "$SCRATCH/serve.pid")" 2>/dev/null || { echo "FAIL server not started by us: run scripts/up.sh"; exit 1; }
lsof -nP -iTCP:"$PORT" -sTCP:LISTEN | grep -q "$(cat "$SCRATCH/serve.pid")" || { echo "FAIL port $PORT is not owned by our pid"; exit 1; }
n=$(curl -sf "http://127.0.0.1:$PORT/creator-api/catalog?film=$FILM_ID" | node -e 'const c=JSON.parse(require("fs").readFileSync(0));console.log(c.acting.length+"/"+c.models.length)') || { echo "FAIL catalog"; exit 1; }
[ "$n" = "24/12" ] || echo "WARN catalog is $n acting/models, the checks expect 24/12"
[ -L "$SCRATCH/lib/films/$FILM_ID/_work" ] && [ -d "$SCRATCH/lib/films/$FILM_ID/production" ] || { echo "FAIL scratch film missing"; exit 1; }
[ "$(cd "$SCRATCH/lib/films/$FILM_ID/production" && pwd -P)" != "$(cd "$FILM_ROOT/production" && pwd -P)" ] || { echo "FAIL scratch production IS the real film"; exit 1; }
curl -sf "http://127.0.0.1:$PORT/characters/creator/index.html" >/dev/null 2>&1; echo "OK port $PORT pid $(cat "$SCRATCH/serve.pid") catalog $n scratch $SCRATCH"
