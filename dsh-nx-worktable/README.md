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
| `folders` | the project folder a workbench works in — a path, so it cannot live in a browser |
| `acks` | what the user has already seen, as an *opaque identity* per conversation |

Two rules are enforced by the Host, not by convention:

- **Ownership never moves.** A conversation that belongs to a workbench keeps
  that owner. Rebinding returns `409 ownership-immutable`; adopting an ordinary
  conversation into a workbench is impossible without claiming it once, by
  creating it from that workbench.
- **Removing a workbench preserves what the user would lose.** Notes, hidden
  workspaces, the project folder and conversation ownership stay, so adding it
  again restores them.

Two of those fields are stored as facts rather than as UI state, and the reason
is the same in both cases: a browser cannot be the authority.

`folders` decides where a workbench's new conversations start and where its
generated files belong. Two windows would otherwise disagree about it, and a
cleared browser profile would lose it. It is set through the Host's own
directory picker, stored as an absolute path, and never changed automatically:
the first folder a workbench gets is the one the user chose while creating a
conversation, and after that changing it is an explicit action.

`acks` is what keeps a status row quiet. It stores the *identity* of the
state that was seen — `done`, or `need:<sorted interaction keys>` — and never
the question, the answer or any conversation text. Because the identity names
the pending interaction by its opaque key, acknowledging one question does not
acknowledge the next one.

## Three surfaces

| Surface | What it is |
| --- | --- |
| **the drawer** (sidebar footer) | a section header like the Host's own **Workspaces** row — the title on the left, three icons on the right: **▦** the workbench list, **✦** make one, **⛉** the market. Below it, the workbenches the user added, as cards. Every card opens the split. |
| **the workbenches page** (main slot) | three tabs — **Added**, **Market**, **Installed packages** |
| **the make-a-workbench page** (main slot) | the authoring form |

Two pages, because "which workbenches do I have" and "make me a new one" are
different activities; three tabs, because adding, installing and auditing
packages are three answers, not one screen.

What this replaced, and why:

- a **navigation rail with five entries** — *My workbenches*, *Control room*,
  *Market*, *Installed*, *Make a workbench* — where three described the same
  activity and one duplicated the sidebar under a different name;
- a **fake "default workbench"** hard-coded into the drawer, which looked
  exactly like a card but was a link to a page;
- a **third navigation entry in the sidebar's own panel list** ("Worktable"),
  sitting among Plugins and Build center, where nothing about workbenches
  belongs;
- a **collapse chevron** in the drawer header, duplicating the Host's own
  sidebar collapse.

The header follows the Host's section-header grammar exactly, because that is
what it is: a heading and the actions that belong to that heading. Two rules
came out of getting this wrong:

- **The title is never clipped.** It shrinks and ellipsises, but at a width
  where a title can fit it is shown: an earlier version dropped it far too
  early and left a column of unexplained glyphs where a heading should be.
- **The rail follows the Host, not a second opinion.** At the Host's 56px
  collapsed rail the section becomes a rail of its own: heading hidden (as the
  Host does — it sets `max-width: 0` on its own collapsed labels), and each
  action a 36x36 box on a 12px rhythm, the same geometry as the Host's own rail
  controls, centred on the same line as the cards. The threshold is a container
  query, so it reacts to the column the Host gives us.
The rail layout is **driven by the Host's own attribute**, not by measuring our
own box:

```css
[data-sidebar-collapsed] .nxw-drawer-head { /* vertical */ }
```

That is a bug fix, not a style preference. The Host already decides whether its
sidebar is collapsed and publishes it on the frame, so querying our own width
was a second opinion — and a broken one. Three traps, all of which shipped:

- **Inline-size containment collapses a flex item.** `.nxw-drawer` set
  `container-type: inline-size` for the query to work. But the Host's footer is
  a flex **row**, and containment makes a flex item ignore its own content when
  sizing: the drawer measured **0px** inside a 300px sidebar, so every width
  query matched the narrow branch. The visible result was a vertical rail of
  icons inside a *wide* sidebar. Measured both ways: 300px as a block child,
  0px as a flex-row item.
- **An element cannot match a container query it establishes itself.** The query
  resolves against the nearest *ancestor* container, so `.nxw-drawer { gap }`
  inside `@container` silently never applied.
- **Container queries add no specificity.** An earlier block sat *above* the
  rules it overrode, so the base `margin-left: auto` won and the icons sat 8px
  off the cards' centre line.

One rhythm, not two stacks: in the rail the header and the list share a single
12px gap, so the icons and the cards read as one column rather than two groups
with a seam between them. Rail controls are the Host's own geometry — 36×36
boxes on that rhythm with the md radius.

`tests/client.shell.test.js` pins all of this: no `container-type`, an explicit
width on the drawer, and rail rules keyed off `[data-sidebar-collapsed]`.

Three consequences are load-bearing:

- **Removal is reversible.** *Available* lists every registered workbench the
  user has not added, so a workbench removed from the drawer can be put back.
  Without it, removal was a one-way door: the package stayed installed and
  registered, but nothing on screen named it.
- **The panel never renders on either page.** The panel's only host is the split
  beside its conversation, so there is no second set of controls to drift.
- **The drawer collapses by itself.** It is a container query, not a toggle: the
  Host already owns whether the sidebar is narrow, so the drawer follows that
  instead of keeping a second opinion in localStorage.

## Status

The status of every workbench is a column on the *Added* section, beside the
workbench it describes: **working**, **needs you**, **run ended**, or idle, with
a *Mark seen* action when a question is pending. The drawer carries the same
state as a dot, because "what is running" is a glance.

It is a **mirror**, and that is a design constraint rather than a description:

- **No model call, no poll.** Every value comes from the Host's own snapshots —
  `sessions.list` for rows, `uiSession.sessionStatus` for live flags,
  `uiConversation` for turn timings — folded once per change. Leaving the view
  open costs nothing.
- **No session is woken.** Reading a status never opens, focuses or retains a
  conversation, so a dashboard cannot disturb a run it is watching.
- **Ended is not succeeded.** The row says "run ended", never "done well", and
  carries that sentence so the distinction survives a glance.
- **A witnessed stop survives.** `completionUnread` is cleared by opening the
  conversation, which would make a card go quiet before the result was consumed.
  A stop the frame actually saw is remembered until that conversation runs again.
- **A new question lights up again.** Acknowledgement is keyed on the identity of
  the pending interaction, so a replacement question is not suppressed by the
  acknowledgement of the one before it.

When the composition provides no session service the status column is absent
rather than an empty, plausible-looking board.

## Market and installed

Two tabs of the workbenches page: **Market** lists what can be installed, and
**Installed packages** is what the profile actually holds. An entry that is
installed *and* added offers **Open**, because that is the useful action once it
is yours.

The market reads `workbench-index.json`, which ships with this bundle in DSH's
plugin-market index format (format 1), so an index authored here is also
readable by anything else that understands that format. Each entry is either a
local directory on this machine (`source.type: "local"`, resolved against the
catalog file, so a sibling package stays correct when the repository moves) or a
published package (`source.type: "registry"`).

**This build ships three first-party entries**, all ordinary bundles that go
through the same install path as anything published:

| Entry | What it is |
| --- | --- |
| `dsh-nx-files` ([source](workbenches/dsh-nx-files/README.md)) | A read-only file browser. Owns its `/api/nx-files/*` routes, previews text, and adopts a directory as the workbench's project folder. |
| `dsh-nx-layout` ([source](workbenches/dsh-nx-layout/README.md)) | A tiling workspace. `frame: 'none'`, a resizable grid of panes, tabs per pane, and every tab runs *another registered workbench* through `actions.embed`. |
| `dsh-nx-unity-ci` ([source](../dsh-nx-unity-ci/README.md)) | A Unity build center, ported from the earlier sidebar plugin. `frame: 'none'`, its own `/_nx-unity-ci` API and log socket, and a catalog path that resolves to the sibling package in this repository. |

They exist for two reasons, and neither is "an example panel". The first is that
a frame with no tenant cannot be judged: the status column has nothing to show,
the folder has nothing to set, and the market's empty state is the whole product.
The second is that they are the frame's own dogfood — all three pass the doctor,
all three register through the documented contract, and `npm test` fails if any
stops doing so.

What they deliberately are **not** is a ported Desktop panel. A Desktop port is a
complete application with its own light theme, sidebar and ~1400px min-width;
inside this frame it shows two headers and a horizontal scrollbar. All three are
Web-native and use the Host's theme tokens. The build center is the deliberate
counter-example to "small enough to read": it is a real application, and hosting
it is what proves the frame can carry one without knowing what it is.

A catalog URL still lists whatever you publish, and the **make-a-workbench page** still
generates a package from the template.

### Adding your own sources

**Add a source…** in the market writes to a catalog this bundle does not ship:
`<DSH_HOME>/data/nx-worktable/catalog.json`, beside the state document, so a
package upgrade never erases it. Two forms:

| Source | What you give it | What is stored |
| --- | --- | --- |
| **Local folder** | an absolute directory, chosen through the Host's picker | `{ type: 'local', path }` |
| **Git repository** | an https (or `github:`/`gitlab:`/`bitbucket:`/`gitea:`) URL, a **full 40-character commit**, and optionally a subdirectory | `{ type: 'git', url, commit, path? }` → installs as `<url>#<commit>&path:<sub>` |

Three rules, all enforced on the Host and all with tests:

- **Nothing is written before the Host inspects it.** `pluginManager.inspect(spec)`
  resolves the spec first; a package that is not a bundle is refused with
  `not-a-bundle`, and its name and version are taken from that answer rather than
  from the browser.
- **A Git entry is pinned.** A branch or tag name is refused: an entry that moved
  with `main` would let a catalog silently change the code that runs. Pinning to
  a full commit is also what keeps the bundle updatable through
  `pluginManager.updateBundle`.
- **A subdirectory cannot climb out.** `..`, an absolute path, and `&`/`#` are
  refused, so a `path:` parameter only ever names a directory inside the
  repository it belongs to.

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
  machine or a Git repository, so a hostile or mistaken index cannot turn
  "install from the market" into "install whatever lives at /some/path".
- **A failed read keeps the last good catalog.** A flaky network reports its
  reason beside the entries it did contribute instead of emptying the market.

Reads happen in the background and never delay the frame.

## Making a workbench

The **make-a-workbench page** turns "I want one of these" into a package:

- it serves `docs/AUTHORING.md` from this bundle, so the contract you read is the
  one your installed version actually implements (and it works offline);
- it generates a runnable package from `templates/workbench/` into a directory
  chosen through the Host's own picker — the destination is never guessed, and
  an occupied directory is refused rather than written into;
- it installs that directory through `pluginManager.installBundle`, the same
  path a published package takes, so an author tests what a user will get.

The generated package **works on its first run**, which is the difference between
a generator and a scaffold. The template ships:

- a Host half with one real route (`GET /api/<slug>`) that the panel fetches;
- a panel that renders loading, empty and failed states against it, with the
  workbench's folder and its conversations beside the list;
- its own test asserting it registers once under its package name and renders.

After installing it, the frame adds the workbench and opens it — which is also
the moment the user picks its folder. Nothing to hunt for in a list.

Nothing is uploaded anywhere, and the template ships no network code.

### The development loop

A workbench is code, so editing it has to be quick enough to actually do:

1. change `client.js` or `index.js` in the package directory;
2. build, if the package has a build step (the frame compares the *built* file,
   so a source-only edit is not enough when you bundle);
3. the **Reload** control appears in the workbench's title bar;
4. click it: the Host disposes and re-evaluates the bundle
   (`setBundleEnabled(false)` then `(true)`), and the page reloads to fetch the
   new browser bundle.

Two facts make this possible, and both come from the Host:
`pluginManager.listBundles()` reports the `source` a profile dependency was
installed from — so a `link:` install's directory is known — and a bundle can be
disabled and enabled again.

The check is a `stat` of three files (`client.js`, `index.js`, `package.json`),
asked only while that workbench is the one on screen. There is no file watcher:
one per installed package would hold a handle open forever, and a page that polls
for every workbench is how a "live" feature becomes a background cost.

A registry install has no source directory, so it gets no Reload control — there
is nothing to watch. That is why `link:` is the install form for development.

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

The first question after "it does not work" is always the same, so
`GET /_nx-worktable/api/diagnostics` answers all of it at once: whether the
plugin manager is present and which of its methods exist, whether this Host has
HMR, where the state file is, what every installed bundle reports (version,
availability, source, load error), and which catalogs were readable.

That turns "nothing happens" into a named fact — a missing manager, a bundle
whose client half never loaded, or a state file in a directory nobody expected.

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

## Opening a workbench

The drawer is the front door: every workbench the user added is a card in the
sidebar, with a status dot and the folder it works in. Clicking a card opens the
**split workspace** — the workbench on the left, the Host's own conversation on
the right — so a workbench can be operated and developed with the agent beside it.

That is the shape that makes the product useful, and the Host does not provide it.
`main` is a *keyed single slot*: exactly one panel is in the centre column, and
the Conversation is one of those panels. A plugin cannot render a second column,
and it cannot render the conversation at all. So the split is built from the two
things a plugin *does* have:

1. our panel renders in the frame-wide `shell.overlay`;
2. the conversation's own frame is moved out of the way with a margin, and its
   published content width is pinned so the column narrows instead of
   overflowing.

Everything about that is contained on purpose, because it is surgery on the
Host's DOM:

| Rule | Why |
| --- | --- |
| The anchor is found by `[data-phase]` and its two children | a documented marker, not a class name from a stylesheet |
| Every written value is remembered and restored exactly | a margin that never restores is a broken app, so closing is the exact inverse, including the conversation's inline width variable |
| An outside write to our margin closes the split | two surfaces must not both squeeze the column |
| No anchor means the docked seat, not an error | a composition without the conversation panel still works |

The docked seat is a real right-Sidebar tab: a tab *type* with an address it
claims (`nxw-workbench://…`), which is what the earlier version was missing — it
registered a title with no address, so the seat could never open.

### One gesture, not four

There is exactly **one** way to open a workbench: `nav.showSession(workbenchId,
sessionId?)`. The drawer card, the workbenches page's rows, the created-workbench
flow and the split's own conversation picker all call it.

This is a design rule rather than a tidiness preference. An earlier version had
four controls that looked like "open" and did four different things — one
switched the panel, one opened a right-Sidebar tab, one navigated the
conversation list, one switched the main panel. Each was individually reasonable
and, together, indistinguishable. A surface that offers four meanings for one
word is a demo, not a product.

Three consequences are worth stating, because all are enforced by tests:

- **Neither page hosts a panel.** They list workbenches and their status; the
  panel's only host is the split beside a conversation, so there is no second
  set of buttons to drift out of sync.
- **The folder is changed where it is used.** The split's title bar shows it and
  a click changes it, so moving a workbench to another project needs no settings
  page — and no list elsewhere repeats the control.
- **A conversation is switched where it matters** — in the split's own header,
  from the conversations in the workbench's folder. Anywhere else, switching it
  would be a second place to get it wrong.

### Which conversations a workbench owns

**The folder is the identity.** A workbench's conversations are the ones created
in its project folder, derived from what the Host already reports:

- a workspace whose `path` is the folder, via its `sessionIds`;
- any conversation whose own `cwd` is the folder;
- most recently updated first.

There is no ownership table to keep in sync, and no way for a conversation to be
"lost" to a workbench that no longer exists. A stored `sessionBindings` claim is
still honoured, but only as a tie-break — the old one-time claim must not hide a
conversation that is genuinely in the folder, nor drag in one that is not.

Opening a workbench with no folder yet asks for one, once, through the Host's
picker. A folder with no conversation is not a dead end: opening it creates one
there.

## Two surfaces

A panel can run in two places, and the same component either way:

| Where | What the user sees |
| --- | --- |
| **split workspace** (the way in) | the panel on the left, the conversation that lives in its folder on the right, a draggable divider, and the conversation picker in the panel's title bar |
| **docked tab** in the right Sidebar | the panel beside the conversation in the centre column — the fallback when no conversation frame can be found |
| **workbenches page** (the main slot) | three tabs: Added (with status and the available list), Market, Installed packages — never a panel |
| **make-a-workbench page** (the main slot) | the authoring form, opened from the drawer's ✦ icon |

Both the split and the docked seat render the same `Panel`, so a workbench never
needs to know where it runs.

A `frame: 'none'` panel draws its own chrome, so in the split it gets no title
bar — only a floating close control, because leaving must stay possible.

`frame` says how much of the page the panel gets. Every pixel of chrome the frame
draws is a pixel the business app does not have, and two headers read as a bug:

| `frame` | The frame keeps | For |
| --- | --- | --- |
| `'card'` (default) | title header, a card around the panel, the conversation list | a panel that is one section of a page |
| `'body'` | its header — which carries the frame's actions, not your title — and nothing else | a panel with its own layout that wants the height |
| `'none'` | nothing, not even the split's title bar | a panel that is a whole application |

With `'none'` one floating control stays on screen and toggles the frame's
navigation. It is not decoration: it is the only route to the market and the
installed list. The split is the only place a panel runs, so neither page and
neither tab is ever taken over by one — that rule has its own tests, because an
earlier version broke it twice.

The split is where most workbenches spend their time, and there the frame keeps
one line: the workbench's name, its folder, a **Reload** control when its build
changed, and a close. Everything else belongs to the panel.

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
| `'none'` | nothing, not even the split's title bar | a panel that is a whole application | no route out of the pane |

Two rules hold in every frame, and each has tests:

1. **The workbenches page is never taken over by a panel.** Its tabs are
   reachable whatever workbench is in front and whatever its `frame` says. An
   earlier version returned the full-frame panel before it looked at the view.
2. **A `'none'` pane keeps a way out.** It loses the title bar — it draws its own
   — but keeps one floating close control, because a pane the user cannot leave
   is a dead end.

`customFrame: true` is the deprecated boolean for `frame: 'body'`.

## Porting a Desktop panel: what it actually costs

A DSH Desktop workbench is a complete application. Dropping one into this frame
works — `frame: 'none'` exists for exactly that — but it is worth knowing what
you are buying before you do it. This is what the withdrawn renovation port
taught:

- **Double chrome.** The page brings its own sidebar, header and light theme; the
  split brings a title bar in the Host's dark theme. `frame: 'none'` removes the
  second set, and only then does the page look like a product.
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

This repository ships two, in `workbenches/`: a read-only file browser and a
tiling workspace. They are the frame's tenants, not its features — the frame
itself still knows nothing about files, panes or layouts.

`templates/workbench/` remains the smallest example: a runnable package that
registers one workbench and passes its own test, and the authoring page
generates one into a directory you choose.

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
    folder, setFolder(pathOrNull), pickFolder(),
    openSession(id), startSession(options), bindSession(id),
    openFullPage(), openDocked(),
    mountArtifact({ uri, paneId?, kind?, title? }), artifacts: { claim, list, take, drop, subscribe },
    embed(workbenchId, { sessionId, fill }),
  },
  service,       // ctx.workbenches
  t,             // this namespace's translator
}
```

### The project folder

`folder` is where this workbench works, held by the Host. `pickFolder()` asks
for a directory and returns it — it does **not** adopt it, because browsing and
deciding are different actions. `setFolder(path)` adopts, `setFolder(null)`
clears. Creating a conversation from a workbench with no folder adopts the folder
the user picked; after that, only an explicit `setFolder` changes it.

### Handing a result back

A conversation that finishes work has produced something the user should see. The
panel calls `mountArtifact({ uri })` and the frame routes it back to the same
panel, with two gates:

- **Ownership.** The conversation must belong to *this* workbench, so a panel can
  never pull another workbench's work onto its own surface. A refusal is
  `409 not-owner`, not a silent drop.
- **Address.** The URI must be an `http(s)` URL or a path. `javascript:`,
  `data:` and every other scheme is refused per item, so "here is my result"
  cannot become "run this".

Artifacts live in memory, expire after 15 minutes, and are consumed by `take()`,
so a reload gives the panel a chance to rebuild from its own source — which is
the only copy that matters. A panel that is not mounted when the result arrives
still gets it on its next mount.

### Composing workbenches

`embed(id)` renders another **registered** workbench inside this panel, with its
own actions, its own ownership and its own error boundary. That is how a
workspace-shaped workbench exists without the frame learning what a pane is:
`dsh-nx-layout` is itself a workbench, and the panes it draws are other
workbenches.

Two limits keep it from becoming a regress: a panel may not embed itself, and
embedding stops at depth 2. Both return `null` rather than throwing, so a panel
composes by checking the return value.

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

| Route | Purpose |
| --- | --- |
| `GET /state`, `GET /health` | the document, and a summary of it |
| `GET /catalog`, `GET /bundles` | what is offered, and what the profile actually holds |
| `POST /market/install`, `POST /market/remove` | by catalog entry name only, never by spec |
| `POST /author/{create,check,install}`, `GET /docs/:name` | generate, inspect and install a package |
| `POST /workbenches/:id` | add (and activate) |
| `POST /workbenches/:id/{remove,pin,favorite,activate,recent,note,workspaces}` | the per-workbench facts |
| `POST /workbenches/:id/folder` | `{ folder }` or `{ clear: true }` |
| `POST /sessions/bind`, `POST /sessions/:id/ack` | the one-time claim, and what was seen |
| `POST /catalog/inspect`, `POST /catalog/entries`, `DELETE /catalog/entries/:name` | the user's own install sources |
| `GET /freshness?name=`, `POST /reload` | the development loop |
| `GET /diagnostics` | why something did not work |

A document written by an older build is **migrated, not quarantined**: a missing
field is filled with its default before validation, so adding `folders` and
`acks` did not discard anyone's state.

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

What the frame does **not** do, and leaves to a workbench bundle:

- **No file access.** There is no `fs` route here. `dsh-nx-files` owns its own
  read-only routes, so installing a workbench never widens the frame's surface.
- **No terminal, no execution.** Same reason, and the same answer.
- **No layout engine.** `dsh-nx-layout` is a workbench that composes other
  workbenches through `actions.embed`; the frame stays a host.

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
npm test                          # store, catalog, user catalog, market, remote, scaffold, doctor, dev loop, HTTP API, client, navigation, runtime, availability, shell layout, workbench packages (183 tests)
node tests/render.client.mjs --react <node_modules with react + react-dom>
node tests/mount.client.mjs --modules <node_modules with react, react-dom and jsdom>
node tests/cordis.host.mjs --cordis <path to @deepseek-ai/cordis>
node tests/live.host.mjs  --cordis <path to @deepseek-ai/cordis>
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
claim, setting and clearing the project folder, acknowledging a pending question,
and opening a workbench back onto its last conversation. The fourth boots the
plugin on the real Cordis runtime, which is the only harness that can prove the
*wiring*: that `ctx.effect` unregisters the route on unload, that `ctx.inject`
resolves the optional plugin manager, and that a missing manager degrades instead
of failing activation.

Two of the assertions worth naming, because both are easy to get wrong and
invisible when wrong:

- The status column is driven through the **real stores** (`sessions.list`,
  `uiSession.sessionStatus`), not through props, so "a replacement question
  lights up again" is tested against the same fold the browser uses.
- Composition is tested for its **limits**: a workbench may embed another, may
  not embed itself, and stops at depth 2 — each with a panel that renders one
  level deeper, so a regression is a visible missing marker rather than a hang.

`tests/live.host.mjs` is the wiring check the unit tests cannot make: it boots
the Host half on a real Cordis runtime behind a real HTTP listener, with a real
data directory, and asserts what the UI depends on — the prefix is registered
with `auth: 'required'`, the folder reaches the disk, an acknowledgement is an
opaque identity, a route this composition cannot serve says so instead of 404,
and unloading removes the route rather than leaving it behind.

The two first-party workbenches are held to the same contract as a third party:
`npm test` fails if either stops passing the doctor, stops registering under its
package name, or starts being named by the frame itself (`client.js` must not
mention either package).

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
