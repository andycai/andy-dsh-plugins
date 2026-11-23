# Worktable (dsh-nx-worktable)

A DSH bundle that adds a **Worktable** entry to the sidebar and hosts
*workbenches*. It follows DSH Desktop's workbench model rather than inventing a
second one — see [what this is and is not](#what-this-is-and-is-not).

## The model

A **workbench is a business app registered by a plugin**, not a record the user
creates. A plugin calls `ctx.workbenches.register(descriptor, Panel)` and the
frame hosts that panel. What the Host persists is only what the user decided
about the registered workbenches:

| Fact | Why the frame cannot derive it |
| --- | --- |
| `added` | which registered workbenches the user put in their sidebar |
| `pinned`, `favorites` | ordering and marking |
| `active` | which workbench is in front |
| `sessionBindings` | which conversation belongs to which workbench — **one-time, immutable** |
| `recentSessions` | the conversation each workbench last opened |
| `notes` | free text a workbench keeps |
| `hiddenWorkspaces` | workspaces hidden inside one workbench |

Two rules are enforced by the Host, not by convention:

- **Ownership never moves.** A conversation that belongs to a workbench keeps
  that owner. Rebinding returns `409 ownership-immutable`; adopting an ordinary
  conversation into a workbench is impossible without claiming it once, by
  creating it from that workbench.
- **Removing a workbench preserves what the user would lose.** Notes, hidden
  workspaces and conversation ownership stay, so adding it again restores them.

## Market and installed

The page's rail has three views: **My workbenches**, **Market** and
**Installed**.

The market reads `workbench-index.json`, which ships with this bundle in DSH's
plugin-market index format (format 1), so an index authored here is also
readable by anything else that understands that format. Each entry is either a
local directory on this machine (`source.type: "local"`, resolved against the
catalog file, so a sibling package stays correct when the repository moves) or a
published package (`source.type: "registry"`).

**This build ships no entries.** A workbench is business software: the frame is
useful without one, and shipping a ported Desktop panel as "the example" taught
the wrong lesson about what a Web workbench is. The market's empty state points
at **Make a workbench**, and a catalog URL lists whatever you publish.

Two properties are deliberate:

- **The browser names an entry, never a spec.** `POST /_nx-worktable/api/market/install`
  takes a catalog entry name; the Host owns the spec, so a page can never ask
  this route to install an arbitrary package.
- **The catalog's version is pinned.** When an entry names a version, the install
  passes `expected: { name, version }` to `pluginManager.installBundle`, which
  undoes an installation that lands on another version.

The outcome is reported the way the Host classified it: `applied` says the
workbench is live, `restart-required` says it needs a restart, and `failed`
never claims success. A blocked install answers with the scripts it needs, and
the page asks before retrying with exactly those names.

Installed reads the profile through `pluginManager.listBundles()`, so a package
that is present but whose layer failed to load is distinguishable from one that
never arrived.

### Remote catalogs

A row may add catalogs beside the shipped one:

```yaml
- insert:
    - id: nx-worktable
      name: dsh-nx-worktable
      config:
        indexes:
          - 'https://example.com/workbench-index.json'
```

A source is a convenience, not a second trust model. It uses the same format and
the same validation, and three rules keep it from widening what the market can
do:

- **https only.** A catalog decides what gets installed, so it must not be
  modifiable in transit; a `http://` source is refused before it is fetched.
- **Registry entries only.** A remote catalog may not name a path on this
  machine, so a hostile or mistaken index cannot turn "install from the market"
  into "install whatever lives at /some/path".
- **A failed read keeps the last good catalog.** A flaky network reports its
  reason beside the entries it did contribute instead of emptying the market.

Reads happen in the background and never delay the frame.

## Making a workbench

The **Make a workbench** view turns "I want one of these" into a package:

- it serves `docs/AUTHORING.md` from this bundle, so the contract you read is the
  one your installed version actually implements (and it works offline);
- it generates a runnable package from `templates/workbench/` into a directory
  chosen through the Host's own picker — the destination is never guessed, and
  an occupied directory is refused rather than written into;
- it installs that directory through `pluginManager.installBundle`, the same
  path a published package takes, so an author tests what a user will get.

The generated package passes its own test: it registers one workbench under its
package name and its panel renders with the props the frame passes.

Nothing is uploaded anywhere, and the template ships no network code.

## Checking a workbench

Before installing — and any time a package misbehaves — **Check this folder**
runs a read-only inspection (`POST /_nx-worktable/api/author/check`) and reports
findings with what to fix. Every rule exists because it cost time while building
this frame:

| Finding | Why it matters |
| --- | --- |
| `undeclared-service` | reads `ctx.x` without declaring it; Cordis throws in `apply` and the *whole* client half vanishes with no trace in the plugin list |
| `files-client` | the `files` list omits the browser half, so a published package installs and registers nothing |
| `id-not-package` | the descriptor id differs from the package name; the frame persists ownership under the package name |
| `no-effect` | `register()` is not wrapped in `ctx.effect()`, so the workbench is not removed when the plugin unloads |
| `locale-parity` | a locale is missing a key, so the user sees `undefined` |
| `patch-missing`, `manifest-*` | the Host never loads the row, or the browser never loads the half |

The check reads the package on disk: it installs nothing, activates nothing, and
writes nothing. Errors block use; warnings do not. Its own template and the frame
itself pass it, which is what keeps the rules honest — the test suite fails if
either stops passing.

## When a workbench does not appear

A plugin that fails in its own `apply` leaves no trace in the Host's plugin
list, so the frame explains failures itself:

- a registration the service refuses is recorded with the workbench id, the
  stage (`Registration`) and the reason, and still thrown to the plugin;
- a panel that throws while rendering is caught by an error boundary, so the
  rest of the frame keeps working, and the area shows the reason plus **Retry**;
- the recorded failures appear in a banner with what the profile reports about
  the package — installed version, or *installed but its layer failed to load*.

That last line is the diagnosis that matters most here: a workbench built for
DSH Desktop installs cleanly on the Web and registers nothing, and the banner
is where the user learns which of the two happened.

## Two surfaces

The Web GUI has no `desktop.workbench.frame`, so the plugin maps Desktop's two
layouts onto the surfaces a plugin may use:

| Desktop | Here |
| --- | --- |
| standard split (conversation + business ~36%) | **docked tab** in the right Sidebar: the native conversation stays in the main column, the business panel sits beside it |
| `customFrame` (business full page, conversation on demand) | **main panel**: the business page, usable with no conversation; opening a conversation switches to the Host's own Conversation panel |

Both render the same `Panel`, so a workbench never needs to know where it runs.

`frame` says how much of the page the panel gets. Every pixel of chrome the frame
draws is a pixel the business app does not have, and two headers read as a bug:

| `frame` | The frame keeps | For |
| --- | --- | --- |
| `'card'` (default) | title header, a card around the panel, the conversation list | a panel that is one section of a page |
| `'body'` | its header — which carries the frame's actions, not your title — and nothing else | a panel with its own layout that wants the height |
| `'none'` | nothing, not even the rail | a panel that is a whole application |

With `'none'` one floating control stays on screen and toggles the frame's
navigation. It is not decoration: it is the only route to the market and the
installed list. The view select still outranks the panel, so Market, Installed
and Make a workbench are reachable from any frame — that rule has its own tests,
because an earlier version broke it.

`customFrame: true` is the older boolean for the same idea, and still means
`frame: 'body'`.

## The space contract

`frame` is not decoration: it is a promise about how many pixels the frame will
spend on itself. Getting it wrong is what a workbench looks like when it is
"almost working" — two headers, two navigations, a horizontal scrollbar.

| `frame` | Frame draws | Give it to | Cost of getting it wrong |
| --- | --- | --- | --- |
| `'card'` | title header, a card, the conversation list | a panel that is one section of a page | a whole app squeezed into a card: cramped, scrolled, doubled chrome |
| `'body'` | its header only | a panel with its own layout that wants the height | the panel's own title competes with the frame's — say which is which |
| `'none'` | nothing, not even the rail | a panel that is a whole application | no route to the market or the installed list |

Two rules hold in every frame, and each has tests:

1. **The view select outranks the panel.** Market, Installed and Make a
   workbench are reachable while *any* workbench is in front. An earlier version
   returned the full-frame panel before it looked at the view, so the rail
   highlighted and the body ignored it.
2. **Navigation is never removed without a way back.** A `'none'` panel takes the
   rail, and gets one floating control that brings it back. It is the only route
   to the market, and the frame will not give up the page without keeping some
   way in.

`customFrame: true` is the deprecated boolean for `frame: 'body'`.

## Porting a Desktop panel: what it actually costs

A DSH Desktop workbench is a complete application. Dropping one into this frame
works — `frame: 'none'` exists for exactly that — but it is worth knowing what
you are buying before you do it. This is what the withdrawn renovation port
taught:

- **Double chrome.** The page brings its own sidebar, header and light theme; the
  frame brings a rail and a header in the Host's dark theme. `frame: 'none'`
  removes the second set, and only then does the page look like a product.
- **A width it was designed for.** Such a page lays out for ~1400px. In a
  ~1300px slot it scrolls sideways, which reads as broken rather than as
  "resize the window".
- **A parse cost per mount.** `srcDoc` means the browser re-parses the whole
  document every time the slot remounts — 426 KB in the port's case, with its
  inline script rebuilding five screens on the main thread. Retained views (see
  *Cost of a mount*) hide that cost; they do not remove it on first open.
- **A data model of its own.** The port kept its state in `localStorage` under
  its own keys. That is legitimate, but it means the frame's note, ownership and
  workspace features do not reach inside it, and its export is the only backup.

None of that is a reason not to port. It is a reason to port with
`frame: 'none'`, to check the width first, and not to treat a ported page as the
example of what a workbench should be.

## Workbenches

There is no example workbench in this repository. The **template** is the
example: `templates/workbench/` is a runnable package that registers one
workbench and passes its own test, and **Make a workbench** generates one into a
directory you choose.

A ported Desktop panel is not a Web workbench. Such a page is a complete
application with its own light theme, its own sidebar and a min-width near
1400px; inside this frame it shows two headers, two navigations and a horizontal
scrollbar, and it re-parses hundreds of kilobytes every time the slot remounts.
The frame supports it (`frame: 'none'`), but it is not the shape to imitate.

## Register a workbench

```js
// In your client module: declaring the service is what makes the plugin wait
// for this frame instead of throwing when it is not installed yet.
return {
  inject: ['workbenches', 'locale'],
  apply(ctx) {
    ctx.effect(() => ctx.workbenches.register({
      id: 'my-plugin',              // required: the registering plugin's package name
      title: 'Reviews',             // sidebars and page titles
      description: 'Pending reviews',
      icon: 'book',                 // a glyph name, or a React component
      layout: { businessSide: 'right', businessWidth: 0.36 },  // as in Desktop
      customFrame: false,
    }, ReviewsPanel), 'my-plugin: workbench')
  },
}
```

Read `ctx.workbenches`, never `ctx.get('workbenches')`: a declared service is
guaranteed to exist when `apply` runs, while a probe can come back empty and
leave a silently missing workbench.

`id` is required here, unlike Desktop: a browser module cannot see which package
called it, so identity is declared instead of derived, and the Host keys the
document on it. Everything else mirrors Desktop's descriptor (`title`,
`description`, `panelTitle`, `icon`, `audience`, `requirements`, `layout`,
`customFrame`); `layout.businessWidth` must be within 0.25–0.7 and
`businessSide` is `left` or `right`.

The panel receives:

```js
{
  workbench,     // the normalised descriptor
  sessionId,     // the session it is docked beside, or undefined on the full page
  actions: {
    workbenchId, note, setNote,
    sessions,    // conversation ids owned by this workbench
    sessionId,
    openSession(id), startSession(options), bindSession(id),
    openFullPage(), openDocked(),
  },
  service,       // ctx.workbenches
  t,             // this namespace's translator
}
```

## Data and configuration

State is one JSON document at `<DSH_HOME>/data/nx-worktable/state.json`; override
the directory from the bundle row:

```yaml
- insert:
    - id: nx-worktable
      name: dsh-nx-worktable
      config:
        dataDir: '/absolute/path/to/worktable-data'
```

Writes are debounced and atomic (write-then-rename). A document that cannot be
read or validated is renamed to `state.json.corrupt-<timestamp>` — never
overwritten — and the plugin starts empty. Removing the bundle keeps the file.

The API is mounted at `/_nx-worktable/api` with WebServer's `required` admission
policy, so only an authenticated DSH page can read or change it.

## What this is and is not

This plugin reimplements Desktop's *workbench model* on the Web, and it is
honest about the three things a Web plugin cannot do without patching DSH
itself. Desktop adds these by patching the Host (`ui-sidebar`,
`ui-workspace`, `ui-layout`, `web-frontend`); they are not plugin seats:

1. **No sidebar-top mode switcher.** Desktop's `sidebar.quickSwitcher` slot does
   not exist in the Web GUI. The switcher therefore lives in the Worktable page
   and in the docked tab's own header; it cannot sit beside the sidebar title.
2. **No sidebar session filtering.** Desktop filters the session list to the
   current workbench through `uiWorkspace.registerSessionFilter`, added by a
   patch. Here the full list stays the Host's; ownership shows as a mark on the
   conversation row and in each workbench's own conversation list. No session is
   ever hidden.
3. **No conversation embedded inside a plugin panel.** A plugin cannot render
   the host's conversation node; "business full page + conversation on demand"
   therefore switches to the Conversation panel instead of embedding it.

Everything else follows the reference: workbenches are registered apps, panels
are hosted rather than reimplemented, ownership is a one-time claim, and
per-workbench state is validated against the previous document.

## Cost of a mount

Three things in the page were paying for themselves more than once, and all three
are measurable:

- **One stylesheet, not one per surface.** Every surface used to render its own
  `<style>` child — three copies of the same 9 KB sheet, a full style
  recalculation whenever the view changed, and *no* styles for the session row
  mark unless the page happened to be open. The sheet now lives in
  `document.head`, installed by whichever surface mounts first and removed with
  the last.
- **A view is hidden, not unmounted.** Switching to Market and back used to
  rebuild the panel: a business panel pays its construction cost again, and a
  ported page re-parses its whole document. Visited views stay mounted under
  `hidden`, so 40 view switches mount the panel once (`mounts 1 → 1`) at about
  2.4 ms per switch.
- **A skeleton, not a line of text.** The frame knows the shape it is about to
  draw, so the first paint does not jump when the document arrives.

## Verify

```sh
npm test                          # store, catalog, market, remote, scaffold, doctor, HTTP API, client, end-to-end (117 tests)
node tests/render.client.mjs --react <node_modules with react + react-dom>
node tests/mount.client.mjs --modules <node_modules with react, react-dom and jsdom>
node tests/cordis.host.mjs --cordis <path to @deepseek-ai/cordis>
```

The second renders every surface with the real React — page states, the market,
installed and authoring views, the three frames, the docked tab and the row
mark — and then runs a **matrix**: every page state crossed with every view.
That matrix is the coverage this frame needed and did not have: each branch had
been tested alone, so "a full-frame workbench is active and the user clicks
Market" was never asked, and the answer was a switch that did nothing. Reverting
the fix makes ten of its assertions fail. Both browser harnesses
enforce the plugin's declared `inject` list the way Cordis does, so a service
read without a declaration fails there. The third mounts the page in jsdom and
acts like a user: the removal dialog's focus and in-dialog failure, a cancelled
folder picker, the market's install and its restart-required answer, generating
a workbench, checking one, and starting a conversation through to its one-time
claim. The fourth boots the plugin on the real Cordis runtime, which is the only
harness that can prove the *wiring*: that `ctx.effect` unregisters the route on
unload, that `ctx.inject` resolves the optional plugin manager, and that a
missing manager degrades instead of failing activation.

Mounting React before the DOM is a trap rather than a detail: `react-dom` decides
at load whether it is in a browser, and that decision gates `onChange`. Loaded
first, a controlled input fires `onInput` and never `onChange`, so every form
test passes while typing does nothing. `tests/mount.client.mjs` loads React after
the jsdom globals for that reason.

## Troubleshooting

**A terminal `dsh` command says the bundle is incompatible and skips it.** That
command may be an older global install than the Host you are using:

```sh
dsh --version                                   # the CLI on PATH
node -e "console.log(require('<checkout>/apps/cli/package.json').version)"
```

`engines.dsh` is `^0.2.2-rc.5`, the version this plugin was developed and
verified against. Install from the GUI (**Plugins → Add plugin**) or from a CLI
matching the running Host, not from an older global one.

**Installation appeared to hang.** A local bundle install runs a package manager
in the profile, which can take minutes; the result arrives after that. If the
tool result never arrives, verify the effect instead of reinstalling: the
package is linked in `<profile>/node_modules/<name>` and the row appears under
**Plugins**.
