# Build center · 构建中心

A Unity build center, as a [Worktable](../dsh-nx-worktable) workbench. It
registers one business app — builds, projects and profiles, schedules, machines
and settings — which the frame hosts on the full page or docked beside a
conversation.

This package is the port of the earlier sidebar plugin `@local/dsh-unity-ci`.
The Host half is the same code; what changed is the surface: the browser half
now registers a workbench instead of occupying the Host's `main` slot and a
`sidebar.panellist` entry.

Install one or the other, not both. Both register a sidebar entry, both keep
their own `state.json`, and the older one is still what a profile that has not
switched yet loads:

```sh
# switch a profile over
dsh plugin --profile web remove @local/dsh-unity-ci
dsh plugin --profile web add link:/path/to/dsh-nx-unity-ci
```

The first start of this package adopts the older one's document, so build
history survives the switch.

## What it does

- **Builds** — a live queue with progress, today/7-day/average stats, search and
  project/profile filters. Every row opens the log, which streams over a
  WebSocket and can jump to the first failure line.
- **Projects and profiles** — projects group profiles; a profile names the
  Unity version, platform, scenes, branch and environment. Quick build takes
  one click; the drawer takes parameters.
- **Schedules** — cron presets, per-schedule enable/disable, and a confirm step
  before a production build is triggered by hand.
- **Machines** — the simulated fleet with capacity, disk pressure and Library
  cache per platform, each cache clearable.
- **Artifacts** — a download link and a QR code that installs the package on a
  phone through the same origin.
- **Notifications** — an in-app list plus optional webhook delivery, both
  behind an explicit switch; installing the plugin never sends traffic by
  itself.

Everything is localized (English and Chinese), uses only `--dsw-alias-*` theme
tokens, and imports no Harness Client package.

## Where the data lives

`<DSH_HOME>/data/dsh-nx-unity-ci/state.json` (usually `~/.dsh/data/...`), or the
row's `dataDir`:

```yaml
- id: dsh-nx-unity-ci
  name: dsh-nx-unity-ci
  config:
    dataDir: '/absolute/path/to/build-center-data'
```

A profile that already ran the pre-rename build center keeps its history: when
this package has no document of its own, it adopts
`<DSH_HOME>/data/unity-ci/state.json` once, then owns its own file. A corrupt
document of its own is quarantined and never resurrects the older one.

The frame's own state file is never touched.

## Routes

Mounted at `/_nx-unity-ci` with WebServer's `required` admission, so DSH's own
browser authentication answers before any handler here runs. The JSON API is
under `/_nx-unity-ci/api`:

| Route | Purpose |
| --- | --- |
| `GET /state` | the whole snapshot the panel renders |
| `GET /builds/:id` | one build with its logs, artifact and commit link |
| `POST /builds` | enqueue a build (a production one needs `confirm: true`) |
| `GET /builds/:id/logs?after=<seq>` | log lines after a sequence number |
| `POST /builds/:id/cancel`, `/rerun` | stop or repeat a build |
| `GET /artifacts/:id/download`, `/qr.svg` | the package and its QR code |
| `GET/POST/PUT/DELETE /projects`, `/profiles`, `/schedules` | the configuration |
| `POST /schedules/:id/run` | trigger a schedule now |
| `POST /machines/:id/clear-cache` | drop one platform's Library cache |
| `POST /notifications/:id/resend` | deliver a notification again |
| `POST /settings` | the user's notification switches |
| `GET /meta` | schedule presets, failure categories and platforms |

`/_nx-unity-ci/ws` is the WebSocket upgrade for live logs and invalidations; it
is admitted under the same `required` policy.

### Deep links

A notification and an artifact QR code both point at
`<origin>/#unity-ci/build/<id>`. The panel still routes on that hash, so opening
the workbench lands on the build the link named — but the link no longer switches
the Host's centre panel by itself, because a workbench does not own a slot there.
That is the one behaviour this port gives up, and it is a property of the frame:
`ctx.workbenches` has `register` and the per-panel `actions`, but no way for a
plugin to open its own workbench.

## Develop

```sh
node --check index.js && node --check client.js
npm test
```

The tests cover the registration contract (one workbench, under the package
name, with both dictionaries in parity), the Host API, the store, the
scheduler and the simulator. Install the directory from **Plugins → Add
plugin**, or from the market when a catalog lists it. Read
`docs/AUTHORING.md` in `dsh-nx-worktable` for the frame contract.

## Layout

| File | Role |
| --- | --- |
| `client.js` | the workbench panel: builds, projects, schedules, machines, settings |
| `index.js` | the Host row: opens the store, mounts the API and the log stream |
| `lib/store.js` | durable state, seeding, reconciliation, legacy adoption |
| `lib/runner.js` | the queue and the simulated Unity runner |
| `lib/scheduler.js`, `lib/cron.js` | scheduled builds |
| `lib/api.js`, `lib/views.js` | the HTTP surface and the JSON shapes it returns |
| `lib/ws.js`, `lib/stream.js` | the log socket |
| `lib/notify.js` | notifications and webhook delivery |
| `vendor/qrcode.js` | QR rendering, vendored with its licence |
| `tests/` | the package's own checks |
