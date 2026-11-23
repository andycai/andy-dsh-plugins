# __WORKBENCH_TITLE__

A workbench for the [Worktable frame](../dsh-nx-worktable). It registers one
business app, which the frame hosts full-page or beside a conversation.

## Develop

```sh
node --check index.js && node --check client.js
npm test
```

Install the directory from **Plugins → Add plugin**, or add it to the frame's
catalog once it is published. See `docs/AUTHORING.md` in the frame for the
contract: what the panel receives, how conversation ownership works, and what a
workbench must not do.

## What to change first

- `client.js` — `Panel` holds a placeholder list. Replace it with the real data
  model and UI.
- `locale/zh.json`, `locale/en.json` — the title and description the frame shows.
- `index.js` — empty unless the workbench needs a Host service (a route, a
  storage record, a background job).
