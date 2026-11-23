# Worktable (dsh-nx-worktable)

A DSH bundle that adds a **Worktable** entry to the sidebar: one container for
worktables, the projects inside them, the conversations bound to them, and a
recent-activity feed. Business content is always available; a conversation is
opened only when the user asks for one, through DSH's own navigation.

This is the Web-GUI counterpart of the DSH Desktop workbench idea: a workbench
in Desktop owns a panel plus its sessions. The Web GUI has no mode switcher or
marketplace, so the same idea becomes a sidebar entry, a page, and a small
badge on Session rows that belong to a worktable.

## What it does

| Capability | Where it lives |
| --- | --- |
| Worktable list, selection and pinning | Left rail of the Worktable page |
| Projects with note and status (`active`, `paused`, `done`) | **Projects** tab |
| Bound conversations: open, unbind, or attach one that already exists | **Conversations** tab |
| Start a conversation in a chosen workspace (or a folder chosen through the Host picker) | **Conversations** tab |
| Activity feed (created, renamed, project status, bound/moved/unbound) | **Overview** tab and stat strip |
| Ownership mark on Session rows | A small glyph in each bound row's trailing cell, beside the time label |
| Business panels contributed by other plugins | Extra tabs, through `ctx.worktables.register()` |

Everything except the Session badge and tab state is durable: the page reloads
the Host document on mount, so a second tab or a fresh page sees the same
worktables.

## Install

The bundle is a normal DSH plugin package. From this checkout:

```
dsh plugin --profile web add /path/to/dsh-nx-worktable
```

or in the GUI use **Plugins → Add plugin → local directory**. Installing a new
bundle activates it immediately in a Web profile; the client half arrives on the
next page load (or through client HMR when the Host's dev watcher is running).

## Troubleshooting

**A terminal `dsh` command says the bundle is incompatible and skips it.** That
command may be an older global install than the Host you are using. Check both:

```sh
dsh --version                                   # the CLI on PATH
node -e "console.log(require('<checkout>/apps/cli/package.json').version)"
```

This plugin's `engines.dsh` is `^0.2.2-rc.5`, the version it was developed and
verified against. A global `dsh` at, for example, `0.2.2-rc.1` refuses it with
`incompatible-version` and prints the requirement; the running Host at rc.5 (the
GUI you installed it through) accepts it. Install from the GUI (**Plugins → Add
plugin**) or from a CLI matching the running Host, not from the older global one.

**Installation appeared to hang.** A local bundle install runs a package manager
in the profile, which can take minutes on a large profile; the result arrives
after that finishes. If the tool result never arrives, verify the effect instead
of reinstalling: the package is linked in `<profile>/node_modules/<name>`, and
the row appears under **Plugins**. Reinstalling the same spec returns
`already-installed` and changes nothing.

## Layout choices

- The page is business-first: the rail, header, tabs and cards are all usable
  with no workspace and no conversation. Nothing is created on mount.
- A conversation starts only from an explicit action, in a workspace the user
  picked (or from a folder chosen through DSH's own directory picker). Cancelling
  the picker leaves no workspace, project, conversation or binding behind.
- Binding records ownership only. The conversation keeps living in the sidebar;
  unbinding or deleting a worktable never deletes a conversation.
- Existing conversations can be attached from the **Conversations** tab, so the
  ownership badge is reachable without creating anything. The list shows the
  eight most recent unbound conversations.
- A conversation that already belongs to another worktable is opened, not moved,
  when the "new conversation" flow happens to reuse it.

## Contribute a business panel

Another Client plugin can register a panel that appears as an extra tab in every
worktable:

```js
const worktables = ctx.get('worktables')
ctx.effect(() => worktables.register(
  { title: 'Reviews', description: 'Pending reviews for this worktable' },
  ({ worktable, projects, sessions, actions }) => React.createElement('div', null, worktable.title),
), 'my-plugin: worktable panel')
```

The component receives `worktable`, `projects` (filtered to the open worktable),
`sessions` (the bound conversations), and `actions` (`addProject`,
`bindSession`, `unbindSession`, `openSession`). Its tab disappears when the
disposer runs; the plugin's own `ctx.effect` gives it that lifetime.

## Data and configuration

State is one JSON document at `<DSH_HOME>/data/nx-worktable/state.json`. Override
the directory from the bundle row:

```yaml
- insert:
    - id: nx-worktable
      name: dsh-nx-worktable
      config:
        dataDir: '/absolute/path/to/worktable-data'
```

Writes are debounced and atomic (write-then-rename). A document that cannot be
read is renamed to `state.json.corrupt-<timestamp>` so it can be inspected,
and the plugin starts empty instead of silently overwriting it. Removing the
bundle keeps the state file; re-installing picks the same worktables back up.

The panel API is mounted at `/_nx-worktable/api` with WebServer's `required`
admission policy, so only an authenticated DSH page can read or change it.

## Boundaries on the Web GUI

- No workbench **mode** exists here, so there is no session-list filtering or
  "switch workbench" control outside the page; ownership is shown by the badge
  and by the page's conversation list. Session rows, their order and their
  actions remain the Host's.
- The page never renders a second chat UI. Opening a conversation switches to
  DSH's own Conversation panel.
- No marketplace, install receipts, or repository identity: those are Desktop
  features. This bundle has one local package identity and no remote catalog.

## Verify

```sh
npm test                          # store, HTTP API, Client service, end-to-end (35 tests)
node tests/render.client.mjs --react <node_modules with react + react-dom>
node tests/mount.client.mjs --modules <node_modules with react, react-dom and jsdom>
```

The first command also runs `tests/integration.test.js`, which drives the real
Client service over real HTTP into the real API and store -- no browser, no
scripted fetch. The second renders the sidebar icon, the page (loading,
populated, empty, with and without a contributed panel) and the Session badge to
static markup with the real React, which catches a component that would blank
the slot.

The third mounts the page in jsdom with the real React and drives it like a
user: keyboard navigation on the tab strip, the delete dialog's focus and its
in-dialog failure, pin ordering, a cancelled folder picker, and starting a
conversation through to its binding. It covers what static markup cannot,
because a dialog exists only after a click.
