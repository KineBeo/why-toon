#!/bin/bash
# run.sh F3 [F1 ...]   runs those feature checks, prints one JSON per feature. Without args: all five.
# run.sh --affected F3 runs F3 plus the features in its Affects line.   (bash 3.2 safe: no associative arrays)
. "$(dirname "$0")/env.sh"
export VC_SCRATCH="$SCRATCH" VC_PORT="$PORT"
dir() { case $1 in F1) echo F1-board-overview;; F2) echo F2-status;; F3) echo F3-take-review;; F4) echo F4-model-view;; F5) echo F5-legacy-take;; *) echo "unknown feature $1" >&2; return 1;; esac; }
if [ "$1" = "--affected" ]; then
  case $2 in F1) set -- F1 F2 F3;; F2) set -- F2 F1;; F3) set -- F3 F2 F4 F5 F1;; F4) set -- F4 F3 F2;; F5) set -- F5 F3;; *) echo "unknown feature $2" >&2; exit 1;; esac
fi
[ $# -eq 0 ] && set -- F1 F2 F3 F4 F5
rc=0; for f in "$@"; do d=$(dir "$f") || exit 1; (cd "$SK/features/$d" && node check.mjs) || rc=1; done; exit $rc
