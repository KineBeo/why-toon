#!/bin/bash
# Stops only the server up.sh started. Add --wipe to delete the scratch clone (evidence lives in ../evidence, untouched).
. "$(dirname "$0")/env.sh"
[ -f "$SCRATCH/serve.pid" ] && kill "$(cat "$SCRATCH/serve.pid")" 2>/dev/null; rm -f "$SCRATCH/serve.pid"
[ "$1" = "--wipe" ] && rm -rf "$SCRATCH"
echo down
