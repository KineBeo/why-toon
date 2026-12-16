# Review API for agents (AX)

The review page is `index.html?film=<id>`. Everything a director can do has a stable `data-testid` and a call on `window.REVIEW`. Errors come back as rejected promises and as a red toast (`data-testid=rv-toast-error`). They are never swallowed. When the catalog cannot load, the page shows a blocking banner (`rv-load-error`) instead of demo data.

## URL (deep links, back and forward)

| Param | Values | Meaning |
|---|---|---|
| `rvtab` | `board` (default), `shots`, `chars` | Which tab is open |
| `rvkind` | `all`, `acting`, `model` | Kind filter |
| `rvshot` | `all`, `s1` … `s10` | Shot filter (ignored for `model`) |
| `rvopen` | an item id, for example `s9/braess`, `hero/taxi` | Opens the viewer on that item |
| `rvtheme` | `light`, `dark` | Sets the shared theme once |

Opening and closing a card pushes a history entry. Filters replace the entry, so reload keeps them.

## `window.REVIEW`

| Call | Returns | Notes |
|---|---|---|
| `state()` | plain JSON | `{tab, filter, open:{id,kind,position,of}, stage:{status,id,kind,error}, transport:{frame,range,playing,speed,fps}, counts, total, reviewer, undo, loadError}` |
| `items({visibleOnly})` | array | `{id, kind, title, status, version, by, at, note, shot}` in board order (natural shot sort) |
| `open(id)` / `close()` | boolean / – | Same as clicking a card / Esc |
| `next()` / `prev()` | – | Moves within the filter the card was opened from |
| `setStatus(id, status, {note, by})` | Promise of the saved record | `status` is one of `In Progress`, `In Review`, `Retake`, `Approved`. Retake needs a non-empty note. `by` defaults to `agent`. Rejects on a bad value or a server error. |
| `undo()` | Promise | Reverts the last status change |
| `filter({kind, shot})`, `tab(name)`, `view(name)` | – | `view`: `front`, `side`, `3/4`, `top`, `frame` |
| `reload()` | Promise | Re-reads the catalog |

## `window.CREATOR` (stage)

`creator-api.js` installs one shared stage controller. The review page installs it at boot; the Character Creator installs the same instance later, so both see one iframe and one listener set.

| Member | Meaning |
|---|---|
| `openActing(id[, item])`, `openModel(id, {version})`, `openShot(shot)`, `closeStage()` | Mount or remove the stage iframe (`data-testid=stage-frame`) |
| `stageState` | `{status: idle, loading, ready or error, id, kind, error, since, info}` |
| `on('loading' or 'loaded' or 'error' or 'frame', fn)` | Events |
| `transport` | `play() pause() seek(f) step(d)`, `frame`, `range` (shot frames), `fps`, `playing`, `ready`, `speed` (get and set), `stat` |
| `setView(name)`, `setGhost(on)`, `setTurntable(on)`, `setLoop(on)`, `snapshot(width)` | Camera presets, see-through vehicle, model spin, loop, a JPEG data URL of the current frame |

Inside the iframe, `window.STAGE` (take-v1 and models) or `window.SP` (legacy takes) hold the raw state.

## Server

| Route | Body | Result |
|---|---|---|
| `GET /creator-api/catalog?film=<id>` | – | `{acting[], models[]}`; each item carries `status, by, at, note, reviewedVersion`; models add `versions[]` and `poster` |
| `POST /creator-api/status?film=<id>` | `{id, kind, status, note, by}` | The saved `status.json` record. 400 when `by` is empty, the status is unknown, a Retake has no note, or the note is over 2000 characters |

## Test ids

Board: `rv-head`, `rv-tab-{board,shots,chars}`, `rv-progress`, `rv-theme`, `rv-help-open`, `rv-kind-{all,acting,model}`, `rv-shot-{all,s1…}`, `rv-board`, `rv-col-{in-progress,in-review,retake,approved}`, `rv-count-…`, `rv-card-<id>`, `rv-filter-empty`, `rv-load-error`, `rv-retry`.
Viewer: `rv-back`, `rv-prev`, `rv-next`, `rv-pos`, `rv-status-{in-progress,in-review,retake,approved}`, `rv-autonext`, `rv-version`, `rv-play`, `rv-step-back`, `rv-step-fwd`, `rv-scrub`, `rv-timecode`, `rv-speed-<x>`, `rv-loop`, `rv-ghost`, `rv-turntable`, `rv-view-{front,side,34,top,frame}`, `rv-stage-loading`, `rv-stage-error`, `rv-stage-retry`, `rv-fps`.
Dialogs: `rv-note-dialog`, `rv-note`, `rv-note-count`, `rv-note-frame`, `rv-note-send`, `rv-note-cancel`, `rv-help`, `rv-reviewer`, `rv-help-close`, `rv-toast`, `rv-toast-error`, `rv-undo`.
