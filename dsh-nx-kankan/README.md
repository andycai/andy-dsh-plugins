# Kankan · 看看

A Kanban project board, as a [Worktable](../dsh-nx-worktable) workbench. It
registers one business app, which the frame hosts on the full page or docked
beside a conversation.

## What it does

- **Boards** — several per workbench, each with its own name, description and
  colour, created from a standard, simple or blank template. Switching boards
  and exporting one as JSON live in the header.
- **Lists (columns)** — add, rename, recolour, reorder, mark as a done list, and
  give a WIP limit the count turns red over.
- **Cards** — title, description, priority, labels, assignee, due date and a
  checklist. Cards show priority, due state (`2 days overdue`, `Today`), checklist
  progress and assignee initials at a glance.
- **Drag and drop** — move a card within a list or across lists, and drag a list
  by its grip to reorder. Filtering pauses dragging, because a drop into a
  filtered list would land somewhere the user cannot see.
- **Search and filter** — free text over titles, descriptions, labels and
  assignee, plus a priority filter, with a banner saying dropping is paused.
- **Undo** — deleting a card, a list or a board raises a toast with **Undo**,
  which restores the whole previous document snapshot.
- **Conversations** — the workbench's own conversations and its project folder
  are one panel away, through the frame's panel API.

Everything is localized (English and Chinese) and uses the frame's theme tokens,
so light and dark both work.

## Where the data lives

`<DSH_HOME>/data/dsh-nx-kankan/boards.json` (usually `~/.dsh/data/...`), or the
row's `dataDir`:

```yaml
- id: dsh-nx-kankan
  name: dsh-nx-kankan
  config:
    dataDir: '/absolute/path/to/kankan-data'
```

The frame's own state file is never touched. The Host half owns four rules that
the browser cannot be trusted with:

| Rule | Why |
| --- | --- |
| **Validated writes** | every save is rebuilt from known fields, so an older page or a hand-edited file cannot write junk |
| **Revision-checked saves** | a save states the `rev` it started from; a second window's save is refused with the current document attached, and the panel offers **Load latest** instead of overwriting |
| **Atomic writes** | write a sibling temp file, then rename; a crash cannot leave half a document |
| **Quarantine, never overwrite** | an unreadable document is renamed to `boards.json.corrupt-<timestamp>` and the workbench starts empty |

Saves are debounced in the panel (about half a second) and serialised in the
Host, so a burst of drags is one write and never a lost one.

## Routes

Mounted at `/api/dsh-nx-kankan` with WebServer's `required` admission:

| Route | Purpose |
| --- | --- |
| `GET /state` | the whole document |
| `PUT /state` | `{ baseRev, state }` — replace it, revision checked |
| `GET /health` | counts and the document path |

## Develop

```sh
node --check index.js && node --check client.js && node --check lib/store.js && node --check lib/api.js
npm test
```

The tests cover the registration contract, the pure board model (move, reorder,
undo, filter, progress) and the Host document (persistence, conflict, validation,
quarantine, HTTP mapping). The panel keeps its board rules in a pure `model`
exported from `client.js`, precisely so they are testable without a browser.

Install the directory from **Plugins → Add plugin**, or add it to the frame's
catalog. Read `docs/AUTHORING.md` in `dsh-nx-worktable` for the frame contract.

## Layout

| File | Role |
| --- | --- |
| `client.js` | the board UI and the pure model |
| `index.js` | the Host row: opens the document, mounts the route |
| `lib/store.js` | validation, revisions, atomic writes, quarantine |
| `lib/api.js` | the three HTTP routes and their JSON envelope |
| `lib/../tests/` | the package's own checks |
