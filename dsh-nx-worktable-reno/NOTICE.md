# Third-party notice

## Ported workbench

- **Source**: <https://github.com/cinderzhan/dsh-zhuangxiu-workbench>
- **Release**: `v0.3.1`, `dsh-zhuangxiu-workbench-0.3.1.tgz`
- **SHA-256 of the release archive**: `7d2c34ccc022e099757049990d9573f34dd32dc038da855e1e64065a45b44cd2`
  (matches the published catalog entry for `cinderzhan/dsh-zhuangxiu-workbench`)
- **Source commit named by the catalog**: `c9a6ddefaf3eca31b941efd6a0f9cc8e40980d81`
- **License**: MIT, Copyright (c) 2026 cinderzhan — see [LICENSE](LICENSE)

### What was copied

`workbench.html` is the upstream business page, **byte-for-byte unchanged**:

```
SHA-256 of this copy: 79cf6ace1abbd8d98e6eccc25e35caa174b016202974224d8f78b901dce2d330
```

### What was changed around it

Only the integration belongs to this repository. The upstream package registers
itself through DSH Desktop's `desktopWorkbenches.register()` with
`customFrame: true`, embeds its page as a string literal in the client bundle,
and draws its own toolbar with a "AI 对话" toggle that reveals the native
conversation inside its own layout.

Here:

- the page is served from this plugin's Host route
  (`/_nx-worktable-reno/workbench.html`, `auth: 'required'`) and rendered with
  `srcDoc` in a sandboxed frame, so it stays a real file rather than a string;
- registration goes through this repository's `ctx.workbenches.register()`;
- the upstream toolbar and its in-panel conversation toggle are not reproduced:
  the Worktable frame supplies the header, and "open beside the conversation"
  is the frame's docked seat. There is no `conversation` node to embed on the
  Web, so embedding one would have been a fake.

The page's own behaviour — five screens, its wizard, its CSV/JSON import and
export, its `dsh_zx_*` storage keys — is unchanged.

### Consequences of keeping the page unchanged

- The page has its own visual design (a light, cream-toned palette) and does not
  follow DSH theme tokens, so it stays light in a dark theme. That is the
  upstream app, not an omission here.
- Its data lives in this origin's `localStorage` under `dsh_zx_*`, separate from
  the Worktable frame's `state.json`.
- The frame keeps `allow-same-origin` so that storage works, which means the
  page shares this origin. It is vendored MIT code kept unchanged and readable
  in [workbench.html](workbench.html).
