/**
 * Browser half of __WORKBENCH_TITLE__.
 *
 * It registers one business app with the Worktable frame and renders it. The
 * frame decides where it runs — the split workspace, the docked seat, or the
 * full page — and passes the same props either way, so this file never has to
 * know.
 *
 * The panel fetches the route the package's own Host half registers. That is the
 * whole point of the template: a generated workbench *works* on its first run,
 * shows real data, and explains itself when that data cannot be read. Replace
 * the fetch and the list with your business.
 *
 * Read `docs/AUTHORING.md` in dsh-nx-worktable for the contract.
 */

window.__ModuleLoader__.load({
  id: '__WORKBENCH_NAME__',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useState } = React

    const NS = '__WORKBENCH_SLUG__'
    /** The route this package's Host half registers. */
    const ITEMS = '/api/__WORKBENCH_SLUG__'

    const zh = {
      title: '__WORKBENCH_TITLE__',
      panelTitle: '__WORKBENCH_PANEL_TITLE__',
      description: '__WORKBENCH_DESCRIPTION__',
      empty: '还没有内容。',
      loading: '正在读取…',
      failed: '读取失败，请重试。',
      retry: '重试',
      addPlaceholder: '写下一条…',
      add: '添加',
      remove: '移除',
      sessions: '相关会话',
      startSession: '新建会话',
      open: '打开',
      done: '已完成',
      open_count: '{n} 项',
    }

    const en = {
      title: '__WORKBENCH_TITLE__',
      panelTitle: '__WORKBENCH_PANEL_TITLE__',
      description: '__WORKBENCH_DESCRIPTION__',
      empty: 'Nothing here yet.',
      loading: 'Reading…',
      failed: 'That could not be read. Try again.',
      retry: 'Retry',
      addPlaceholder: 'Write an item…',
      add: 'Add',
      remove: 'Remove',
      sessions: 'Related conversations',
      startSession: 'New conversation',
      open: 'Open',
      done: 'Done',
      open_count: '{n} item(s)',
    }

    const STYLES = `
.wb-root { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: auto; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); }
.wb-inner { width: 100%; max-width: 900px; margin: 0 auto; padding: 18px clamp(14px, 3vw, 30px) 36px; box-sizing: border-box; display: grid; gap: 14px; }
.wb-head { display: grid; gap: 3px; }
.wb-title { margin: 0; font-size: 18px; font-weight: 650; }
.wb-sub { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.wb-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 12px 14px; display: grid; gap: 8px; }
.wb-card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.wb-card-title { margin: 0; font-size: 13.5px; font-weight: 620; }
.wb-row { display: flex; align-items: center; gap: 8px; padding: 6px 2px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.wb-row:last-child { border-bottom: 0; }
.wb-row-main { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wb-btn { font: inherit; font-size: 12.5px; font-weight: 560; padding: 4px 10px; min-height: 28px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; }
.wb-btn:hover:not([disabled]) { border-color: var(--dsw-alias-brand-primary); }
.wb-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.wb-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.wb-chip { flex: none; font-size: 11px; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); }
.wb-muted { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.wb-error { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12.5px; }
`

    /**
     * Read this workbench's own route.
     * @returns {Promise<object[]>} the items.
     */
    async function readItems() {
      const response = await fetch(new URL(ITEMS, document.baseURI).href, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      })
      const value = await response.json().catch(() => ({}))
      if (!response.ok || value.ok !== true) throw new Error(value?.error?.message ?? 'HTTP ' + String(response.status))
      return Array.isArray(value.items) ? value.items : []
    }

    /**
     * The business panel.
     *
     * `actions` is the frame's panel API: `folder` and `setFolder` are this
     * workbench's project folder, `sessions` are the conversations it owns, and
     * `openSession`/`startSession` navigate without this panel knowing where the
     * conversation column is.
     */
    function Panel({ workbench, sessionId, actions, t }) {
      const [items, setItems] = useState([])
      const [state, setState] = useState('loading')
      const [failure, setFailure] = useState('')
      const [draft, setDraft] = useState('')
      const [extra, setExtra] = useState([])

      const load = useCallback(async () => {
        setState('loading')
        setFailure('')
        try {
          setItems(await readItems())
          setState('ready')
        } catch (error) {
          setFailure(error instanceof Error ? error.message : String(error))
          setState('failed')
        }
      }, [])

      useEffect(() => { void load() }, [load])

      const sessions = actions?.sessions ?? []
      const scoped = useMemo(() => STYLES, [])
      // Local additions are this panel's own state: the template's Host route is
      // read-only on purpose, so "write" stays obviously the author's job.
      const all = [...items, ...extra]

      const add = () => {
        const text = draft.trim()
        if (text === '') return
        setExtra(current => [...current, { id: String(Date.now()), title: text, done: false }])
        setDraft('')
      }

      return h('div', { className: 'wb-root' },
        h('style', null, scoped),
        h('div', { className: 'wb-inner' },
          h('header', { className: 'wb-head' },
            h('h2', { className: 'wb-title' }, workbench?.panelTitle ?? t('panelTitle')),
            h('p', { className: 'wb-sub' }, workbench?.description ?? t('description')),
          ),
          h('section', { className: 'wb-card' },
            h('div', { className: 'wb-card-head' },
              h('h3', { className: 'wb-card-title' }, t('title')),
              h('span', { className: 'wb-chip' }, t('open_count', { n: all.length })),
              h('button', { type: 'button', className: 'wb-btn', onClick: () => void load() }, t('retry')),
            ),
            state === 'loading' ? h('p', { className: 'wb-muted' }, t('loading')) : null,
            state === 'failed'
              ? h('p', { className: 'wb-error', role: 'alert' }, t('failed') + (failure === '' ? '' : ' — ' + failure))
              : null,
            state === 'ready' && all.length === 0 ? h('p', { className: 'wb-muted' }, t('empty')) : null,
            all.map(item => h('div', { className: 'wb-row', key: item.id },
              h('span', { className: 'wb-row-main' }, item.title),
              item.done === true ? h('span', { className: 'wb-chip' }, t('done')) : null,
            )),
            h('div', { className: 'wb-row' },
              h('input', {
                className: 'wb-btn', style: { flex: '1 1 auto', cursor: 'text' },
                value: draft, placeholder: t('addPlaceholder'), 'aria-label': t('addPlaceholder'),
                onChange: event => setDraft(event.target.value),
                onKeyDown: event => { if (event.key === 'Enter') add() },
              }),
              h('button', { type: 'button', className: 'wb-btn wb-btn-primary', onClick: add }, t('add')),
            ),
          ),
          h('section', { className: 'wb-card' },
            h('div', { className: 'wb-card-head' },
              h('h3', { className: 'wb-card-title' }, t('sessions')),
              actions?.startSession === undefined
                ? null
                : h('button', { type: 'button', className: 'wb-btn', onClick: () => void actions.startSession() }, t('startSession')),
            ),
            actions?.folder ? h('p', { className: 'wb-muted' }, actions.folder) : null,
            sessions.length === 0
              ? h('p', { className: 'wb-muted' }, t('empty'))
              : sessions.map(id => h('div', { className: 'wb-row', key: id },
                h('span', { className: 'wb-row-main' }, id),
                h('button', { type: 'button', className: 'wb-btn', onClick: () => actions?.openSession?.(id) }, t('open')),
              )),
            sessionId === undefined ? null : h('p', { className: 'wb-muted' }, 'beside ' + sessionId),
          ),
        ),
      )
    }

    return {
      inject: ['workbenches', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), '__WORKBENCH_SLUG__: dictionaries')
        const t = ctx.locale.bind(NS)
        // Close over the binding so the panel follows a language change without
        // re-registering the workbench.
        const Bound = props => Panel({ ...props, t })

        ctx.effect(() => ctx.workbenches.register({
          id: '__WORKBENCH_NAME__',
          title: t('title'),
          panelTitle: t('panelTitle'),
          description: t('description'),
          icon: 'grid',
          // 'card': the frame keeps a header, a card around the panel and the
          //   conversation list. Right for a panel that is part of a page.
          // 'body': the panel fills everything under the frame's header.
          // 'none': the panel owns the whole body, rail included.
          frame: 'body',
        }, Bound), '__WORKBENCH_SLUG__: workbench')
      },
    }
  },
})
