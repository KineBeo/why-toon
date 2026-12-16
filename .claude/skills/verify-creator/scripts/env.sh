# sourced by up.sh / down.sh. Paths are derived from this worktree; override with env.
SK="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.." && pwd)"
CREATOR="$(cd "$SK/../../../preprod/character-design/creator" && pwd -P)"
FILM_ROOT="${FILM_ROOT:-$(cd "$CREATOR/../../../../.." && pwd -P)}"      # real film folder (films/<id>)
LIB_REAL="${LIB_REAL:-$(cd "$FILM_ROOT/../.." && pwd -P)}"                # real library root
FILM_ID="$(basename "$FILM_ROOT")"
WT_NAME="$(basename "$(cd "$CREATOR/../../.." && pwd -P)")"
SCRATCH="${VC_SCRATCH:-${TMPDIR:-/tmp}/verify-creator}"
PORT="${VC_PORT:-5195}"
