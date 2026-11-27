/**
 * Browser-half tests.
 *
 * Two layers: the module contract the Worktable frame enforces (one workbench,
 * its name, its declared services), and the behaviour a note goes through --
 * markdown rendering, path arithmetic and the panel's own states.
 *
 * The render tests use the real React when it can be found, because a panel
 * that throws while rendering is exactly the failure a string assertion misses.
 * Set MENGZI_REACT to a node_modules that holds react + react-dom to run them.
 */

import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const SOURCE = readFileSync(path.join(here, '..', 'client.js'), 'utf8')
const NAME = 'dsh-nx-mengzi'
const TICK = String.fromCharCode(96)
const FENCE = TICK.repeat(3)

/** A React good enough to inspect the tree the renderer builds. */
const FakeReact = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  Fragment: 'Fragment',
  useState: value => [typeof value === 'function' ? value() : value, () => {}],
  useEffect: () => {},
  useCallback: fn => fn,
  useMemo: factory => factory(),
  useRef: value => ({ current: value }),
}

globalThis.document = { baseURI: 'http://127.0.0.1:3080/' }
globalThis.window = globalThis

/** Load client.js the way the module loader does. */
function loadModule() {
  let entry = null
  new Function('window', SOURCE)({ __ModuleLoader__: { load: value => { entry = value } } })
  assert.ok(entry !== null, 'client.js registered a module')
  return entry
}

/** The module's exports, with the fake React. */
function loadExports() {
  const entry = loadModule()
  return entry.factory(name => {
    if (name === 'react') return FakeReact
    throw new Error('unexpected require: ' + name)
  })
}

/** Render a fragment of the fake tree to plain text. */
function textOf(node) {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string') return node
  if (typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  return (node.children ?? []).map(textOf).join('')
}

/** Every node matching a predicate in a fake tree. */
function find(node, predicate, into = []) {
  if (node === null || node === undefined || typeof node === 'string') return into
  if (Array.isArray(node)) {
    for (const item of node) find(item, predicate, into)
    return into
  }
  if (predicate(node)) into.push(node)
  for (const child of node.children ?? []) find(child, predicate, into)
  return into
}

/** Expand function components, so a test sees the tree they render. */
function expand(node) {
  if (node === null || node === undefined || typeof node !== 'object') return node
  if (Array.isArray(node)) return node.map(expand)
  if (typeof node.type === 'function') return expand(node.type(node.props))
  return { ...node, children: (node.children ?? []).map(expand) }
}

/** The context the preview expects, with resolvable links. */
function markdownContext(overrides = {}) {
  return {
    t: (key, values) => {
      const table = { unresolvedLink: 'missing {target}', codeCopy: 'copy', codeCopied: 'copied' }
      const raw = table[key] ?? key
      return values === undefined ? raw : raw.replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all))
    },
    open: () => {},
    resolve: target => (target.startsWith('known') ? { path: '/vault/known.md', rel: 'known.md', heading: null } : null),
    linkToNote: target => (target.startsWith('known') ? { path: '/vault/known.md', rel: 'known.md', heading: null } : null),
    imageSrc: target => '/api/mengzi/asset?path=' + encodeURIComponent(target),
    ...overrides,
  }
}

/* ---- the module contract --------------------------------------------- */

test('one workbench is registered under the package name', () => {
  const exports = loadExports()
  assert.deepEqual(exports.inject, ['workbenches', 'locale'])

  const registered = []
  const dictionaries = {}
  exports.apply({
    effect: factory => factory(),
    locale: {
      register: (namespace, values) => { dictionaries[namespace] = values; return () => {} },
      bind: namespace => key => dictionaries[namespace]?.en?.[key] ?? key,
    },
    workbenches: { register: (descriptor, Panel) => { registered.push({ descriptor, Panel }); return () => {} } },
  })

  assert.equal(registered.length, 1)
  const { descriptor, Panel } = registered[0]
  assert.equal(descriptor.id, NAME)
  assert.equal(descriptor.frame, 'body')
  assert.equal(typeof descriptor.title, 'string')
  assert.equal(typeof descriptor.panelTitle, 'string')
  assert.equal(typeof descriptor.description, 'string')
  assert.equal(typeof descriptor.icon, 'string')
  assert.equal(typeof Panel, 'function')
  assert.deepEqual(Object.keys(dictionaries[NAME]).sort(), ['en', 'zh'])
})

test('both dictionaries define the same keys and none is empty', () => {
  const exports = loadExports()
  let dictionaries = null
  exports.apply({
    effect: factory => factory(),
    locale: { register: (namespace, values) => { dictionaries = values; return () => {} }, bind: () => key => key },
    workbenches: { register: () => () => {} },
  })
  const zh = Object.keys(dictionaries.zh).sort()
  const en = Object.keys(dictionaries.en).sort()
  assert.deepEqual(zh, en)
  for (const key of zh) {
    assert.equal(typeof dictionaries.zh[key], 'string', key)
    assert.equal(typeof dictionaries.en[key], 'string', key)
    assert.notEqual(dictionaries.zh[key].trim(), '', key)
    assert.notEqual(dictionaries.en[key].trim(), '', key)
  }
  assert.notEqual(dictionaries.zh.gateTitle, dictionaries.en.gateTitle)
})

/* ---- markdown --------------------------------------------------------- */

test('markdown renders headings with line-based anchors', () => {
  const { renderMarkdown } = loadExports().__test
  const blocks = renderMarkdown('---\ntitle: Doc\n---\n\n# One\n\n## Two\n', markdownContext())
  const headings = find(blocks, node => node.type === 'h1' || node.type === 'h2')
  assert.equal(headings.length, 2)
  assert.equal(headings[0].type, 'h1')
  assert.equal(headings[0].props.id, 'mz-h-5')
  assert.equal(textOf(headings[0]), 'One')
  assert.equal(headings[1].props.id, 'mz-h-7')
})

test('wiki-links resolve to an action, and unresolved ones are marked', () => {
  const { renderMarkdown } = loadExports().__test
  const blocks = renderMarkdown('See [[known]], [[known|alias]] and [[missing]].', markdownContext())
  const buttons = find(blocks, node => node.type === 'button' && node.props.className === 'mz-md-link')
  const missing = find(blocks, node => node.props?.className === 'mz-md-link mz-md-link-missing')
  assert.equal(buttons.length, 2)
  assert.equal(textOf(buttons[1]), 'alias')
  assert.equal(missing.length, 1)
  assert.equal(textOf(missing[0]), 'missing')
})

test('fenced code becomes a code block with its language', () => {
  const { renderMarkdown } = loadExports().__test
  const source = 'before\n\n' + FENCE + 'js\nconst a = 1 < 2\n' + FENCE + '\n\nafter'
  const blocks = expand(renderMarkdown(source, markdownContext()))
  const code = find(blocks, node => node.props?.className === 'mz-code-block')
  assert.equal(code.length, 1)
  const pre = find(code[0], node => node.type === 'pre')
  assert.equal(textOf(pre[0]), 'const a = 1 < 2')
  assert.match(textOf(code[0]), /js/)
})

test('tables, task lists, callouts and ordered lists render structurally', () => {
  const { renderMarkdown } = loadExports().__test
  const source = [
    '| Name | Value |',
    '| --- | --- |',
    '| a | 1 |',
    '',
    '- [x] done',
    '- [ ] todo',
    '',
    '> [!warning] Careful',
    '> body text',
    '',
    '1. first',
    '2. second',
  ].join('\n')
  const blocks = renderMarkdown(source, markdownContext())
  const table = find(blocks, node => node.type === 'table')
  assert.equal(table.length, 1)
  assert.equal(find(table[0], node => node.type === 'th').length, 2)
  assert.equal(find(table[0], node => node.type === 'td').length, 2)

  const checks = find(blocks, node => node.props?.className === 'mz-md-check')
  assert.equal(checks.length, 2)
  assert.equal(textOf(checks[0]), '☑')
  assert.equal(textOf(checks[1]), '☐')

  const callout = find(blocks, node => node.props?.className === 'mz-md-callout mz-md-callout-warning')
  assert.equal(callout.length, 1)
  assert.match(textOf(callout[0]), /Careful/)

  const ordered = find(blocks, node => node.type === 'ol')
  assert.equal(ordered.length, 1)
  assert.equal(find(ordered[0], node => node.type === 'li').length, 2)
})

test('nested emphasis terminates instead of looping', () => {
  const { renderMarkdown } = loadExports().__test
  const source = '**bold and *italic* and ' + TICK + 'code' + TICK + '** then plain'
  const blocks = renderMarkdown(source, markdownContext())
  const strong = find(blocks, node => node.type === 'strong')
  assert.equal(strong.length, 1)
  assert.equal(find(strong[0], node => node.type === 'em').length, 1)
  assert.equal(find(strong[0], node => node.type === 'code').length, 1)
  assert.match(textOf(blocks), /then plain/)
})

test('html in a note stays text, never markup', () => {
  const { renderMarkdown } = loadExports().__test
  const blocks = expand(renderMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>', markdownContext()))
  const serialised = JSON.stringify(blocks)
  assert.doesNotMatch(serialised, /"type":"script"/)
  assert.doesNotMatch(serialised, /"type":"img","props":\{"src":"x"/)
  assert.match(textOf(blocks), /alert\(1\)/)
})

test('images go through the asset route', () => {
  const { renderMarkdown } = loadExports().__test
  const blocks = expand(renderMarkdown('![[pic.png]]\n\n![alt](pic.png)\n\n![remote](https://example.com/x.png)', markdownContext()))
  const images = find(blocks, node => node.type === 'img')
  assert.equal(images.length, 3)
  // Vault images are fetched through the asset route; a remote one is left as
  // the URL the note wrote, because the route cannot serve it.
  assert.match(images[0].props.src, /\/api\/mengzi\/asset/)
  assert.equal(images[1].props.alt, 'alt')
  assert.match(images[1].props.src, /\/api\/mengzi\/asset/)
  assert.equal(images[2].props.src, 'https://example.com/x.png')
})

/* ---- path and note helpers -------------------------------------------- */

test('path helpers stay inside the vault', () => {
  const { relativeTo, resolveRelative, noteName, folderName, joinPath, dirName, baseName, stemOf } = loadExports().__test
  assert.equal(relativeTo('/v', '/v/a/b.md'), 'a/b.md')
  assert.equal(relativeTo('/v', '/v'), '')
  assert.equal(resolveRelative('a/b', '../c.md'), 'a/c.md')
  assert.equal(resolveRelative('', 'x.md'), 'x.md')
  assert.equal(resolveRelative('a', './d.md'), 'a/d.md')
  assert.equal(joinPath('/v', 'x.md'), '/v/x.md')
  assert.equal(dirName('/v/a/b.md'), '/v/a')
  assert.equal(baseName('/v/a/b.md'), 'b.md')
  assert.equal(stemOf('b.md'), 'b')
  assert.equal(noteName('Note'), 'Note.md')
  assert.equal(noteName('Note.md'), 'Note.md')
  assert.equal(noteName('a/b'), null)
  assert.equal(noteName('  '), null)
  assert.equal(folderName('Inbox'), 'Inbox')
  assert.equal(folderName('../x'), null)
})

test('outline and heading lookup agree on a line', () => {
  const { outlineOf, headingLine } = loadExports().__test
  const text = '# A\n\nintro\n\n## B\n\n' + FENCE + '\n# not a heading\n' + FENCE + '\n'
  const outline = outlineOf(text)
  assert.deepEqual(outline.map(item => item.text), ['A', 'B'])
  assert.equal(outline[1].level, 2)
  assert.equal(headingLine(text, 'B'), 5)
  assert.equal(headingLine(text, 'missing'), null)
})

test('the quick switcher scores direct matches above fuzzy ones', () => {
  const { fuzzyScore } = loadExports().__test
  const direct = fuzzyScore('note', 'note-taking')
  const fuzzy = fuzzyScore('note', 'n-o-t-e')
  assert.ok(direct > 0)
  assert.ok(fuzzy > 0)
  assert.ok(direct > fuzzy)
  assert.equal(fuzzyScore('zzz', 'note'), -1)
  assert.equal(fuzzyScore('', 'anything'), 0)
})

test('word count is fair to Chinese and English', () => {
  const { wordCount } = loadExports().__test
  assert.equal(wordCount('hello world'), 2)
  assert.equal(wordCount('你好世界'), 4)
  assert.equal(wordCount('hello 世界'), 3)
})

/* ---- the panel -------------------------------------------------------- */

test('the gate renders when no vault is chosen', () => {
  const { Panel } = loadExports().__test
  const tree = expand(Panel({
    workbench: { panelTitle: 'Mengzi' },
    sessionId: undefined,
    actions: { folder: '', setFolder: () => {}, pickFolder: () => {} },
    t: key => key,
  }))
  assert.equal(tree.type, 'div')
  const gate = find(tree, node => node.props?.className === 'mz-gate-card')
  assert.equal(gate.length, 1)
  const text = textOf(tree)
  assert.match(text, /gateTitle/)
  assert.match(text, /gateLead/)
})

test('the panel renders its chrome once a vault is set', () => {
  const storage = new Map([['mengzi.vault.v1', '/vault']])
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  }
  const { Panel } = loadExports().__test
  const tree = expand(Panel({
    workbench: { panelTitle: 'Mengzi' },
    sessionId: 'demo',
    actions: { folder: '/vault', setFolder: () => {}, pickFolder: () => {} },
    t: key => key,
  }))
  const classes = new Set(find(expand(tree), node => typeof node.props?.className === 'string').map(node => node.props.className))
  assert.ok(classes.has('mz-root'))
  assert.ok(classes.has('mz-topbar'))
  assert.ok(classes.has('mz-side'))
  assert.ok(classes.has('mz-status'))
  assert.equal(find(tree, node => node.props?.className === 'mz-gate-card').length, 0)
  delete globalThis.localStorage
})

test('a tree node renders its children only when open', () => {
  const { TreeNode } = loadExports().__test
  const node = {
    name: 'notes', path: '/vault/notes', rel: 'notes', isDir: true, children: [
      { name: 'a.md', path: '/vault/notes/a.md', rel: 'notes/a.md', isDir: false },
    ],
  }
  const props = { node, depth: 0, activePath: '', onToggle: () => {}, onOpen: () => {}, onMenu: () => {}, onDrop: () => {}, t: key => key }
  const closed = expand(TreeNode({ ...props, expanded: new Set() }))
  assert.equal(find(closed, item => item.props?.className === 'mz-node-name').length, 1)
  const opened = expand(TreeNode({ ...props, expanded: new Set(['/vault/notes']) }))
  assert.equal(find(opened, item => item.props?.className === 'mz-node-name').length, 2)
  assert.match(textOf(opened), /a/)
})

test('tabs mark the active note and offer a close control', () => {
  const { TabStrip } = loadExports().__test
  const docs = [
    { path: '/vault/a.md', name: 'a.md', rel: 'a.md', dirty: false },
    { path: '/vault/b.md', name: 'b.md', rel: 'b.md', dirty: true },
  ]
  const strip = expand(TabStrip({ docs, activePath: '/vault/b.md', onActivate: () => {}, onClose: () => {}, t: key => key }))
  const tabs = find(strip, node => node.props?.role === 'tab')
  assert.equal(tabs.length, 2)
  assert.equal(tabs[0].props['aria-selected'], 'false')
  assert.equal(tabs[1].props['aria-selected'], 'true')
  assert.equal(find(strip, node => node.props?.className === 'mz-dot').length, 1)
  assert.equal(find(strip, node => node.props?.className === 'mz-tab-close').length, 2)
})

test('the inspector lists the outline and falls back to an empty note', () => {
  const { Inspector } = loadExports().__test
  const outline = [{ level: 1, text: 'One', line: 1 }, { level: 2, text: 'Two', line: 5 }]
  const filled = expand(Inspector({
    t: key => key, tab: 'outline', setTab: () => {}, outline,
    onHeading: () => {}, backlinks: [], tags: [], onOpen: () => {}, onTag: () => {}, state: 'ready', hidden: false,
  }))
  assert.equal(find(filled, node => node.props?.className === 'mz-insp-item').length, 2)
  const empty = expand(Inspector({
    t: key => key, tab: 'outline', setTab: () => {}, outline: [],
    onHeading: () => {}, backlinks: [], tags: [], onOpen: () => {}, onTag: () => {}, state: 'ready', hidden: false,
  }))
  assert.match(textOf(empty), /noOutline/)
})

/* ---- real React ------------------------------------------------------- */

/** Find a node_modules that can serve react and react-dom/server. */
function reactRuntime() {
  const candidates = []
  if (process.env.MENGZI_REACT) candidates.push(process.env.MENGZI_REACT)
  // The DSH checkout's web app is the install this workbench normally runs
  // against, and its pnpm layout is where a real React lives.
  candidates.push('/Users/andy/Workspace/github/agent/deepseek-harness/apps/web')
  for (const base of candidates) {
    if (base === undefined || !existsSync(base)) continue
    try {
      const from = createRequire(path.join(base, 'noop.js'))
      const React = from('react')
      const server = from('react-dom/server')
      if (typeof server.renderToStaticMarkup === 'function') return { React, render: server.renderToStaticMarkup }
    } catch {
      // Try the next candidate.
    }
  }
  return null
}

const runtime = reactRuntime()

test('the real React renders the panel without throwing', { skip: runtime === null ? 'no react-dom available' : false }, () => {
  const real = {
    createElement: runtime.React.createElement,
    Fragment: runtime.React.Fragment,
    useState: runtime.React.useState,
    useEffect: runtime.React.useEffect,
    useCallback: runtime.React.useCallback,
    useMemo: runtime.React.useMemo,
    useRef: runtime.React.useRef,
  }
  const entry = loadModule()
  const exports = entry.factory(name => {
    if (name === 'react') return real
    throw new Error('unexpected require: ' + name)
  })
  const { Panel, renderMarkdown } = exports.__test

  const gateHtml = runtime.render(real.createElement(Panel, {
    workbench: { panelTitle: 'Mengzi' },
    sessionId: undefined,
    actions: { folder: '', setFolder: () => {}, pickFolder: () => {} },
    t: key => key,
  }))
  assert.match(gateHtml, /mz-gate-card/)
  assert.match(gateHtml, /mz-root/)

  // The full chrome, with a vault chosen, on the real React: this is the
  // render that would blank the panel if a hook were ordered wrong.
  const storage = new Map([['mengzi.vault.v1', '/vault']])
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  }
  const panelHtml = runtime.render(real.createElement(Panel, {
    workbench: { panelTitle: 'Mengzi' },
    sessionId: undefined,
    actions: { folder: '/vault', setFolder: () => {}, pickFolder: () => {} },
    t: key => key,
  }))
  assert.match(panelHtml, /mz-topbar/)
  assert.match(panelHtml, /mz-side/)
  assert.match(panelHtml, /mz-insp/)
  assert.match(panelHtml, /mz-status/)
  assert.match(panelHtml, /mz-welcome/)
  delete globalThis.localStorage

  const markup = renderMarkdown('# Title\n\nA [[known]] link, a [missing](nope.md) one.\n\n- item one\n- item two\n\n| a | b |\n| - | - |\n| 1 | 2 |', markdownContext())
  const html = runtime.render(real.createElement('div', null, markup))
  assert.match(html, /<h1 id="mz-h-1"/)
  assert.match(html, /class="mz-md-link"/)
  assert.match(html, /mz-md-link-missing/)
  assert.match(html, /<table/)
  assert.match(html, /<ul class="mz-md-list">/)
})
