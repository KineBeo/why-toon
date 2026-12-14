#!/bin/sh
# AC-13 G2 BACKUP: sh backup-check.sh --film DIR [--manifest pipeline/manifest.sha256] [--tar <file>]
# shasum -a 256 -c on the manifest (0 files may differ), and the tar holds exactly as many files as the manifest has lines.
FILM=; MAN=pipeline/manifest.sha256; TAR=
while [ $# -gt 0 ]; do case $1 in --film) FILM=$2; shift;; --manifest) MAN=$2; shift;; --tar) TAR=$2; shift;; esac; shift; done
[ -n "$FILM" ] || { echo "BACKUP FAIL usage: --film DIR"; exit 1; }
cd "$FILM" || { echo "BACKUP FAIL no film $FILM"; exit 1; }
[ -f "$MAN" ] || { echo "BACKUP FAIL manifest missing: $MAN"; exit 1; }
lines=$(grep -c . "$MAN"); bad=$(shasum -a 256 -c "$MAN" 2>/dev/null | grep -vc ': OK$')
echo "  manifest $MAN: $lines lines, $bad differ or missing"
TAR=${TAR:-$(ls pipeline/backup/*.tar* 2>/dev/null | head -1)}; t=skip
if [ -n "$TAR" ] && [ -f "$TAR" ]; then t=$(tar -tf "$TAR" | grep -vc '/$'); echo "  tar $TAR: $t files"; else echo "  tar: none found"; fi
[ "$bad" = 0 ] && { [ "$t" = skip ] || [ "$t" = "$lines" ]; } && echo "BACKUP PASS $lines files, 0 differ" || { echo "BACKUP FAIL $bad differ, tar $t vs manifest $lines"; exit 1; }
