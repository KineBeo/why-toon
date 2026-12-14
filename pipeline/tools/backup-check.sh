#!/bin/sh
# AC-13 G2 BACKUP: sh backup-check.sh --film DIR [--manifest pipeline/manifest.sha256] [--tar <file>]
# Content-addressed: every manifest sha is still kept (at its path, via previs/path-map.json, moved by name, or in git at pre-move);
# found = manifest lines; tar regular files (no .DS_Store) = manifest lines. Logic: backup-check.mjs.
exec node "$(dirname "$0")/backup-check.mjs" "$@"
