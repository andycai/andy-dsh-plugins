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
| `sessionId` | the conversation it is docked beside, `undefined` on the full page |
| `actions` | `openSession`, `startSession`, `bindSession`, `setNote`, `openFullPage`, `openDocked`, `sessions`, `note`, `workbenchId` |
| `service` | `ctx.workbenches` itself, for anything else |
| `t` | this namespace's translator |

The same component runs on the full page and in the docked seat. Do not assume
which: lay out against the container's width.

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
