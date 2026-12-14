#!/bin/sh
# AC-13 G1 SAME. bash same.sh record <tag> --film DIR [--e2e DIR] [--only meta,locked,rerun,frames,cache,topic]
#                bash same.sh compare <a> <b> --film DIR [--runner-moved]
# Paths come from the film's pipeline/same.config.json (or --config). Records go to <film>/pipeline/records/<tag>/. Logic: same.mjs.
exec node "$(dirname "$0")/same.mjs" "$@"
