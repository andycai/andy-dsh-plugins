/**
 * Browser half of the tiling workspace.
 *
 * The frame gives a workbench one surface. This one uses `frame: 'none'` — the
 * whole page — and turns that surface into a grid of panes, each with its own
 * tabs, where every tab runs **another registered workbench** through the
 * frame's `embed` action.
 *
 * That is the whole design, and it is why this is a workbench rather than a
 * frame feature: the frame hosts one panel, a panel that composes panels is a
 * business app, and the frame's contract already allows it. Embedding is capped
 * by the frame (depth 2) and refuses self-embedding, so a workspace cannot
 * recurse into itself.
 *
 * Layout is this browser's own preference, so it lives in localStorage. Nothing
 * here writes to the Host's document, and no workbench's own data is touched.
 */

window.__ModuleLoader__.load({
  id: 'dsh-nx-layout',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    const NS = 'dshNxLayout'
    /** Where this browser keeps the tiled layout. */
    const LAYOUT_KEY = 'dsh.nx-layout.v1'
    /** Smallest share one pane may take, as a fraction of the whole. */
    const MIN_RATIO = 0.16
    /** Most tabs one pane may hold, so a pane cannot grow without bound. */
    const MAX_TABS = 8
    /** Largest grid this workspace offers. */
    const MAX_SIDE = 3

    const zh = {
      title: '工作区',
      panelTitle: '工作区',
      description: '把其他工作台拼成分栏窗口：每个窗有自己的标签，布局留在本浏览器。',
      preset: '布局',
      presetSingle: '单窗',
      presetCols2: '左右两栏',
      presetCols3: '三栏',
      presetRows2: '上下两行',
      presetGrid4: '四宫格',
      presetFocus: '主次分栏',
      reset: '重置布局',
      emptyPane: '这个窗口还没有内容',
      emptyHint: '选一个已注册的工作台放进来。',
      pick: '添加…',
      tabClose: '关闭这个标签',
      unavailable: '这个工作台没有加载',
      unavailableHint: '它可能已卸载，或注册失败。可以从市场重新安装。',
      remove: '移除这个标签',
      drag: '拖动调整比例',
      hint: '拖动分隔条调整比例；每个窗格可以有多个标签。',
      layoutOnly: '工作区自己没有内容，它显示的是其他工作台。',
      pane: '窗口 {n}',
      maxTabs: '这个窗口最多放 {n} 个标签。',
      failed: '布局保存失败，本次修改只在当前页面有效。',
    }

    const en = {
      title: 'Workspace',
      panelTitle: 'Workspace',
      description: 'Tile other workbenches into panes with their own tabs; the layout stays in this browser.',
      preset: 'Layout',
      presetSingle: 'Single pane',
      presetCols2: 'Two columns',
      presetCols3: 'Three columns',
      presetRows2: 'Two rows',
      presetGrid4: 'Two by two',
      presetFocus: 'Main and side',
      reset: 'Reset layout',
      emptyPane: 'This pane is empty',
      emptyHint: 'Choose a registered workbench to put here.',
      pick: 'Add…',
      tabClose: 'Close this tab',
      unavailable: 'That workbench is not loaded',
      unavailableHint: 'It may have been removed, or it failed to register. It can be reinstalled from the market.',
      remove: 'Remove this tab',
      drag: 'Drag to resize',
      hint: 'Drag a divider to resize; each pane can hold several tabs.',
      layoutOnly: 'The workspace has no content of its own: it shows other workbenches.',
      pane: 'Pane {n}',
      maxTabs: 'This pane holds at most {n} tabs.',
      failed: 'The layout could not be saved; these changes apply to this page only.',
    }

    /** The grid presets, in the order the picker shows them. */
    const PRESETS = [
      { id: 'single', cols: 1, rows: 1, colWidths: [1], rowHeights: [1] },
      { id: 'cols2', cols: 2, rows: 1, colWidths: [1, 1], rowHeights: [1] },
      { id: 'cols3', cols: 3, rows: 1, colWidths: [1, 1, 1], rowHeights: [1] },
      { id: 'rows2', cols: 1, rows: 2, colWidths: [1], rowHeights: [1, 1] },
      { id: 'grid4', cols: 2, rows: 2, colWidths: [1, 1], rowHeights: [1, 1] },
      { id: 'focus', cols: 2, rows: 1, colWidths: [2, 1], rowHeights: [1] },
    ]

    const STYLES = `
.nxl-root { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); font-size: 13px; }
.nxl-bar { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); flex-wrap: wrap; }
.nxl-bar-title { font-size: 12px; font-weight: 650; letter-spacing: .04em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); }
.nxl-select { font: inherit; font-size: 12.5px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); padding: 3px 7px; min-height: 27px; max-width: 220px; }
.nxl-select:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent); }
.nxl-btn { font: inherit; font-size: 12px; font-weight: 560; padding: 3px 8px; min-height: 27px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; white-space: nowrap; }
.nxl-btn:hover:not([disabled]) { border-color: var(--dsw-alias-brand-primary); }
.nxl-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.nxl-btn-ghost { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }
.nxl-hint { margin: 0 0 0 auto; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.nxl-grid { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.nxl-rowsep, .nxl-colsep { flex: 0 0 5px; background: transparent; position: relative; z-index: 3; }
.nxl-rowsep { cursor: row-resize; }
.nxl-colsep { cursor: col-resize; }
.nxl-rowsep::after, .nxl-colsep::after { content: ''; position: absolute; background: var(--dsw-alias-border-l1); border-radius: 2px; transition: background .12s ease; }
.nxl-rowsep::after { left: 12px; right: 12px; top: 2px; height: 1px; }
.nxl-colsep::after { top: 12px; bottom: 12px; left: 2px; width: 1px; }
.nxl-rowsep:hover::after, .nxl-colsep:hover::after, .nxl-rowsep:focus-visible::after, .nxl-colsep:focus-visible::after { background: var(--dsw-alias-brand-primary); }
.nxl-row { flex: 1 1 0; min-height: 0; display: flex; }
.nxl-cell { flex: 1 1 0; min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); margin: 3px; }
.nxl-cell-head { flex: 0 0 auto; display: flex; align-items: center; gap: 4px; padding: 3px 5px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.nxl-tabs { display: flex; gap: 3px; min-width: 0; overflow: auto; scrollbar-width: thin; }
.nxl-tab { display: inline-flex; align-items: center; gap: 4px; min-width: 0; max-width: 190px; padding: 2px 4px 2px 7px; border-radius: 7px; border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; }
.nxl-tab:hover { background: var(--dsw-alias-bg-layer-1); }
.nxl-tab[aria-selected="true"] { background: var(--dsw-alias-bg-base); border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); font-weight: 560; }
.nxl-tab:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.nxl-tab-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nxl-tab-close { flex: none; border: 0; background: transparent; color: inherit; font: inherit; line-height: 1; padding: 1px 3px; border-radius: 4px; cursor: pointer; opacity: .65; }
.nxl-tab-close:hover { opacity: 1; background: var(--dsw-alias-bg-layer-2); }
.nxl-add { flex: none; margin-left: auto; }
.nxl-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.nxl-body > * { flex: 1 1 auto; min-height: 0; }
.nxl-empty { flex: 1 1 auto; display: grid; place-content: center; gap: 8px; justify-items: center; padding: 18px; text-align: center; }
.nxl-empty-title { margin: 0; font-size: 13.5px; font-weight: 600; }
.nxl-muted { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.nxl-missing { flex: 1 1 auto; display: grid; place-content: center; gap: 8px; justify-items: center; padding: 18px; text-align: center; }
.nxl-error { margin: 0; font-size: 12px; color: var(--dsw-alias-state-error-primary); }
`

    /** A whole number in range. */
    function clampInt(value, lo, hi) {
      const number = Math.round(Number(value))
      if (!Number.isFinite(number)) return lo
      return Math.min(hi, Math.max(lo, number))
    }

    /** Ratios that sum to one, padded with an even share when the list is short. */
    function normalizeRatios(list, count) {
      const values = Array.isArray(list)
        ? list.filter(value => typeof value === 'number' && Number.isFinite(value) && value > 0).slice(0, count)
        : []
      while (values.length < count) values.push(1)
      const total = values.reduce((sum, value) => sum + value, 0)
      return values.map(value => value / total)
    }

    /** One cell: its tabs and which one is in front. */
    function normalizeCell(value) {
      const tabs = Array.isArray(value?.tabs)
        ? value.tabs
          .filter(tab => tab !== null && typeof tab === 'object' && typeof tab.workbenchId === 'string' && tab.workbenchId !== '')
          .slice(0, MAX_TABS)
          .map((tab, index) => ({
            id: typeof tab.id === 'string' && tab.id !== '' ? tab.id : 'tab-' + String(index),
            workbenchId: tab.workbenchId,
          }))
        : []
      return { tabs, active: clampInt(value?.active, 0, Math.max(0, tabs.length - 1)) }
    }

    /**
     * Read a saved layout back into a shape the renderer can trust.
     * Anything unreadable falls back to the single-pane preset, because a
     * workspace that renders nothing is worse than one that reset itself.
     */
    function normalizeLayout(value) {
      const cols = clampInt(value?.cols, 1, MAX_SIDE)
      const rows = clampInt(value?.rows, 1, MAX_SIDE)
      const count = cols * rows
      const cells = Array.from({ length: count }, (_, index) => normalizeCell(Array.isArray(value?.cells) ? value.cells[index] : undefined))
      return {
        cols,
        rows,
        colWidths: normalizeRatios(value?.colWidths, cols),
        rowHeights: normalizeRatios(value?.rowHeights, rows),
        cells,
      }
    }

    /** The layout a fresh workspace starts with. */
    function defaultLayout() {
      return normalizeLayout({ cols: 1, rows: 1, cells: [{ tabs: [] }] })
    }

    /** Read the saved layout, if this browser has one. */
    function readLayout() {
      try {
        const raw = localStorage.getItem(LAYOUT_KEY)
        if (typeof raw !== 'string' || raw === '') return defaultLayout()
        return normalizeLayout(JSON.parse(raw))
      } catch {
        return defaultLayout()
      }
    }

    /** Persist the layout; a full or blocked storage is reported, not swallowed silently. */
    function writeLayout(layout) {
      try {
        localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout))
        return true
      } catch {
        return false
      }
    }

    /**
     * Keep the tabs that already existed when the grid changes shape.
     *
     * Shrinking the grid would otherwise throw away whatever was in the panes
     * that no longer exist. The overflow is carried into the panes that remain,
     * up to their limit, so changing your mind about a layout is not a way to
     * lose a workbench you had opened.
     */
    function reflow(layout, preset) {
      const count = preset.cols * preset.rows
      const cells = Array.from({ length: count }, (_, index) => normalizeCell(layout.cells[index]))
      const overflow = layout.cells.slice(count).flatMap(cell => cell.tabs)
      for (const tab of overflow) {
        const room = cells.find(cell => cell.tabs.length < MAX_TABS)
        if (room === undefined) break
        room.tabs.push(tab)
      }
      return {
        cols: preset.cols,
        rows: preset.rows,
        colWidths: normalizeRatios(preset.colWidths, preset.cols),
        rowHeights: normalizeRatios(preset.rowHeights, preset.rows),
        cells,
      }
    }

    /** A stable id for a new tab; only needs to be unique inside this layout. */
    let tabSeq = 0
    function newTabId() {
      tabSeq += 1
      return 'tab-' + String(Date.now()) + '-' + String(tabSeq)
    }

    /** The workbenches a pane may show: registered, and not this workspace. */
    function candidatesOf(service) {
      return (service?.providers ?? []).filter(entry => entry.id !== 'dsh-nx-layout')
    }

    /**
     * The business panel.
     *
     * `actions.embed(id)` is the frame's composition primitive: it renders
     * another workbench with its own actions, its own ownership and its own
     * error boundary. The workspace never reaches into a panel's internals.
     */
    function Panel({ actions, service, t }) {
      const [layout, setLayout] = useState(() => readLayout())
      const [storageFailed, setStorageFailed] = useState(false)
      const rootRef = useRef(null)
      const dragRef = useRef(null)

      useEffect(() => {
        if (!writeLayout(layout)) setStorageFailed(true)
      }, [layout])

      const candidates = candidatesOf(service)

      const applyPreset = preset => {
        setLayout(current => reflow(current, preset))
      }

      const addTab = (index, workbenchId) => {
        if (typeof workbenchId !== 'string' || workbenchId === '') return
        setLayout(current => {
          const cells = current.cells.map(cell => ({ ...cell, tabs: [...cell.tabs] }))
          const cell = cells[index]
          if (cell === undefined || cell.tabs.length >= MAX_TABS) return current
          cell.tabs.push({ id: newTabId(), workbenchId })
          cell.active = cell.tabs.length - 1
          return { ...current, cells }
        })
      }

      const closeTab = (index, tabId) => {
        setLayout(current => {
          const cells = current.cells.map(cell => ({ ...cell, tabs: [...cell.tabs] }))
          const cell = cells[index]
          if (cell === undefined) return current
          cell.tabs = cell.tabs.filter(tab => tab.id !== tabId)
          cell.active = clampInt(cell.active, 0, Math.max(0, cell.tabs.length - 1))
          return { ...current, cells }
        })
      }

      const activateTab = (index, tabId) => {
        setLayout(current => {
          const cells = current.cells.map(cell => ({ ...cell }))
          const cell = cells[index]
          if (cell === undefined) return current
          const at = cell.tabs.findIndex(tab => tab.id === tabId)
          if (at < 0) return current
          cell.active = at
          return { ...current, cells }
        })
      }

      /**
       * Drag one divider.
       *
       * The pair of ratios either side of the handle is resized together, so the
       * grid never drifts out of sum-1 after a drag. Both panes keep a minimum
       * share, which is what stops a drag from collapsing a pane to nothing.
       */
      const startDrag = (kind, index, event) => {
        const root = rootRef.current
        if (root === null || dragRef.current !== null) return
        event.preventDefault()
        const rect = root.getBoundingClientRect()
        const total = kind === 'col' ? rect.width : rect.height
        if (total <= 0) return
        const origin = kind === 'col' ? event.clientX : event.clientY
        const list = kind === 'col' ? layout.colWidths : layout.rowHeights
        const before = list[index]
        const after = list[index + 1]
        if (before === undefined || after === undefined) return
        const span = before + after
        // Both panes keep a minimum share: a drag can rebalance the pair but can
        // never collapse one of them to nothing.
        const low = MIN_RATIO
        const high = Math.max(low, span - MIN_RATIO)
        dragRef.current = { kind, index }
        const move = moveEvent => {
          const now = kind === 'col' ? moveEvent.clientX : moveEvent.clientY
          const size = Math.min(high, Math.max(low, before + (now - origin) / total))
          setLayout(current => {
            const values = kind === 'col' ? [...current.colWidths] : [...current.rowHeights]
            if (values[index] === undefined || values[index + 1] === undefined) return current
            values[index] = size
            values[index + 1] = span - size
            return kind === 'col' ? { ...current, colWidths: values } : { ...current, rowHeights: values }
          })
        }
        const stop = () => {
          dragRef.current = null
          window.removeEventListener('mousemove', move)
          window.removeEventListener('mouseup', stop)
        }
        window.addEventListener('mousemove', move)
        window.addEventListener('mouseup', stop)
      }

      /** The keyboard equivalent of a drag, so the grid is not mouse-only. */
      const nudge = (kind, index, direction) => {
        setLayout(current => {
          const values = kind === 'col' ? [...current.colWidths] : [...current.rowHeights]
          const before = values[index]
          const after = values[index + 1]
          if (before === undefined || after === undefined) return current
          const span = before + after
          const step = 0.02
          const next = Math.min(span - MIN_RATIO, Math.max(MIN_RATIO, before + direction * step))
          values[index] = next
          values[index + 1] = span - next
          return kind === 'col' ? { ...current, colWidths: values } : { ...current, rowHeights: values }
        })
      }

      const separator = (kind, index) => h('div', {
        key: kind + '-sep-' + String(index),
        className: kind === 'col' ? 'nxl-colsep' : 'nxl-rowsep',
        role: 'separator',
        tabIndex: 0,
        'aria-orientation': kind === 'col' ? 'vertical' : 'horizontal',
        'aria-label': t('drag'),
        onMouseDown: event => startDrag(kind, index, event),
        onKeyDown: event => {
          if (kind === 'col' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
            event.preventDefault()
            nudge(kind, index, event.key === 'ArrowRight' ? 1 : -1)
          }
          if (kind === 'row' && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            event.preventDefault()
            nudge(kind, index, event.key === 'ArrowDown' ? 1 : -1)
          }
        },
      })

      const cellView = (row, col) => {
        const index = row * layout.cols + col
        const cell = layout.cells[index] ?? { tabs: [], active: 0 }
        const activeTab = cell.tabs[cell.active]
        const entry = activeTab === undefined ? undefined : service?.provider?.(activeTab.workbenchId)
        return h('section', {
          key: 'cell-' + String(index),
          className: 'nxl-cell',
          'data-pane': String(index + 1),
          style: { flex: String(layout.colWidths[col] ?? 1) + ' 1 0' },
        },
          h('div', { className: 'nxl-cell-head' },
            h('div', { className: 'nxl-tabs', role: 'tablist', 'aria-label': t('pane', { n: index + 1 }) },
              ...cell.tabs.map(tab => {
                const known = service?.provider?.(tab.workbenchId)
                return h('span', {
                  key: tab.id,
                  className: 'nxl-tab',
                  role: 'tab',
                  tabIndex: 0,
                  'aria-selected': cell.tabs[cell.active]?.id === tab.id ? 'true' : 'false',
                  title: known?.panelTitle ?? tab.workbenchId,
                  onClick: () => activateTab(index, tab.id),
                  onKeyDown: event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      activateTab(index, tab.id)
                    }
                  },
                },
                  h('span', { className: 'nxl-tab-name' }, known?.panelTitle ?? tab.workbenchId),
                  h('button', {
                    type: 'button',
                    className: 'nxl-tab-close',
                    title: t('tabClose'),
                    'aria-label': t('tabClose'),
                    onClick: event => { event.stopPropagation(); closeTab(index, tab.id) },
                  }, '×'),
                )
              }),
            ),
            h('select', {
              className: 'nxl-select nxl-add',
              value: '',
              title: t('pick'),
              'aria-label': t('pick'),
              onChange: event => addTab(index, event.target.value),
            },
              h('option', { value: '' }, t('pick')),
              ...candidates.map(entry => h('option', { key: entry.id, value: entry.id }, entry.panelTitle)),
            ),
          ),
          h('div', { className: 'nxl-body' },
            activeTab === undefined
              ? h('div', { className: 'nxl-empty' },
                h('p', { className: 'nxl-empty-title' }, t('emptyPane')),
                h('p', { className: 'nxl-muted' }, t('emptyHint')),
              )
              : entry === undefined
                ? h('div', { className: 'nxl-missing' },
                  h('p', { className: 'nxl-empty-title' }, t('unavailable')),
                  h('p', { className: 'nxl-muted' }, t('unavailableHint')),
                  h('button', { type: 'button', className: 'nxl-btn', onClick: () => closeTab(index, activeTab.id) }, t('remove')),
                )
                : actions?.embed?.(entry.id, { sessionId: actions.sessionId }) ?? h('div', { className: 'nxl-missing' },
                  h('p', { className: 'nxl-muted' }, t('unavailableHint')),
                ),
          ),
        )
      }

      const rows = Array.from({ length: layout.rows }, (_, row) => h('div', {
        key: 'row-' + String(row),
        className: 'nxl-row',
        style: { flex: (layout.rowHeights[row] ?? 1) + ' 1 0' },
      },
        ...Array.from({ length: layout.cols }, (_, col) => cellView(row, col))
          .flatMap((cell, col) => (col === layout.cols - 1 ? [cell] : [cell, separator('col', col)])),
      ))

      return h('div', { className: 'nxl-root', ref: rootRef },
        h('style', null, STYLES),
        h('div', { className: 'nxl-bar' },
          h('span', { className: 'nxl-bar-title' }, t('preset')),
          h('select', {
            className: 'nxl-select',
            value: PRESETS.find(preset => preset.cols === layout.cols && preset.rows === layout.rows)?.id ?? 'single',
            'aria-label': t('preset'),
            onChange: event => {
              const preset = PRESETS.find(candidate => candidate.id === event.target.value)
              if (preset !== undefined) applyPreset(preset)
            },
          }, ...PRESETS.map(preset => h('option', { key: preset.id, value: preset.id }, t('preset' + preset.id.charAt(0).toUpperCase() + preset.id.slice(1))))),
          h('button', { type: 'button', className: 'nxl-btn nxl-btn-ghost', onClick: () => setLayout(defaultLayout()) }, t('reset')),
          storageFailed ? h('p', { className: 'nxl-error' }, t('failed')) : h('p', { className: 'nxl-hint' }, t('hint')),
        ),
        h('div', { className: 'nxl-grid' },
          ...rows.flatMap((row, index) => (index === layout.rows - 1 ? [row] : [row, separator('row', index)])),
        ),
      )
    }

    return {
      inject: ['workbenches', 'locale'],
      // The layout arithmetic is the part that loses a user's panes when it is
      // wrong, so it is exported for the test suite. The frame ignores it.
      __test: { PRESETS, defaultLayout, normalizeLayout, reflow, MAX_TABS },
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-nx-layout: dictionaries')
        const t = ctx.locale.bind(NS)
        const Bound = props => Panel({ ...props, t })

        ctx.effect(() => ctx.workbenches.register({
          id: 'dsh-nx-layout',
          title: t('title'),
          panelTitle: t('panelTitle'),
          description: t('description'),
          icon: 'layers',
          // A workspace is a whole application: it draws its own toolbar, its
          // own pane headers and its own dividers, so the frame keeps nothing
          // but the floating control back to its navigation.
          frame: 'none',
        }, Bound), 'dsh-nx-layout: workbench')
      },
    }
  },
})
