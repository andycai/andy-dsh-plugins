# Unity build center (DSH plugin)

A DSH bundle that puts a **Build center** entry in the left sidebar and serves a
deliberately small CI backend for a Unity game team: one click to queue a build,
a live log with automatic error jumping, a QR code to install the package on a
phone, cron rules bolted onto profiles, and a machine page that shows disk
watermarks and Library cache.

It implements the PRD's six MVP modules and stops there — no pipeline editor, no
code hosting, no test reports, no multi-tenancy, no autoscaling.

## What it does

| PRD module | Where it lives |
| --- | --- |
| 1. Projects and profiles | **Projects** tab: one project per Unity repository, N build profiles per project, duplicate-and-edit as the fast path |
| 2. Manual build | A **Build** button on every profile, a zero-dialog quick-build menu, and an optional drawer for branch/env/version/note/commit |
| 3. Schedules | **Schedules** tab: a profile plus a cron, four presets instead of cron syntax, skip-or-build when the commit is unchanged, last five runs, pause switch |
| 4. Execution and live logs | Five states (queued → fetching → building → uploading → success/failed/canceled), WebSocket tail after one full fetch, follow/jump-to-bottom/regex search, auto-jump to the first `error CS` / `ERROR:` / `BuildFailedException` |
| 5. Artifacts and distribution | Download + real scannable QR, size with delta against the previous build, retention per profile, unified upload-target interface (local / pgyer / OSS) |
| 6. Notifications | WeCom / DingTalk / Feishu robot payloads, failure always, success only for prod and scheduled builds by default, scheduled failures mention the on-call names, manual failures mention the triggerer |
| Unity constraints | Library cache hit/miss per profile with move-based restore and empty-shell detection, licence errors recognised from the log, one Unity instance per machine, machine-tag dispatch (iOS needs macOS), 80% disk warning, per-platform timeouts, failure categories |

The fifth page — **Build machines** — shows online state, the current task, the
disk bar with the 80/90% thresholds, Library cache size and a clear-cache
action. Permissions live in the **Settings** dialog, not on a page of their own.

## Screens

Open the **Build center** entry in the left sidebar. The page has four tabs and
a settings dialog:

- **Builds** — stat strip, status chips, project/profile filters, search, and a
  streaming row per build. Clicking a row opens the detail view with the log,
  artifact and metadata tabs.
- **Projects** — projects with their profiles; edit, duplicate, delete, build,
  or open the parameter drawer.
- **Schedules** — cron rules with next run, pause switch, run-now and the last
  five results.
- **Machines** — machine cards with status, disk bar, cache size and tags.

## Install

```bash
dsh plugin --profile web add /path/to/dsh-unity-ci
```

or **Plugins → Add plugin → local directory** in the GUI. The bundle is already
installed in this profile as a linked workspace package, so editing files here
takes effect on the next Host start (the browser half also needs a page reload).

## Configure

The row lives in the bundle patch; override it in the profile's
`cordis.patch.yml` (a matching `- id: unity-ci` row replaces the whole `config`):

```yaml
- id: unity-ci
  config:
    dataDir: ''          # state.json location; empty = $DSH_HOME/data/unity-ci
    seedDemo: true       # seed a realistic team and history on first start
    demoPace: 'fast'     # 'fast' = demo builds finish in ~35s, 'normal' = minutes
    deliverWebhooks: true  # deployment permission; the in-app switch must agree
```

State — projects, profiles, builds with logs, schedules, notifications, machine
fleet — is a single JSON file with atomic replace. An unreadable file is kept as
`state.json.corrupt-<time>` and the plugin starts from a fresh seeded state
instead of failing to load.

## Use

1. Open **Build center** in the sidebar. The first install seeds two projects,
   six profiles, four machines (one offline) and three days of history, then
   queues one labelled demo build so the live pipeline is visible immediately.
2. Press **Build** on a profile row — no dialog, it queues. Use **Parameters**
   (or the quick-build menu's gear) only when you need a branch/env/version/note
   override or a specific commit.
3. A production-env build asks for confirmation; a repeat trigger inside five
   minutes warns but still queues.
4. Open a build to watch the log. A failed build scrolls to its first error and
   highlights the line; the failure card names the category and what to check.
5. A successful build shows **Download** and a QR code. The code points at the
   address this browser used (`?base=…`), so a phone on the LAN can scan it.
6. **Schedules** → **Run now** fires a rule immediately, ignoring the
   no-change policy, which is what the button means.
7. **Settings** switches role (admin/member), retention, success-notification
   policy, and whether webhooks are actually delivered. Every notification the
   policy would have sent is recorded there with its skip reason.

## The simulated runner, and where a real build goes

This machine has no Unity Editor, so `lib/runner.js` **simulates** the build:
`lib/simulate.js` produces a realistic batchmode log (git fetch, cache
restore/cold import, script compilation, IL2CPP, Addressables, signing, upload),
and the runner replays its offsets. Artifacts are real ZIP files containing
`build-manifest.json`, the full log and a README, so the download and QR paths
are exercised end to end.

To connect real builds, replace `BuildRunner.dispatchQueued`'s `planBuild(...)`
call with a subprocess (`Unity -batchmode -executeMethod … -logFile -`) and push
its stdout through the same `this.hub.broadcastToSubscribers(buildId, { type:
'logs', … })` calls. Everything else — queueing, machine locks, tags, states,
retention, notifications, the WebSocket protocol — stays as it is.

The PRD's Unity constraints are modelled rather than executed: cache hit/miss
and empty-shell misses, licence-seat errors, the macOS-only iOS rule, the single
Unity instance per machine, and the disk watermark.

## Layout

| File | Role |
| --- | --- |
| `index.js` | Host half: state, API route, WebSocket upgrade route, queue and scheduler lifecycle |
| `client.js` | Browser half: sidebar entry, four tabs, wide settings dialog, log panel |
| `lib/store.js` | Durable JSON state, atomic replace, restart reconciliation, retention |
| `lib/seed.js` | The demo team: projects, profiles, machines, history, schedules, notifications |
| `lib/runner.js` | Queue, machine dispatch, five-state pipeline, cancellation, notifications |
| `lib/simulate.js` | The log plan: phases, cache detail, failure categories, artifact naming |
| `lib/scheduler.js` | Cron rules, skip-when-unchanged, run-now, last five runs |
| `lib/cron.js` | Five-field cron parser, next-run search, presets |
| `lib/api.js` | HTTP API: validation, mutations, artifact download, QR |
| `lib/ws.js` | Minimal RFC 6455 server (text frames, ping/pong, close) |
| `lib/stream.js` | The log-stream protocol shared by the Host and the tests |
| `lib/notify.js` | WeCom / DingTalk / Feishu payloads and the mention rules |
| `lib/views.js` | JSON shapes, statistics, per-profile last-build summary |
| `lib/zip.js`, `lib/qr.js` | Real ZIP and QR output for artifacts |
| `cordis.patch.yml` | The bundle's Host row and defaults |
| `locale/{en,zh}.json` | Plugin Manager title and description |
| `tests/` | Cron, store, simulator, runner/scheduler and API/WebSocket tests |

## Tests

```bash
npm test        # node --test "tests/*.test.js"
```

Two extra scripts render or mount the browser half with real React; they need a
React installation that a plain-JS plugin does not carry, so they are opt-in:

```bash
npm run verify:render -- --react /path/to/node_modules   # static render of every page
npm run verify:mount  -- --react <nm> --react-dom <nm>   # mount with effects, log stream, error jump
```

82 tests cover the cron parser and next-run search, state persistence and
restart recovery, the simulator's phases/cache/failure classification, queue
FIFO and machine exclusivity, tag dispatch and the offline-macOS wait, the
five-minute duplicate warning, cancellation, rerun, notification mention rules,
schedule skipping, the HTTP API's validation and admin gate, ZIP/QR output, and
the WebSocket stream over a real socket, the Host entry itself (routes
registered, both `auth: 'required'`, an unadmitted request and upgrade stopped
before the API and the log stream, teardown clean), and the view helpers (commit
permalinks, statistics, per-profile last-build summaries).

`tests/render.client.mjs` renders every page, dialog and form to static markup
with the real React and **no provider around them** (19 cases, zero React
warnings); `tests/mount.client.mjs` mounts them in jsdom so effects run: the
detail fetch resolves, log lines append, the error line is marked and scrolled
into view, a crashing page shows the error card instead of a blank panel, and a
dialog keeps focus across the one-second clock tick (7 cases). Both were checked
against the regression they exist for — see below.

## Fixed defect: blank build detail page

Opening a single build rendered a white panel. `useBuildDetail` read a React
context, but the page tree never rendered its Provider, so the hook threw
`Build center context is missing` and React unmounted the whole main panel.
The context had one consumer and no provider; it is now gone and the store is
passed as an argument, which removes the failure mode rather than fixing one
call site.

Two guards came out of it:

- **`PageBoundary`** wraps the page body in `client.js`. A future render error
  now shows the message and a retry button instead of an empty panel.
- **Provider-free rendering** is how the verification scripts render, so a
  missing provider fails in a script instead of in the browser. Reintroducing
  the defect makes `verify:render` report two failures and `verify:mount` exit
  non-zero.

## Fixed defect: the profile form lost focus every second

In New profile and Edit profile, focus jumped out of whichever input or select
you had just clicked — once a second, always back to the dialog's ✕ button.

`Modal` and `Drawer` focused their first control in an effect keyed on
`[onClose]`. Every call site passes an inline arrow, so that effect re-ran on
each parent render — and the app re-renders once a second to keep "3 分钟前"
correct. Each re-run called `focus()` again and pulled the caret away.

The effect is now mount-only and the latest `onClose` is kept in a ref, so the
Escape handler never goes stale. Two things came with it:

- The mount focus targets the first **field** (`input, select, textarea`) and
  only falls back to a button, so a dialog opens with the caret in the name
  field instead of on the ✕.
- It does not fire when focus is already inside the dialog, which keeps a
  re-mount from stealing the caret.

The jsdom harness reproduces the old behaviour exactly (`focus jumped to
uci-close on a tick`) and now asserts that focus survives a tick and that
Escape still closes with the current `onClose`. `ProjectForm`, `ScheduleForm`,
`BuildDrawer`, `ConfirmDialog` and the settings dialog share the same helper,
so they are fixed by the same change.

## Adapted to DSH 0.2.2: the removed `connection` service

The first release fenced its two routes by calling
`ctx.connection.requestRejection(req)` inside its own handlers. DSH's 0.2.2
WebServer moved authentication *ahead* of the handler: a route carries an
`auth` policy (`anonymous` / `required` / `deny`), the server consults its
authorization provider itself, and a denied request is answered with 401/403/503
before this plugin's code runs. The `connection` service no longer exposes
`requestRejection`, so every request — including a correctly authenticated one —
threw inside the handler and WebServer's last-resort guard turned it into an
empty **400 Bad Request**. The panel mounted, then showed "the build center data
could not be read", and the log stream never opened.

The fix is to declare the policy instead of re-implementing it:

| | before | after |
| --- | --- | --- |
| Host dependency | `inject: ['webServer', 'connection']` | `inject: ['webServer']` |
| HTTP route | handler called `requestRejection` | `auth: 'required'` on the route |
| Upgrade route | handler wrote its own 401 and re-checked the path | `auth: 'required'`; WebServer dispatches by exact pathname |
| Denied answer | the plugin's JSON `{ error: 'unauthenticated' }` | the server's plain-text `unauthorized` / `forbidden` |

Keeping `connection` out of `inject` is deliberate: a composition with no
authentication provider now keeps the panel *closed* (WebServer answers 503)
rather than failing the plugin's load.

Because the refusal body is the server's plain text, `client.js` maps a
401/403 to a code instead of parsing JSON, and shows
"your DSH session is no longer signed in" rather than `HTTP 401`.

`tests/host.test.js` had been stubbing the removed method, which is why the
regression shipped: its fake context now models WebServer's admission instead
(function `admitted`), keeps **no** `connection` service, and asserts that both
routes declare `auth: 'required'` — so reaching for the removed service fails
at a test, not in a browser.

Verified against a live Host (DSH 0.2.2-rc.5, second instance so the running GUI
was untouched): `GET /_unity-ci/api/state` → 200 with the seeded snapshot, no
cookie → 401, an unknown path under the prefix → 404 JSON instead of the SPA,
the WebSocket log stream reaches "Live" and replays a finished build's full log,
row → detail → log works, all four tabs render, a `POST /builds` →
201 while the new row appears as *Fetching*, artifact download → 200
(2.8 KB ZIP), `qr.svg` → `image/svg+xml`, the settings dialog opens, and the
notification deep link `#unity-ci/build/<id>` selects the panel and its detail
view.

## Notes and limits

- **Rendered visuals were checked by screenshot** in the 0.2.2 session described
  above (dark theme, the builds list, a build's log panel and the settings
  dialog); light-theme contrast and narrow widths still deserve a human look.
- Webhook delivery is off by default in the app's settings switch; the bundle
  row only grants the deployment permission. Records and skip reasons are kept
  either way.
- The panel is a root-scoped main panel, so it keeps no session binding. A deep
  link (`#unity-ci/build/<id>`, which notifications use) selects the panel.
- State is local to this Host. There is no remote runner protocol yet; a real
  fleet would report in through the same API shapes.
