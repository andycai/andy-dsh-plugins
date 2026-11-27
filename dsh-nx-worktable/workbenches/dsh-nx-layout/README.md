# dsh-nx-layout

A tiling workspace workbench for [dsh-nx-worktable](../../README.md).

It is the frame's second first-party tenant, and it is the answer to "the frame
gives a panel one surface — what if the panel wants several?". Instead of the
frame growing a tiling engine, a **workbench** owns the page (`frame: 'none'`)
and composes other workbenches inside it.

## What it does

- A resizable grid of panes: 1×1, 2 columns, 3 columns, 2 rows, 2×2, and a
  "main and side" split.
- Each pane holds up to 8 tabs; every tab runs **another registered workbench**
  through the frame's `actions.embed`.
- Dividers drag with the mouse and move with the arrow keys; the two panes either
  side of a divider keep a minimum share, so a drag cannot collapse one to nothing.
- A tab whose workbench has been uninstalled says so, and can be removed, instead
  of rendering an empty box.

Layout is this browser's own preference, so it lives in `localStorage`
(`dsh.nx-layout.v1`). Nothing here reads or writes the frame's Host document, and
no embedded workbench's data is touched.

## Why composition, not a layout feature

The frame hosts exactly one panel and knows nothing about panes. A panel that
composes panels is a business app, which is what a workspace is. That keeps two
properties intact:

- **The frame stays generic.** It does not grow a tiling engine, and adding this
  workbench required no frame change — only the `embed` action, which any
  workbench can use.
- **Composition is bounded.** A panel may not embed itself, and embedding stops
  at depth 2, so two workspace-shaped workbenches cannot recurse into each other.

## Install

```sh
dsh plugin --profile web add "link:<this directory>"
```

Or install it from the frame's market when the catalog lists it, then add it from
**My workbenches**. Open it and add a workbench to a pane from the pane's own
selector.
