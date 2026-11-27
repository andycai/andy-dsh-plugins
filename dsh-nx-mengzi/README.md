# Mengzi Knowledge

A local Markdown knowledge-base workbench for the DSH Worktable frame. Point it
at a folder on this machine and it becomes an Obsidian-style vault: a file tree,
tabs, an editor with a live split preview, full-text search, a quick switcher,
wiki-links with backlinks, an outline and tags.

The vault is **plain files**. Nothing is imported, converted or hidden in a
database — every note is a `.md` file that stays readable in any other editor.

## Run it

```sh
dsh plugin --profile web add "link:<this directory>"
```

Open the Worktable drawer and choose **Mengzi Knowledge**, then name a folder on
the first screen. That folder is the vault; the workbench also records it as the
frame's project folder, so conversations started from here begin there.

**Change vault** in the title bar returns to the chooser at any time, with the
recent vaults listed for one-click reopening.

## What it does

| Area | Behaviour |
| --- | --- |
| Vault | Any local directory, chosen from the gate; remembered between sessions; changeable later |
| Files | Create, rename, move (drag a note onto a folder), delete — deletes go to `.trash` inside the vault |
| Editor | Plain-text Markdown with tab indentation, `⌘/Ctrl + S`, and autosave ~1s after you stop typing |
| Preview | Split, editor-only or preview-only; renders headings, lists, task lists, tables, callouts, code, quotes and images |
| Links | `[[wiki-links]]`, `[[note|alias]]`, `[[note#heading]]` and relative `[markdown](links.md)`, with a backlink index |
| Search | Full-text over names and contents, with case and regex options and the matching line number |
| Quick switcher | `⌘/Ctrl + P` (or `⌘/Ctrl + O`), ranked by fuzzy match on the note name |
| Outline | Headings of the open note; clicking one jumps the preview to it |
| Tags | `#inline` and frontmatter `tags:`, aggregated across the vault |

Notes are only ever written inside the vault, and every write is atomic: the new
text lands in a temporary file that is then renamed over the note, so a crash
mid-save cannot truncate it.

### Conflicts

If a note changes on disk while it is open here, the next save is refused rather
than silently overwriting the other program's work. A banner offers **Load the
disk version** or **Keep my editor version**.

## Where things live

| File | What it holds |
| --- | --- |
| `index.js` | the Host half: the vault routes, path confinement, search and link indexing |
| `client.js` | the whole UI, plus the Markdown renderer |
| `tests/host.test.js` | the vault API against a real temporary directory |
| `tests/client.test.js` | the module contract, the renderer, and a real-React render of the panel |
| `locale/en.json`, `locale/zh.json` | the plugin list's title and description |

## The Host routes

The frame deliberately has no file access, so the capability lives in this
bundle behind its own authenticated routes:

```
GET  /api/mengzi/vault   ?root=<absolute dir>
GET  /api/mengzi/tree    ?root=<absolute dir>
GET  /api/mengzi/read    ?root=<absolute dir>&path=<absolute file>
GET  /api/mengzi/search  ?root=<absolute dir>&q=<text>&regex=1&case=1
GET  /api/mengzi/links   ?root=<absolute dir>
GET  /api/mengzi/asset   ?root=<absolute dir>&path=<absolute image>
POST /api/mengzi/write   { root, path, text, baseMtime? }
POST /api/mengzi/create  { root, path, kind: 'note' | 'folder', text? }
POST /api/mengzi/rename  { root, from, to }
POST /api/mengzi/remove  { root, path }
```

Every path is resolved and checked against the vault root, and the check is
re-run after resolving symlinks, so a link that points outside the vault is
refused instead of followed. `roots` in the bundle row narrows which
directories may ever be opened:

```yaml
- id: dsh-nx-mengzi
  name: dsh-nx-mengzi
  config:
    roots: ['/home/me/notes']
```

## Development

```sh
npm test          # both suites
npm run check     # syntax-check both halves
```

The client tests render the real panel with real React when it can find one
(point `MENGZI_REACT` at a `node_modules` holding `react` and `react-dom` to
force it); otherwise that one check is skipped.

Then the frame's own loop: edit `client.js` or `index.js`, save, and click
**Reload** in the workbench's title bar. A `link:` install watches the package
directory; a registry install does not.

## Rules the frame enforces

- `id` passed to `register()` must be this package's name.
- Services read in `apply` must be declared in `inject`.
- `register()` goes inside `ctx.effect`, so unloading removes it.
- Routes register with `auth: 'required'`.

## Limits

- Notes larger than 2 MB are refused rather than loaded; images over 8 MB are
  not previewed.
- The tree stops at 3000 notes, 800 folders and 16 levels deep; search scans at
  most 3000 notes and returns at most 200 hits. These are deliberate: one vast
  directory should degrade the workbench, not the Host.
- No block references, canvas, graph view or plugin ecosystem — this is the
  basic file-management half of Obsidian, not a re-implementation of all of it.
