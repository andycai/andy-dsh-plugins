# dsh-nx-files

A read-only file browser workbench for [dsh-nx-worktable](../../README.md).

It is the frame's first-party tenant, and it follows the frame's own authoring
contract: a bundle that registers one workbench and owns the Host routes it
needs instead of asking the frame for disk access.

## What it does

- Lists one directory level at a time (folders first), with hidden entries marked.
- Previews text files up to 512 KiB; binary files are refused rather than mangled.
- Adopts the directory it is showing as the workbench's **project folder** — the
  same fact the frame persists and new conversations start in.
- Starts in the workbench's project folder when there is one, otherwise where you
  last browsed.

It **never** creates, renames, edits, uploads or deletes anything. There is no
write route in the Host half, which is the simplest way to guarantee that.

## Routes

Both routes require the Host's `required` admission and refuse a relative path:

| Route | Answer |
| --- | --- |
| `GET /api/nx-files/list?path=<absolute directory>` | `{ path, parent, entries, truncated }` |
| `GET /api/nx-files/read?path=<absolute file>` | `{ path, text, size }` (text, ≤ 512 KiB) |

An optional allow-list narrows what may be read:

```yaml
- insert:
    - id: dsh-nx-files
      name: dsh-nx-files
      config:
        roots: ['/absolute/allowed/directory']
```

With `roots` set, anything outside them answers `403 outside-root`.

## Install

```sh
dsh plugin --profile web add "link:<this directory>"
```

Or install it from the frame's market when the catalog lists it, then add it from
**My workbenches**.
