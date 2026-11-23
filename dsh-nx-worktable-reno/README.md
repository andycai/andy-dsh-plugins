# Renovation workbench (dsh-nx-worktable-reno)

A workbench **plugin** for the [Worktable frame](../dsh-nx-worktable), ported
from [cinderzhan/dsh-zhuangxiu-workbench](https://github.com/cinderzhan/dsh-zhuangxiu-workbench)
(MIT) — see [NOTICE.md](NOTICE.md) for the exact source, hashes and what changed.

It is the demonstration that the frame's registration contract works: this
package contributes one business app and knows nothing about the frame's
layout, and the frame knows nothing about renovation.

## What you get

The upstream page, unchanged: five screens (home, construction progress,
unified tasks, budget detail, inspiration wall), its first-run wizard, budget
charts and overspend warnings, a Gantt view, and CSV/JSON import and export.

Delivered through the frame as `customFrame: true`, so it owns the whole main
area. Two ways to use it:

- **Full page** — the sidebar's **Worktable** entry, then this workbench.
- **Beside a conversation** — **Open beside conversation** in the frame's
  header, which docks the same panel in the right Sidebar and leaves the native
  conversation in the main column.

## Install

Requires the frame first ([`dsh-nx-worktable`](../dsh-nx-worktable)):

```
dsh plugin --profile web add /path/to/dsh-nx-worktable
dsh plugin --profile web add /path/to/dsh-nx-worktable-reno
```

or use **Plugins → Add plugin → local directory** twice, in that order. The
client half declares `inject: ['workbenches']`, so it activates only once the
frame provides that service; installing it alone is harmless but shows nothing.

## Where the data lives

| Data | Where |
| --- | --- |
| Renovation profile, progress, tasks, budget, inspiration | this origin's `localStorage`, keys `dsh_zx_*` |
| Which workbench is added, pinned, active; conversation ownership | the frame's `data/nx-worktable/state.json` |

The page's own **数据备份** section exports all four tables as CSV and the whole
document as JSON; that is the supported way to move it between browsers.
Nothing is uploaded anywhere.

## Known limits (inherited from keeping the page unchanged)

- The page keeps its own light design, so it does not follow DSH's dark theme.
- `localStorage` is per browser and per origin: clearing site data removes the
  renovation data, and the frame's state file does not back it up.
- The upstream in-panel "AI 对话" toggle is not reproduced; use the frame's
  **Open beside conversation** instead, because a Web plugin cannot embed the
  host's conversation node.

## Verify

```sh
npm test
```

Covers the Host route (content type, method guard, path guard, the served page
being the vendored one) and the registration contract (one workbench, correct
id, `customFrame`, panel renders inside the frame's standard inputs).
