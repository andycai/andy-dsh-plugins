# Authoring a workbench

A workbench is a **DSH plugin package** that registers one business app with the
Worktable frame. It is an ordinary bundle: it installs with `dsh plugin add`, it
appears in **Plugins**, and it can be removed without taking the frame with it.

This document is the contract. It is short on purpose — the frame exposes one
registration function and one panel component, and everything else belongs to
your business.

## 1. The package

```
my-workbench/
  package.json          name, version, exports, dsh.bundle, dsh.client
  cordis.patch.yml      one Host row (it may be empty of behaviour)
  index.js              Host half: export function apply(ctx) {}
  client.js             browser half: registers the workbench
  locale/en.json        meta.title, meta.description
  locale/zh.json        the same, in Chinese
  icon.svg              your own artwork, at most 256 KiB
```

`package.json` needs:

```json
{
  "name": "my-workbench",
  "version": "1.0.0",
  "type": "module",
  "exports": { ".": "./index.js", "./client": "./client.js", "./locale/*.json": "./locale/*.json", "./icon": "./icon.svg" },
  "files": ["index.js", "client.js", "cordis.patch.yml", "locale/*.json", "icon.svg"],
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": { "platform": "web", "immediately": true, "inject": ["@deepseek-ai/dsh-client-ui-slots"] }
  }
}
```

`dsh.client.inject` orders activation only; it never installs a dependency. Do
not import another Harness Client package as a module.

## 2. Register the workbench

`id` **must be your package name**: it is the key the frame persists your
workbench under, and it is how the frame tells a plugin apart from a workbench
the user added.

```js
window.__ModuleLoader__.load({
  id: 'my-workbench',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    function MyPanel({ workbench, sessionId, actions, service, t }) {
      return h('div', null, 'my business UI')
    }

    return {
      inject: ['workbenches', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.workbenches.register({
          id: 'my-workbench',
          title: 'My workbench',
          panelTitle: 'My plan',
          description: 'One line about what this is for.',
          icon: 'grid',            // or a component
          frame: 'card',           // 'card' | 'body' | 'none' — see below
        }, MyPanel), 'my-workbench: panel')
      },
    }
  },
})
```

Read services as `ctx.workbenches`, never `ctx.get('workbenches')`: a declared
service is guaranteed to exist when `apply` runs, and a probe that comes back
empty leaves a silently missing workbench.

### How much of the page you get

`frame` decides what the frame keeps around your panel. Pick the smallest one
that fits: every pixel of chrome it draws is a pixel the business app does not
have, and two headers read as a bug.

| `frame` | The frame keeps | Use it when |
| --- | --- | --- |
| `'card'` (default) | its title header, a card around the panel, the conversation list below | your panel is one section of a page |
| `'body'` | its header (which carries *its* actions, not your title) and nothing else | your panel has its own layout and wants the height |
| `'none'` | nothing — not even the rail | your panel is a whole application |

With `'none'` a single floating control stays on screen; it toggles the frame's
navigation. Do not cover it: it is the only route to the market and the
installed list, and the frame will not give your panel the page without keeping
some way back.

`customFrame: true` is the older boolean for the same idea and still means
`frame: 'body'`.

### What the panel receives

| Prop | Meaning |
| --- | --- |
| `workbench` | your normalised descriptor |
| `sessionId` | the conversation shown beside the pane |
| `actions` | the panel API below |
| `service` | `ctx.workbenches` itself, for anything else |
| `t` | this namespace's translator |

A panel has one host: the split beside its conversation. Lay out against the
container's width rather than assuming a particular pane size.

### `actions`

| Member | What it does |
| --- | --- |
| `workbenchId`, `note`, `setNote(text)` | your identity and the frame's free-text note |
| `sessions` | the conversation ids this workbench owns |
| `sessionId` | the conversation shown beside the pane |
| `openSession(id)` | open a conversation in the Host's own view |
| `startSession(options)` | create a conversation (in your folder when you have one), claim it, open it |
| `bindSession(id)` | claim a conversation **once**; a refusal is correct behaviour |
| `openFullPage()`, `openDocked()` | open the worktable home; open this panel's split |
| `folder` | your project folder, or `''` |
| `pickFolder()` | ask the Host for a directory; **returns** it, does not adopt it |
| `setFolder(path \| null)` | adopt or clear your project folder |
| `mountArtifact({ uri, paneId?, kind?, title? })` | hand a produced result back to yourself |
| `artifacts` | `{ claim, list, take, drop, subscribe }` for the same queue |
| `embed(workbenchId, { sessionId, fill })` | render another registered workbench inside your panel |

### Your project folder

`folder` is where your workbench works. Use it for both halves of "project":

- **Conversations** created through `startSession()` start there, because the
  frame passes it to the Host when it resolves a workspace.
- **Generated files** belong there, and your panel should say so rather than
  inventing a path.

Browsing is not adopting. `pickFolder()` returns a path and nothing else; call
`setFolder()` when the user actually decides. That separation is why a picker
you offer for "where should the output go" cannot silently move the project.

### Handing a result back

A conversation that produced something should be able to show it without the user
hunting for a file:

```js
// The conversation must belong to this workbench, and the URI must be an
// http(s) URL or a path; anything else is refused per item.
const item = actions.mountArtifact({ uri: 'https://example.com/report.html', paneId: 'main', title: 'Report' })

// Later — maybe after a remount — take what is waiting for you.
const waiting = actions.artifacts.take('main')
```

The queue lives in memory, expires after 15 minutes, and is consumed by `take()`,
so do not treat it as storage: rebuild from your own source and use the queue for
the hand-off. `artifacts.subscribe(listener)` notifies you when something arrives.

### Composing other workbenches

`embed(id)` renders another **registered** workbench inside your panel — with its
own actions, its own ownership rules and its own error boundary. It returns
`null` when the id is unknown, is your own workbench, or the depth cap (2) is
reached, so check the return value rather than assuming.

This is how a workspace-shaped workbench exists without the frame knowing what a
pane is: `dsh-nx-layout` is a workbench whose panes are other workbenches. If you
build something similar, do the same — the frame hosts one panel, and a panel
that composes panels is a business app, which is what you are.

### Ownership

Conversations belong to a workbench through `actions.bindSession(sessionId)`.
That is a one-time claim: the Host refuses to move a conversation to another
workbench, and refuses to adopt one that already belongs elsewhere. Do not build
an "attach any conversation" flow — it will fail, correctly.

## 3. Be a good citizen

- **Use theme tokens** (`--dsw-alias-*`) for chrome, so dark and light both work.
  Your artwork may use its own colours.
- **Route text through `ctx.locale`**; ship `zh` and `en` at minimum.
- **Never write outside your own data.** The frame's state file is the frame's.
  Keep yours in a `credentials`/storage service record or your own document.
  The one exception is deliberate: `actions.setFolder` writes *your* project
  folder, because that fact decides where conversations start and a browser-local
  copy would make two windows disagree.
- **Render defensively.** A panel that throws is isolated by the frame's error
  boundary, but the user sees your failure instead of your workbench.
- **No conversation embedding.** You cannot render the host's conversation node;
  use `actions.openDocked()` or `actions.openSession()` instead.

## 4. Verify before you ship

1. `node --check` every JS file.
2. Load the module the way the browser does and assert your panel renders —
   mounting it with the real React catches a component that would blank it.
3. Install it into a profile and confirm the workbench appears, that a
   conversation you create from it is claimed once, and that removing the
   package leaves the frame (and its notes) intact.

The frame's own tests are a working example of all three.

## 5. Package and install

```sh
pnpm pack                 # produces my-workbench-1.0.0.tgz
tar -tzf my-workbench-1.0.0.tgz   # check the declared entry points are inside
```

Then install the `.tgz` (or the directory) from **Plugins → Add plugin**, or
from the Worktable page's **Installed** view when a catalog lists it.
