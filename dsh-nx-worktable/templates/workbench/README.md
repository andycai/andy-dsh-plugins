# __WORKBENCH_TITLE__

A Worktable workbench, generated from the frame's template.

It is a complete package, not a snippet: the Host half serves a read-only route,
the browser half registers the workbench and renders what that route returns, and
the panel handles the three states a real one has — loading, empty, and failed.

## Run it

```sh
dsh plugin --profile web add "link:<this directory>"
```

Then open **Worktable** in the sidebar's panel list and choose
**__WORKBENCH_TITLE__** from the list pinned to the bottom-left of the rail.
Give it a working directory the first time: that directory is where its
conversations start, and the conversation appears beside the panel (left of it
by default).

## The development loop

1. Edit `client.js` or `index.js`.
2. Save the file.
3. The frame notices: a **Reload** control appears in the workbench's title bar.
4. Click it. The Host re-evaluates the bundle and the page reloads.

No restart, no reinstall. The frame watches the package directory it installed
you from, which is why a `link:` install gets this and a registry install does
not (there is no source directory to watch).

If you add a build step, make it produce the file `package.json` points at
(`./client.js` by default) and the same loop keeps working: the frame compares
the built file, not your source.

## Where things live

| File | What to change |
| --- | --- |
| `client.js` | the whole UI: the panel, its states, its data calls |
| `index.js` | the Host half: routes, storage, background work |
| `locale/en.json`, `locale/zh.json` | the plugin list's title and description |
| `cordis.patch.yml` | the Host row; keep `id` equal to the package name |
| `tests/workbench.test.js` | the package's own check: it registers once, and it renders |

## Rules the frame enforces

- `id` passed to `register()` **must** be this package's name. The frame keys
  conversation ownership and your project folder on it.
- `ctx` services you read must be declared in `inject`, or Cordis throws in
  `apply` and the whole browser half disappears without a trace.
- Wrap `register()` in `ctx.effect`, so the workbench is removed when the plugin
  unloads.
- Routes you register need `auth: 'required'`: the Host's own API admission does
  not cover them.

The frame's **Check this folder** runs these rules against any package before you
install it.
